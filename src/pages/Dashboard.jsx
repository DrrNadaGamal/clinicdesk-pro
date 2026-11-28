import { Link } from 'react-router-dom';
import { useData, can } from '../store.js';
import { useT } from '../i18n.jsx';
import { Badge, Bars, Icon } from '../ui.jsx';
import { today, addDays, invoiceTotals, live, monthKey, ageOf } from '../util.js';
import { cardFor, counts, nextDose } from '../vax.js';

export function monthlyFinance(d, n = 6) {
  const out = []; const base = new Date(); base.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(base.getFullYear(), base.getMonth() - i, 1); const k = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    const income = d.invoices.filter((x) => !x.deleted).flatMap((x) => x.payments).filter((p) => monthKey(p.date) === k).reduce((s, p) => s + p.amount, 0);
    const exp = d.expenses.filter((x) => !x.deleted && monthKey(x.date) === k).reduce((s, x) => s + x.amount, 0);
    out.push({ k, label: m.toLocaleString('en', { month: 'short' }), income, expenses: exp, profit: income - exp });
  }
  return out;
}

export default function Dashboard() {
  const d = useData(); const { t, pick, money, lang, date } = useT(); const T = today();
  const docs = d.doctors; const doc = (id) => docs.find((x) => x.id === id);
  const appts = d.appointments.filter((a) => !a.deleted);
  const todays = appts.filter((a) => a.date === T && live(a)).sort((a, b) => a.time.localeCompare(b.time));
  const pending = appts.filter((a) => a.status === 'pending');
  const waiting = todays.filter((a) => a.status === 'checked_in').length;
  const tomorrow = appts.filter((a) => a.date === addDays(T, 1) && (a.status === 'scheduled'));
  const invs = d.invoices.filter((i) => !i.deleted);
  const outstanding = invs.reduce((s, i) => s + Math.max(0, invoiceTotals(i).due), 0);
  const overdue = invs.flatMap((i) => (i.plan ? i.plan.installments.filter((x) => !x.paidAt && x.due < T).map((x) => ({ ...x, inv: i })) : []));
  const fin = monthlyFinance(d); const cur = fin[fin.length - 1];
  const pname = (a) => (a.patientId ? d.patients.find((p) => p.id === a.patientId)?.name : a.guest?.name) || '-';
  const showFin = can('reports.view'); const showBill = can('billing.view');
  const dash = (n) => (lang === 'ar' ? n.toLocaleString('ar-EG') : n);
  const greet = d.session && pick(d.session, 'name');
  const vaxDue = d.patients.filter((p) => !p.deleted && p.birth && ageOf(p.birth) < 18)
    .map((p) => { const card = cardFor(p, d.vaccinations); const c = counts(card); return { p, c, next: nextDose(card) }; })
    .filter((x) => x.c.overdue + x.c.due > 0)
    .sort((a, b) => b.c.overdue - a.c.overdue || (a.next?.due || '').localeCompare(b.next?.due || ''));
  return (
    <>
      <div className="topbar"><div><h1>{t('Hello, {name}', { name: greet })}</h1><p className="muted">{t('Here is how the clinic looks today.')}</p></div>
        {can('appointments.manage') && <Link className="btn primary" to="/appointments"><Icon name="plus" size={16} /> {t('New appointment')}</Link>}</div>
      <div className="stats">
        <div className="stat"><span className="k">{t("Today's appointments")}</span><b>{dash(todays.length)}</b><small>{dash(waiting)} {t('waiting now')}</small></div>
        {can('appointments.manage') && <Link to="/appointments" className="stat link"><span className="k">{t('Online requests')}</span><b>{dash(pending.length)}</b><small>{t('need your confirmation')}</small></Link>}
        {showBill && <div className="stat"><span className="k">{t('Outstanding balance')}</span><b>{money(outstanding)}</b><small>{dash(overdue.length)} {t('overdue installments')}</small></div>}
        {showFin && <div className="stat"><span className="k">{t('This month: income')}</span><b>{money(cur.income)}</b><small>{t('expenses')} {money(cur.expenses)}</small></div>}
        {showFin && <div className="stat"><span className="k">{t('This month: net profit')}</span><b className={cur.profit < 0 ? 'neg' : 'pos'}>{money(cur.profit)}</b><small>{t('income minus expenses')}</small></div>}
        {!showFin && !showBill && <div className="stat"><span className="k">{t("Tomorrow's reminders")}</span><b>{dash(tomorrow.length)}</b><small>{t('appointments to confirm with patients')}</small></div>}
      </div>
      <div className="grid2">
        <section className="card">
          <div className="card-h"><h2>{t("Today's schedule")}</h2><Link to="/appointments" className="link-s">{t('Open board')}</Link></div>
          {todays.length === 0 ? <div className="empty">{t('Nothing booked today.')}</div> : (
            <table className="tbl"><tbody>
              {todays.map((a) => (
                <tr key={a.id}><td className="mono">{a.time}</td><td><b>{pname(a)}</b><small className="sub">{pick(doc(a.doctorId), 'name')}</small></td><td><Badge status={a.status} /></td></tr>
              ))}
            </tbody></table>
          )}
        </section>
        <div className="stack">
          {showFin && (
            <section className="card"><div className="card-h"><h2>{t('Income vs expenses (6 months)')}</h2></div>
              <Bars data={fin} series={[{ key: 'income', color: '#0e7c7b' }, { key: 'expenses', color: '#e9b949' }]} fmt={(v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : v)} />
              <div className="legend"><i style={{ background: '#0e7c7b' }} /> {t('Income')} <i style={{ background: '#e9b949' }} /> {t('Expenses')}</div>
            </section>
          )}
          {can('clinical.view') && vaxDue.length > 0 && (
            <section className="card"><div className="card-h"><h2><Icon name="shield" size={17} /> {t('Vaccinations due')}</h2><span className="tag">{dash(vaxDue.length)}</span></div>
              <table className="tbl"><tbody>{vaxDue.slice(0, 5).map(({ p, c, next }) => (
                <tr key={p.id}><td><Link to={`/patients/${p.id}`}><b>{p.name}</b></Link><small className="sub">{next ? (lang === 'ar' ? next.dose.ar : next.dose.en) : ''}</small></td>
                  <td className="mono">{next ? date(next.due) : ''}</td>
                  <td>{c.overdue ? <Badge status="overdue" label={`${dash(c.overdue)} ${t('overdue')}`} /> : <Badge status="due" />}</td></tr>))}</tbody></table>
              <p className="tiny muted">{t('From the vaccination card of every child under 18, against the clinic’s schedule.')}</p>
            </section>
          )}
          <section className="card"><div className="card-h"><h2>{t('Needs attention')}</h2></div>
            <ul className="todo">
              {pending.length > 0 && can('appointments.manage') && <li><Icon name="clock" size={16} /><Link to="/appointments">{t('{n} online booking requests are waiting for confirmation', { n: dash(pending.length) })}</Link></li>}
              {tomorrow.length > 0 && can('appointments.manage') && <li><Icon name="bell" size={16} /><Link to="/notify">{t('{n} patients to remind for tomorrow', { n: dash(tomorrow.length) })}</Link></li>}
              {overdue.length > 0 && showBill && <li><Icon name="wallet" size={16} /><Link to="/accounts">{t('{n} installments are overdue', { n: dash(overdue.length) })}</Link></li>}
              {!pending.length && !tomorrow.length && !overdue.length && <li className="muted">{t('All clear.')}</li>}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
