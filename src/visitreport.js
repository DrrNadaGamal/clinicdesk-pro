// Visit summary and medical report, written from what the clinic already recorded.
// It is a deterministic engine over the visit record: no model, no cloud call. The doctor reads and signs it.
import { examSummary } from './exam.js';
import { icdByCode } from './icd10.js';
import { checkRx } from './interactions.js';

// Adult reference ranges used only to flag a value for the doctor to look at.
const RANGES = {
  sys: [90, 140, 'mmHg', 'Systolic blood pressure', 'ضغط الدم الانقباضي'],
  dia: [60, 90, 'mmHg', 'Diastolic blood pressure', 'ضغط الدم الانبساطي'],
  pulse: [60, 100, 'bpm', 'Pulse', 'النبض'],
  temp: [35.5, 38, '°C', 'Temperature', 'درجة الحرارة'],
  spo2: [95, 100, '%', 'Oxygen saturation', 'تشبع الأكسجين'],
  rr: [12, 24, '/min', 'Respiratory rate', 'معدل التنفس'],
  gcs: [15, 15, '/15', 'GCS', 'مقياس الوعي'],
};

export function vitalFlags(exam) {
  const out = [];
  const v = (exam && exam.vitals) || {};
  for (const [id, [lo, hi, unit, en, ar]] of Object.entries(RANGES)) {
    const raw = v[id];
    if (raw === '' || raw === null || raw === undefined) continue;
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    if (n < lo) out.push({ code: `${id}-low`, level: id === 'spo2' || id === 'gcs' ? 'danger' : 'warn', en: `${en} is low: ${n} ${unit}`, ar: `${ar} منخفض: ${n} ${unit}` });
    if (n > hi) out.push({ code: `${id}-high`, level: id === 'sys' || id === 'dia' ? 'warn' : 'warn', en: `${en} is high: ${n} ${unit}`, ar: `${ar} مرتفع: ${n} ${unit}` });
  }
  return out;
}

const uniqueDiagnoses = (visits, excludeId) => {
  const seen = new Set();
  const out = [];
  for (const v of [...visits].sort((a, b) => String(b.date).localeCompare(String(a.date)))) {
    const d = String(v.diagnosis || '').trim();
    if (!d || v.id === excludeId) continue;
    const k = d.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(d);
    if (out.length >= 4) break;
  }
  return out;
};

// Everything the doctor should look at before signing: values out of range, drug checks,
// a repeat visit, and gaps in the record itself.
export function clinicalFlags({ patient, visit, visits = [], appointments = [], today } = {}) {
  const flags = [];
  const exam = visit && visit.exam;
  flags.push(...vitalFlags(exam));

  const rx = ((visit && visit.rx) || []).map((r) => r && r.name).filter(Boolean);
  const alerts = checkRx(rx, { allergies: (patient && patient.allergies) || '' });
  for (const a of alerts) {
    flags.push({
      code: `rx-${a.severity}-${a.title}`,
      level: a.severity === 'major' ? 'danger' : a.severity === 'moderate' ? 'warn' : 'info',
      en: `Drug check: ${a.title} — ${a.detail}`,
      ar: `فحص الأدوية: ${a.title} — ${a.detailAr || a.detail}`,
    });
  }

  if (!String((visit && visit.diagnosis) || '').trim()) {
    flags.push({ code: 'no-diagnosis', level: 'warn', en: 'No diagnosis is written on this visit.', ar: 'مفيش تشخيص مكتوب في الزيارة دي.' });
  }
  if (!rx.length && !String((visit && visit.advice) || '').trim()) {
    flags.push({ code: 'no-plan', level: 'info', en: 'No medicine and no advice recorded, so the plan is empty.', ar: 'مفيش دوا ولا نصيحة مسجلة، فالخطة فاضية.' });
  }
  if (!exam || (!Object.keys((exam && exam.vitals) || {}).length && !Object.keys((exam && exam.f) || {}).length)) {
    flags.push({ code: 'no-exam', level: 'info', en: 'No examination was recorded for this visit.', ar: 'مفيش كشف مسجل في الزيارة دي.' });
  }

  const twoWeeks = (() => { const d = new Date((today || '2000-01-01') + 'T12:00:00'); d.setDate(d.getDate() - 14); return d.toISOString().slice(0, 10); })();
  const recent = visits.filter((v) => !v.deleted && v.patientId === (patient && patient.id) && String(v.date) >= twoWeeks && String(v.date) <= (today || '9999'));
  if (recent.length >= 3) {
    flags.push({ code: 'frequent-visits', level: 'warn', en: `${recent.length} visits in the last 14 days; review the plan before adding treatment.`, ar: `${recent.length} زيارات في آخر ١٤ يوم؛ راجع الخطة قبل ما تضيف علاج.` });
  }

  const birth = patient && patient.birth;
  if (birth) {
    const years = (Date.now() - new Date(birth + 'T12:00:00').getTime()) / 31557600000;
    if (years < 5 && !(visit && (visit.weight || (visit.exam && visit.exam.vitals && visit.exam.vitals.weight)))) {
      flags.push({ code: 'no-weight-child', level: 'info', en: 'Child under five with no weight recorded on this visit; doses are by weight.', ar: 'طفل أقل من ٥ سنين ومفيش وزن مسجل؛ الجرعات بالوزن.' });
    }
  }

  const upcoming = (appointments || []).some((a) => a.patientId === (patient && patient.id) && !a.deleted && String(a.date) >= (today || '') && a.status !== 'cancelled');
  if (!upcoming && String((visit && visit.diagnosis) || '').trim()) {
    flags.push({ code: 'no-followup', level: 'info', en: 'No follow-up appointment is booked for this patient.', ar: 'مفيش ميعاد متابعة محجوز للمريض.' });
  }
  return flags;
}

const day = (d) => (d ? String(d).slice(0, 10) : '');

// The report itself: sections of finished lines, in the language asked for.
export function reportModel({ patient, visit, doctor, clinic, lang = 'en', visits = [], appointments = [], today } = {}) {
  const L = (en, ar) => (lang === 'ar' ? ar : en);
  const sections = [];
  const birth = patient && patient.birth;
  const age = birth ? Math.floor((Date.now() - new Date(birth + 'T12:00:00').getTime()) / 31557600000) : null;

  sections.push({
    id: 'patient', title: L('Patient', 'المريض'), lines: [
      patient && patient.name,
      patient && patient.fileNo ? `${L('File', 'ملف')}: ${patient.fileNo}` : '',
      age !== null ? `${L('Age', 'السن')}: ${age} · ${patient.sex === 'F' ? L('Female', 'أنثى') : L('Male', 'ذكر')}` : '',
      patient && patient.phone ? `${L('Phone', 'الموبايل')}: ${patient.phone}` : '',
      patient && patient.allergies ? `${L('Allergies', 'الحساسية')}: ${patient.allergies}` : '',
    ].filter(Boolean),
  });

  sections.push({
    id: 'visit', title: L('Visit', 'الزيارة'), lines: [
      `${L('Date', 'التاريخ')}: ${day(visit && visit.date)}`,
      doctor ? `${L('Doctor', 'الطبيب')}: ${doctor.name}${doctor.specialty ? ` · ${doctor.specialty}` : ''}` : '',
      clinic ? `${L('Clinic', 'العيادة')}: ${clinic.name}` : '',
    ].filter(Boolean),
  });

  if (visit && visit.complaint) sections.push({ id: 'complaint', title: L('Presenting complaint', 'الشكوى'), lines: [visit.complaint] });

  const previous = (visits || []).filter((v) => v.patientId === (patient && patient.id) && !v.deleted && v.id !== (visit && visit.id)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const history = [];
  if (previous[0]) history.push(`${L('Previous visit', 'الزيارة السابقة')}: ${day(previous[0].date)} — ${previous[0].diagnosis || previous[0].complaint || '-'}`);
  const dx = uniqueDiagnoses(previous, visit && visit.id);
  if (dx.length) history.push(`${L('Recorded diagnoses', 'التشخيصات المسجلة')}: ${dx.join(', ')}`);
  if (history.length) sections.push({ id: 'history', title: L('History', 'التاريخ المرضي'), lines: history });

  const exam = visit && visit.exam;
  const sum = examSummary(exam);
  const examLines = [];
  if (sum && sum.vitals.length) examLines.push(sum.vitals.map((v) => `${v.label} ${v.text}${v.unit ? ` ${v.unit}` : ''}${v.bad ? ' *' : ''}`).join(' · '));
  if (sum && sum.abnormal.length) examLines.push(`${L('Abnormal findings', 'نتائج غير طبيعية')}: ${sum.abnormal.join(', ')}`);
  else if (sum && sum.findings.length) examLines.push(`${L('Examination', 'الكشف')}: ${L('normal', 'طبيعي')} (${sum.templateLabel})`);
  if (sum && sum.note) examLines.push(sum.note);
  if (examLines.length) sections.push({ id: 'exam', title: L('Examination', 'الكشف'), lines: examLines });

  const measures = ((visit && visit.measurements) || []).map((m) => `${m.name} ${m.value}${m.unit ? ` ${m.unit}` : ''}`);
  if (visit && visit.weight) measures.push(`${L('Weight', 'الوزن')} ${visit.weight} kg`);
  if (visit && visit.height) measures.push(`${L('Height', 'الطول')} ${visit.height} cm`);
  if (visit && visit.head) measures.push(`${L('Head circumference', 'محيط الرأس')} ${visit.head} cm`);
  if (measures.length) sections.push({ id: 'measures', title: L('Measurements', 'القياسات'), lines: measures });

  const assessment = [];
  if (visit && visit.diagnosis) assessment.push(visit.diagnosis);
  for (const code of (visit && visit.icd) || []) {
    const item = icdByCode(code);
    assessment.push(item ? `${item.code} · ${lang === 'ar' && item.ar ? item.ar : item.en}` : code);
  }
  if (assessment.length) sections.push({ id: 'assessment', title: L('Assessment', 'التشخيص'), lines: assessment });

  const plan = [];
  for (const r of (visit && visit.rx) || []) {
    if (!r || !r.name) continue;
    plan.push([r.name, r.dose, r.freq, r.days ? `${r.days} ${L('days', 'يوم')}` : ''].filter(Boolean).join(' · '));
  }
  if (visit && visit.advice) plan.push(`${L('Advice', 'النصيحة')}: ${visit.advice}`);
  if (visit && visit.notes) plan.push(`${L('Notes', 'ملاحظات')}: ${visit.notes}`);
  if (plan.length) sections.push({ id: 'plan', title: L('Plan', 'الخطة'), lines: plan });

  const next = (appointments || []).filter((a) => a.patientId === (patient && patient.id) && !a.deleted && String(a.date) >= (today || '') && a.status !== 'cancelled').sort((a, b) => (String(a.date) + a.time).localeCompare(String(b.date) + b.time))[0];
  sections.push({
    id: 'followup', title: L('Follow-up', 'المتابعة'),
    lines: [next ? `${day(next.date)} ${next.time || ''}`.trim() : L('No appointment booked yet.', 'مفيش ميعاد محجوز لحد الآن.')],
  });

  return {
    title: L('Medical report', 'تقرير طبي'),
    generatedNote: L('Written from the clinic record. The doctor reads, edits and signs it; it is not a diagnosis made by software.', 'مكتوب من سجل العيادة. الطبيب يقرأه ويعدله ويوقعه؛ مش تشخيص من برنامج.'),
    sections,
    flags: clinicalFlags({ patient, visit, visits, appointments, today }),
  };
}

export function reportText(model) {
  const out = [];
  for (const s of model.sections) { out.push(`— ${s.title} —`); out.push(...s.lines); out.push(''); }
  if (model.flags.length) { out.push('— Checks —'); out.push(...model.flags.map((f) => `• ${f.en}`)); out.push(''); }
  out.push(model.generatedNote);
  return out.join('\n');
}
