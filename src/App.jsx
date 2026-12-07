import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, Link, useLocation } from 'react-router-dom';
import { useData, can, signIn, signOut, setBranch } from './store.js';
import { useT } from './i18n.jsx';
import { Icon, Avatar } from './ui.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Staff from './pages/Staff.jsx';
import Lab from './pages/Lab.jsx';
import Pharmacy from './pages/Pharmacy.jsx';
import Charges from './pages/Charges.jsx';
import Claims from './pages/Claims.jsx';
import HR from './pages/HR.jsx';
import Attendance from './pages/Attendance.jsx';
import Growth from './pages/Growth.jsx';
import { ClinicSite } from './pages/Site.jsx';
import Patients from './pages/Patients.jsx';
import Groups from './pages/Groups.jsx';
import PatientFile from './pages/PatientFile.jsx';
import Appointments from './pages/Appointments.jsx';
import Notify from './pages/Notify.jsx';
import Accounts from './pages/Accounts.jsx';
import { Team, Trash, ActivityLog, Settings } from './pages/Admin.jsx';
import { Book, Queue, CheckIn } from './pages/Public.jsx';
import WhatsAppBooking from './pages/WhatsAppBooking.jsx';
import Cloud from './pages/Cloud.jsx';
import Portal from './pages/Portal.jsx';

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => { const a = () => setOn(true), b = () => setOn(false); window.addEventListener('online', a); window.addEventListener('offline', b); return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); }; }, []);
  return on;
}

export function LangSwitch() {
  const { lang, setLang } = useT();
  return <button className="chip" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label="Language"><Icon name="globe" size={15} /> {lang === 'ar' ? 'English' : 'العربية'}</button>;
}

function Login() {
  const d = useData(); const { t, pick } = useT();
  const roleLabel = { admin: 'Owner / admin', doctor: 'Doctor', receptionist: 'Receptionist', accountant: 'Accountant' };
  const blurb = { admin: 'Sees everything and manages the team', doctor: 'Patient files, X-rays, dental chart, prescriptions', receptionist: 'Appointments and billing, no medical notes', accountant: 'Accounts, expenses and reports, no patient medical data' };
  return (
    <div className="login">
      <div className="login-card">
        <div className="login-top"><div className="brand dark"><span className="mark"><Icon name="plus" /></span><span className="label">ClinicDesk Pro</span></div><LangSwitch /></div>
        <h1>{t('Who is signing in?')}</h1>
        <p className="muted">{t('Demo: pick a team member. Each role sees different parts of the clinic. No password in the demo.')}</p>
        <div className="role-grid">
          {!(d.settings && d.settings.users) && <p className="muted">{t('Loading the clinic from the server...')}</p>}
          {(d.settings?.users || []).map((u) => (
            <button key={u.id} className="role-card" onClick={() => signIn(u.id)}>
              <Avatar name={u.name} /><div><b>{pick(u, 'name')}</b><span className="tag">{t(roleLabel[u.role])}</span><small>{t(blurb[u.role])}</small></div>
            </button>
          ))}
        </div>
        <div className="login-links">
          <Link to="/site" className="btn ghost"><Icon name="globe" size={16} /> {t('Open the clinic website')}</Link>
          <Link to="/book" className="btn ghost"><Icon name="cal" size={16} /> {t('Open the patient booking page')}</Link>
          <Link to="/queue" className="btn ghost"><Icon name="tv" size={16} /> {t('Open the waiting-room screen')}</Link>
          <Link to="/checkin" className="btn ghost"><Icon name="check" size={16} /> {t('Open the patient check-in page')}</Link>
          <Link to="/wa" className="btn ghost"><Icon name="send" size={16} /> {t('Try the WhatsApp booking chat')}</Link>
        </div>
        <p className="tiny muted">{t('Demo data is synthetic and stored only in this browser. It works offline once loaded.')}</p>
      </div>
    </div>
  );
}

export default function App() {
  const d = useData(); const { t, pick } = useT(); const online = useOnline(); const loc = useLocation();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [loc.pathname]);
  const pub = loc.pathname === '/site' || loc.pathname === '/book' || loc.pathname === '/queue' || loc.pathname === '/wa' || loc.pathname === '/portal' || loc.pathname === '/checkin';
  if (pub) return <Routes><Route path="/site" element={<ClinicSite />} /><Route path="/book" element={<Book />} /><Route path="/queue" element={<Queue />} /><Route path="/checkin" element={<CheckIn />} /><Route path="/wa" element={<WhatsAppBooking />} /><Route path="/portal" element={<Portal />} /></Routes>;
  if (!d.session) return <Login />;

  const nav = [
    ['/', 'Dashboard', 'home', true],
    can('patients.view') && ['/patients', 'Patients', 'users'],
    can('clinical.view') && ['/groups', 'Diagnosis groups', 'chart'],
    can('appointments.manage') && ['/appointments', 'Appointments', 'cal'],
    can('patients.view') && ['/growth', 'Marketing & growth', 'chart'],
    can('appointments.manage') && ['/notify', 'Messages', 'bell'],
    (can('billing.view') || can('billing.edit')) && ['/charges', 'Charges', 'receipt'],
    can('clinical.view') && ['/lab', 'Lab', 'chart'],
    (can('clinical.edit') || can('appointments.manage')) && ['/pharmacy', 'Pharmacy', 'shield'],
    (can('billing.view') || can('reports.view')) && ['/accounts', 'Accounts', 'wallet'],
    (can('billing.view') || can('billing.edit')) && ['/claims', 'Claims', 'receipt'],
    can('team.manage') && ['/staff', 'Staff & commission', 'users'],
    can('team.manage') && ['/hr', 'HR', 'users'],
    can('team.manage') && ['/attendance', 'Attendance', 'clock'],
    can('team.manage') && ['/team', 'Team & permissions', 'shield'],
    can('trash.manage') && ['/trash', 'Recycle bin', 'trash'],
    can('log.view') && ['/log', 'Activity log', 'log'],
    can('settings.edit') && ['/cloud', 'Cloud', 'wifi'],
    can('settings.edit') && ['/settings', 'Settings', 'gear'],
  ].filter(Boolean);
  const guard = (perm, el) => (can(perm) ? el : <Navigate to="/" replace />);
  const u = d.session;
  return (
    <div className="layout">
      <aside className={`sidebar no-print ${menu ? 'open' : ''}`}>
        <div className="brand"><span className="mark"><Icon name="plus" /></span><span className="label">ClinicDesk Pro</span></div>
        <nav className="nav">
          {nav.map(([to, label, ico, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}><Icon name={ico} /><span className="label">{t(label)}</span></NavLink>)}
          <a href="#/queue" target="_blank" rel="noreferrer"><Icon name="tv" /><span className="label">{t('Waiting-room screen')}</span></a>
          <a href="#/site" target="_blank" rel="noreferrer"><Icon name="globe" /><span className="label">{t('Clinic website')}</span></a>
          <a href="#/book" target="_blank" rel="noreferrer"><Icon name="link" /><span className="label">{t('Patient booking page')}</span></a>
        </nav>
        <div className="foot">ClinicDesk Pro v3.15 · {t('portfolio demo')}<br />{t('All records are synthetic.')}</div>
      </aside>
      <main className="main">
        <div className="appbar no-print">
          <button className="burger" onClick={() => setMenu(!menu)} aria-label="Menu"><span /><span /><span /></button>
          <div className="spacer" />
          {(d.settings?.branches || []).length > 0 && (
            <select className="chip" aria-label={t('Branch')} value={d.branch || ''} onChange={(e) => setBranch(e.target.value)}>
              <option value="">{t('All branches')}</option>
              {(d.settings?.branches || []).map((b) => <option key={b.id} value={b.id}>{pick(b, 'name')}</option>)}
            </select>
          )}
          <span className={`pill ${online ? 'on' : 'off'}`} title={t('Works offline: your data is stored in this browser')}><Icon name="wifi" size={14} /> {online ? t('Online') : t('Offline mode: all changes are saved on this device')}</span>
          <LangSwitch />
          <div className="whoami"><Avatar name={u.name} /><div><b>{pick(u, 'name')}</b><small>{pick(u, 'title')}</small></div></div>
          <button className="chip" onClick={signOut}><Icon name="out" size={15} /> {t('Sign out')}</button>
        </div>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/patients" element={guard('patients.view', <Patients />)} />
          <Route path="/patients/:id" element={guard('patients.view', <PatientFile />)} />
          <Route path="/groups" element={guard('clinical.view', <Groups />)} />
          <Route path="/appointments" element={guard('appointments.manage', <Appointments />)} />
          <Route path="/notify" element={guard('appointments.manage', <Notify />)} />
          <Route path="/claims" element={(can('billing.view') || can('billing.edit')) ? <Claims /> : <Navigate to="/" replace />} />
          <Route path="/accounts" element={(can('billing.view') || can('reports.view')) ? <Accounts /> : <Navigate to="/" replace />} />
          <Route path="/charges" element={(can('billing.view') || can('billing.edit')) ? <Charges /> : <Navigate to="/" replace />} />
          <Route path="/lab" element={guard('clinical.view', <Lab />)} />
          <Route path="/pharmacy" element={(can('clinical.edit') || can('appointments.manage')) ? <Pharmacy /> : <Navigate to="/" replace />} />
          <Route path="/staff" element={guard('team.manage', <Staff />)} />
          <Route path="/hr" element={guard('team.manage', <HR />)} />
          <Route path="/attendance" element={guard('team.manage', <Attendance />)} />
          <Route path="/growth" element={guard('patients.view', <Growth />)} />
          <Route path="/team" element={guard('team.manage', <Team />)} />
          <Route path="/trash" element={guard('trash.manage', <Trash />)} />
          <Route path="/log" element={guard('log.view', <ActivityLog />)} />
          <Route path="/cloud" element={guard('settings.edit', <Cloud />)} />
          <Route path="/settings" element={guard('settings.edit', <Settings />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
