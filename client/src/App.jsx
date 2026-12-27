import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';

const DEMO = import.meta.env.VITE_DEMO_MODE === 'true';
const SLOTS = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const prettyDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat('en', options).format(new Date(`${String(value).slice(0, 10)}T12:00:00`));

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const register = mode === 'register';

  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const result = await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: JSON.stringify(form) });
      onAuthenticated(result);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (DEMO) return <main className="auth-page"><div className="auth-art"><span className="sun">✳</span><span className="art-heart">♡</span><p>Sweety<br/>portfolio demo.</p><small>Explore a synthetic glucose tracker.</small></div><section className="auth-card"><div className="brand"><span className="brand-mark">s</span><span>Sweety</span></div><h1>Try a private demo session</h1><p className="subtle">This is a learning project, not a healthcare service. Use fictional readings only. No real name, email, password, or health information is required. Sessions expire after 24 hours.</p>{error && <div className="alert" role="alert">{error}</div>}<button className="primary full" disabled={busy} onClick={async ()=>{setBusy(true);setError('');try{onAuthenticated(await api('/demo/start',{method:'POST',body:'{}'}));}catch(err){setError(err.message);}finally{setBusy(false);}}}>{busy?'Starting demo…':'Start synthetic demo'}</button></section></main>;
  return <main className="auth-page">
    <div className="auth-art"><span className="sun">✳</span><span className="art-heart">♡</span><p>A little care,<br />one day at a time.</p><small>Your health journey, gently tracked.</small></div>
    <section className="auth-card">
      <div className="brand"><span className="brand-mark">s</span><span>Sweety</span></div>
      <div className="eyebrow">YOUR DAILY HEALTH COMPANION</div>
      <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
      <p className="subtle">{register ? 'A few details to get you started.' : 'Sign in to see how you’re doing.'}</p>
      <form onSubmit={submit} className="form-stack">
        {register && <label>Your name<input autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Jamie" required /></label>}
        <label>Email address<input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" required /></label>
        <label>Password<input type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={register ? 'At least 8 characters' : 'Your password'} required /></label>
        {error && <div className="alert" role="alert">{error}</div>}
        <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Log in'} <span>→</span></button>
      </form>
      <p className="auth-switch">{register ? 'Already have an account?' : 'New to Sweety?'} <button onClick={() => { setMode(register ? 'login' : 'register'); setError(''); }}> {register ? 'Log in' : 'Create an account'}</button></p>
      <div className="privacy-note">Your readings are private to your account.</div>
    </section>
  </main>;
}

function StatCard({ label, value, suffix = 'mg/dl', icon, tone }) {
  return <div className={`stat-card ${tone}`}><div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div><div className="stat-value">{value ?? '—'}{value !== null && <small> {suffix}</small>}</div></div>;
}

function ReportCard({ title, dateRange, stats, variant, children }) {
  return <section className={`report-card ${variant || ''}`}>
    <div className="report-heading"><div><h3>{title}</h3><p>{dateRange}</p></div><span className="report-count">{stats.count} {stats.count === 1 ? 'reading' : 'readings'}</span></div>
    {stats.count ? <div className="report-stats"><StatCard label="Highest" value={stats.highest} icon="↑" tone="peach" /><StatCard label="Lowest" value={stats.lowest} icon="↓" tone="mint" /><StatCard label="Average" value={stats.average} icon="≈" tone="lavender" /></div> : <div className="empty-state"><span>☼</span><strong>No readings yet</strong><small>Nothing recorded for this period.</small></div>}
    {children}
  </section>;
}

function ReadingForm({ initial, date, onSave, onCancel }) {
  const [form, setForm] = useState(initial || { date, slot: '', value: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { await onSave(form); if (!initial) setForm({ date: form.date, slot: '', value: '' }); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <form className="reading-form" onSubmit={submit}>
    <div className="form-title"><div><span className="eyebrow">{initial ? 'UPDATE ENTRY' : 'NEW ENTRY'}</span><h3>{initial ? 'Edit reading' : 'Add a reading'}</h3></div>{onCancel && <button type="button" className="icon-button" onClick={onCancel} aria-label="Close form">×</button>}</div>
    <label>Date<input type="date" max={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></label>
    <label>Time slot<select value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })} required><option value="" disabled>Select a time slot</option>{SLOTS.map((slot) => <option key={slot}>{slot}</option>)}</select></label>
    <label>Glucose value <span className="unit-hint">mg/dl</span><input type="number" min="40" max="600" step="1" inputMode="numeric" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder="e.g. 110" required /></label>
    {error && <div role="alert" className="alert">{error}</div>}
    <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Saving…' : initial ? 'Save changes' : 'Save reading'}</button>{onCancel && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}</div>
  </form>;
}

function RangeReport({ token, revision }) {
  const [start, setStart] = useState(() => today().slice(0, 7) + '-01');
  const [end, setEnd] = useState(today());
  const [range, setRange] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(revision);
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(''); setRange(null);
    try {
      const query = new URLSearchParams({ start, end });
      setRange(await api(`/reports/range?${query}`, { token }));
      setVersion(revision);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const current = range && version === revision;
  return <section className="panel range-panel">
    <h3>Custom date range</h3>
    <p className="subtle">Review readings across up to 366 days.</p>
    <form className="range-form" onSubmit={submit}>
      <label>Start date<input type="date" value={start} max={end || today()} onChange={e => { setStart(e.target.value); setRange(null); }} required disabled={busy}/></label>
      <label>End date<input type="date" min={start} max={today()} value={end} onChange={e => { setEnd(e.target.value); setRange(null); }} required disabled={busy}/></label>
      <button className="primary" disabled={busy}>{busy ? 'Loading…' : 'View report'}</button>
    </form>
    {error && <div className="alert" role="alert">{error}</div>}
    {range && !current && <p className="subtle" role="status">Readings changed. Refresh this report to see the latest results.</p>}
    {current && <ReportCard title="Range summary" stats={range} dateRange={`${prettyDate(range.start)} – ${prettyDate(range.end)}`}>
      {range.readings.length > 0 && <div className="range-readings">
        <h4>Readings in range</h4>
        <ul>{range.readings.map(reading => <li key={reading.id}><span>{prettyDate(reading.date)} · {reading.slot}</span><strong>{reading.value} mg/dl</strong></li>)}</ul>
      </div>}
    </ReportCard>}
  </section>;
}

function Dashboard({ user, token, onLogout }) {
  const [date, setDate] = useState(today());
  const [report, setReport] = useState(null);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const requestId = useRef(0);
  const selectedLabel = useMemo(() => prettyDate(date), [date]);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true); setError('');
    try {
      const data = await api(`/reports?date=${date}`, { token });
      if (id === requestId.current) setReport(data);
    }
    catch (err) { if (id === requestId.current) { setReport(null); setError(err.message); } }
    finally { if (id === requestId.current) setLoading(false); }
  }, [date, token]);
  useEffect(() => { refresh(); }, [refresh]);

  async function save(form) {
    await api(editing?.id ? `/readings/${editing.id}` : '/readings', { token, method: editing?.id ? 'PUT' : 'POST', body: JSON.stringify(form) });
    setRevision(v => v + 1); setEditing(null); setNotice(editing?.id ? 'Reading updated.' : 'Reading saved.');
    if (form.date !== date) setDate(form.date);
    else await refresh();
    window.setTimeout(() => setNotice(''), 3000);
  }
  async function remove(reading) {
    if (!window.confirm(`Delete the ${reading.slot} reading of ${reading.value} mg/dl?`)) return;
    try { await api(`/readings/${reading.id}`, { token, method: 'DELETE' }); setRevision(v => v + 1); setNotice('Reading deleted.'); await refresh(); }
    catch (err) { setError(err.message); }
  }
  const prev = report?.previousMonth;
  const monthEnd = prev?.end ? prettyDate(prev.end) : '';
  const monthLabel = prev?.start ? `${prettyDate(prev.start, { day: 'numeric', month: 'short' })} – ${monthEnd}` : '';

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">s</span><span>Sweety</span></div><div className="topbar-right"><span className="welcome">Hi, {user.name}</span><div className="avatar">{user.name?.[0]?.toUpperCase()}</div><button className="logout" onClick={onLogout}>Log out</button></div></header>
    <main className="dashboard">
      {DEMO && <div className="notice" role="note">Portfolio demo: fictional readings only. Not a medical tool. Demo sessions expire after 24 hours.</div>}
      <div className="page-intro"><div><div className="eyebrow">YOUR HEALTH, AT A GLANCE</div><h1>A softer way to keep track.</h1><p>Every reading is a small step in caring for yourself.</p></div><div className="date-control"><label htmlFor="report-date">REPORT DATE</label><input id="report-date" type="date" max={today()} value={date} onChange={(e) => { if (e.target.value && e.target.value <= today()) { setDate(e.target.value); setEditing(null); } }} /></div></div>
      {notice && <div className="notice" role="status">✓ {notice}</div>}{error && <div className="alert global-alert" role="alert">{error} <button className="secondary retry-button" onClick={refresh}>Retry</button></div>}
      {loading && <div className="loading">Gathering your readings…</div>}
      {!loading && report && <div className="content-grid">
        <div className="main-column">
          <ReportCard title="Daily report" dateRange={selectedLabel} stats={report.daily} variant="daily-report">
            {report.daily.readings.length > 0 && <div className="reading-list"><div className="list-heading"><h4>Readings for this day</h4><span>{report.daily.count}/4 entries</span></div>{report.daily.readings.map((reading) => <div className="reading-row" key={reading.id}><div className="slot-dot" /><div className="reading-details"><strong>{reading.slot}</strong><small>{prettyDate(reading.date)}</small></div><div className="reading-value">{reading.value}<small> mg/dl</small></div><button aria-label={`Edit ${reading.slot}`} className="row-action" onClick={() => setEditing(reading)}>✎</button><button aria-label={`Delete ${reading.slot}`} className="row-action delete-action" onClick={() => remove(reading)}>×</button></div>)}</div>}
          </ReportCard>
          {editing && <section className="panel edit-panel"><ReadingForm key={editing.id} initial={{ ...editing, date: String(editing.date).slice(0, 10) }} date={date} onSave={save} onCancel={() => setEditing(null)} /></section>}
        </div>
        <aside className="side-column">
          <section className="panel add-panel"><ReadingForm key={date} date={date} onSave={save} /></section>
          <ReportCard title="Month to date" dateRange={`${prettyDate(report.monthToDate.start, { day: 'numeric', month: 'short' })} – ${selectedLabel}`} stats={report.monthToDate} variant="compact-report" />
          <ReportCard title="Previous month" dateRange={monthLabel} stats={report.previousMonth} variant="compact-report" />
          <div className="gentle-note"><span>✿</span><p>Patterns take time. Keep showing up for yourself, one day at a time.</p></div>
        </aside>
      </div>}
      <div className="range-section"><RangeReport token={token} revision={revision} /></div>
      <footer className="page-footer">Sweety helps you keep track. It doesn’t replace advice from your care team.</footer>
    </main>
  </div>;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    const token = localStorage.getItem(DEMO ? 'sweety_demo_token' : 'sweety_token');
    if (!token) { setChecking(false); return; }
    api('/auth/me', { token }).then(({ user }) => setSession({ token, user })).catch(() => localStorage.removeItem(DEMO ? 'sweety_demo_token' : 'sweety_token')).finally(() => setChecking(false));
  }, []);
  function authenticated(result) { localStorage.setItem(DEMO ? 'sweety_demo_token' : 'sweety_token', result.token); setSession(result); }
  function logout() { localStorage.removeItem(DEMO ? 'sweety_demo_token' : 'sweety_token'); setSession(null); }
  if (checking) return <div className="loading full-page">Getting things ready…</div>;
  return session ? <Dashboard user={session.user} token={session.token} onLogout={logout} /> : <AuthScreen onAuthenticated={authenticated} />;
}
