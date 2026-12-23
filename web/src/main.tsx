import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
const api = import.meta.env.VITE_API_URL || 'http://localhost:3002';
type Row = Record<string, any>;
type Catalog = { organizations: Row[]; branches: Row[]; services: Row[] };
async function request(path: string, body?: unknown) {
  const r = await fetch(api + '/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json();
  if (!r.ok) throw new Error(data.message || 'Request failed');
  return data;
}
function App() {
  const [catalog, setCatalog] = useState<Catalog>({ organizations: [], branches: [], services: [] });
  const [tickets, setTickets] = useState<Row[]>([]);
  const [appointments, setAppointments] = useState<Row[]>([]);
  const [analytics, setAnalytics] = useState<Row[]>([]);
  const [page, setPage] = useState('Workspace');
  const [error, setError] = useState('');
  const [form, setForm] = useState('');
  const [transferId, setTransferId] = useState('');
  async function load() {
    try {
      const [c,t,a,m] = await Promise.all([request('catalog'), request('tickets'), request('appointments'), request('analytics')]);
      setCatalog(c); setTickets(t); setAppointments(a); setAnalytics(m); setError('');
    } catch (e) { setError((e as Error).message); }
  }
  useEffect(() => {
    void load();
    let socket: WebSocket;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      socket = new WebSocket(api.replace(/^http/, 'ws') + '/display-socket');
      socket.onmessage = () => { void load(); };
      socket.onclose = () => { if (!stopped) timer = setTimeout(connect, 3000); };
    };
    connect();
    return () => { stopped = true; clearTimeout(timer); socket.close(); };
  }, []);
  async function action(path: string, body: unknown) {
    try { await request(path, body); setForm(''); await load(); }
    catch (e) { setError((e as Error).message); }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d: Row = Object.fromEntries(new FormData(e.currentTarget));
    if (form === 'services') { d.durationMinutes = Number(d.durationMinutes); d.capacity = Number(d.capacity); }
    if (form === 'appointments') d.startsAt = new Date(d.startsAt).toISOString();
    if (form === 'transfer') { await action('tickets/' + transferId + '/transfer', d); return; }
    await action(form, d);
  }
  const field = (label: string, name: string, type = 'text') => <label>{label}<input name={name} type={type} required/></label>;
  const select = (label: string, name: string, rows: Row[]) => <label>{label}<select name={name} required><option value="">Choose</option>{rows.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>;
  const publicDisplay = page === 'Display';
  return <main className={publicDisplay ? 'display' : ''}>
    <header><strong>QueueFlow</strong><span>Service desk</span></header>
    <nav>{['Workspace','Appointments','Tickets','Display','Analytics'].map(p => <button className={p === page ? 'active' : ''} key={p} onClick={() => { setPage(p); setForm(''); }}>{p}</button>)}</nav>
    <h1>{page}</h1>{error && <p role="alert">{error}</p>}
    {page === 'Workspace' && <><p>Configure organizations, branches and services.</p>
      <nav>{['organizations','branches','services'].map(f => <button key={f} onClick={() => setForm(f)}>Add {f.slice(0,-1)}</button>)}</nav></>}
    {page === 'Appointments' && <button onClick={() => setForm('appointments')}>Book appointment</button>}
    {page === 'Tickets' && <button onClick={() => setForm('tickets')}>Issue walk-in ticket</button>}
    {form && <form onSubmit={submit}><h2>{form}</h2>
      {form === 'organizations' && field('Organization name','name')}
      {form === 'branches' && <>{select('Organization','organizationId',catalog.organizations)}{field('Branch name','name')}</>}
      {form === 'services' && <>{select('Branch','branchId',catalog.branches)}{field('Service name','name')}{field('Duration in minutes','durationMinutes','number')}{field('Capacity','capacity','number')}</>}
      {form === 'appointments' && <>{select('Service','serviceId',catalog.services)}{field('Customer','customer')}{field('Start time','startsAt','datetime-local')}</>}
      {form === 'tickets' && select('Service','serviceId',catalog.services)}
      {form === 'transfer' && select('Destination service','serviceId',catalog.services)}
      <button>Save</button><button type="button" onClick={() => setForm('')}>Cancel</button></form>}
    {page === 'Workspace' && <section>{catalog.branches.map(b => <article key={b.id}><h2>{b.name}</h2>{catalog.services.filter(s => s.branch_id === b.id).map(s => <p key={s.id}>{s.name} · {s.duration_minutes} min · capacity {s.capacity}</p>)}</article>)}</section>}
    {page === 'Appointments' && appointments.map(a => <article key={a.id}><strong>{a.service_name} · {a.customer}</strong><p>{new Date(a.starts_at).toLocaleString()} · {a.status}</p>
      {a.status === 'booked' && <><button onClick={() => void action('tickets', { appointmentId: a.id })}>Check in</button><button onClick={() => void action('appointments/' + a.id + '/cancelled', {})}>Cancel</button><button onClick={() => void action('appointments/' + a.id + '/no_show', {})}>No show</button></>}</article>)}
    {page === 'Tickets' && <><form onSubmit={e => { e.preventDefault(); const d = new FormData(e.currentTarget); void action('tickets/call-next', Object.fromEntries(d)); }}>
      {select('Service','serviceId',catalog.services)}{field('Desk','desk')}<button>Call next</button></form>
      {tickets.map(t => <article key={t.id}><strong>#{t.number} · {t.service_name}</strong><p>{t.status} · {t.desk}</p>
        {(t.status === 'called' ? ['recall','serve','absent','skip','pause','transfer'] : t.status === 'paused' ? ['resume'] : t.status === 'waiting' ? ['cancel','transfer'] : []).map((a: string) => <button key={a} onClick={() => { if (a === 'transfer') { setTransferId(t.id); setForm('transfer'); return; } void action('tickets/' + t.id + '/' + a, {}); }}>{a}</button>)}</article>)}</>}
    {publicDisplay && <><button onClick={() => void document.documentElement.requestFullscreen()}>Fullscreen</button>{tickets.filter(t => t.status === 'called').map(t => <article key={t.id}><h2>#{t.number}</h2><p>{t.desk} · {t.service_name}</p></article>)}</>}
    {page === 'Analytics' && analytics.map(a => <article key={a.service_name}><strong>{a.service_name}</strong><p>{a.served} served · {a.absent} absent · {Number(a.average_wait_minutes).toFixed(1)} min average wait</p></article>)}
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
