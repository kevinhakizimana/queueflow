import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
const api = import.meta.env.VITE_API_URL || 'http://localhost:3002';
const states = ['queued','running','completed','failed'];
const next = { queued: ['running','failed'], running: ['completed','failed'], failed: ['queued'], completed: [] };
async function request(path, method = 'GET', body) {
  const response = await fetch(api + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Request failed');
  return data;
}
function App() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('normal');
  const [events, setEvents] = useState(null);
  const [loading, setLoading] = useState(true);
  const reload = () => request('/items').then(setItems);
  useEffect(() => { reload().catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  async function create(e) {
    e.preventDefault();
    try { await request('/items','POST',{ title, description, priority }); setTitle(''); setDescription(''); await reload(); setError(''); }
    catch(e) { setError(e.message); }
  }
  async function transition(id, state) {
    try { await request('/items/' + id + '/state','PATCH',{ state }); await reload(); setError(''); }
    catch(e) { setError(e.message); }
  }
  async function history(id) {
    try { setEvents(await request('/items/' + id + '/events')); setError(''); }
    catch(e) { setError(e.message); }
  }
  return <main><header><strong>QueueFlow</strong><span>Work management</span></header>
    <section className="intro"><small>WORKSPACE</small><h1>Work queue</h1><p>Track tasks through each stage of delivery.</p></section>
    {error && <p role="alert" className="error">{error}</p>}
    <form onSubmit={create}><label>Task title<input required maxLength={160} value={title} onChange={e => setTitle(e.target.value)}/></label>
      <label>Description<input maxLength={4000} value={description} onChange={e => setDescription(e.target.value)}/></label>
      <label>Priority<select value={priority} onChange={e => setPriority(e.target.value)}>{['low','normal','high'].map(p => <option key={p}>{p}</option>)}</select></label>
      <button>Add task</button></form>
    {loading ? <p>Loading tasks…</p> : <div className="board">{states.map(state => <section key={state}><h2>{state} · {items.filter(i => i.state === state).length}</h2>
      {items.filter(i => i.state === state).map(i => <article key={i.id}><strong>{i.title}</strong><p>{i.description}</p><small>{i.priority} priority</small>
        <div>{next[state].map(s => <button key={s} onClick={() => transition(i.id,s)}>{s}</button>)}<button onClick={() => history(i.id)}>History</button></div></article>)}
    </section>)}</div>}
    {events && <aside><button onClick={() => setEvents(null)}>Close</button><h2>Task history</h2>{events.map((e,i) => <p key={i}>{e.state} · {new Date(e.created_at).toLocaleString()}</p>)}</aside>}
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
