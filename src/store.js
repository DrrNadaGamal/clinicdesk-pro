// Local-first data layer: everything lives in this browser's IndexedDB (works offline).
// A tiny in-memory mirror feeds React; BroadcastChannel keeps other open tabs (e.g. the waiting-room screen) in sync.
import { useSyncExternalStore } from 'react';
import { uid } from './util.js';

const DB_NAME = 'clinicdesk-pro';
export const STORES = ['patients', 'doctors', 'appointments', 'visits', 'invoices', 'expenses', 'attachments', 'dental', 'procedures', 'vascular', 'vaccinations', 'growth', 'activity', 'outbox', 'waLeads', 'labOrders', 'stock', 'stockMoves', 'settings'];
let db = null;
let state = { ready: false, session: null };
const subs = new Set();
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('clinicdesk-pro') : null;

const emit = () => { state = { ...state }; subs.forEach((f) => f()); };
export const getState = () => state;
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useData = () => useSyncExternalStore(subscribe, getState);

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 4);
    r.onupgradeneeded = () => { const d = r.result; [...STORES, 'blobs'].forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode); const out = fn(t.objectStore(store));
  t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined); t.onerror = () => rej(t.error);
});
const readAll = (s) => tx(s, 'readonly', (o) => o.getAll());

export async function reloadAll() {
  const next = {};
  for (const s of STORES) next[s] = await readAll(s);
  const settings = next.settings.find((x) => x.id === 'main') || null;
  state = { ...state, ...next, settings, ready: true };
  emit();
}

// ---- permissions ----
export const PERMS = [
  'patients.view', 'patients.edit', 'clinical.view', 'clinical.edit', 'appointments.manage',
  'billing.view', 'billing.edit', 'reports.view', 'trash.manage', 'team.manage', 'log.view', 'settings.edit',
];
const STORE_PERM = { labOrders: 'clinical.edit', visits: 'clinical.edit', attachments: 'clinical.edit', dental: 'clinical.edit', procedures: 'clinical.edit', vascular: 'clinical.edit', vaccinations: 'clinical.edit', growth: 'clinical.edit', invoices: 'billing.edit', expenses: 'billing.edit', patients: 'patients.edit', doctors: 'settings.edit' };
export function can(perm, s = state) {
  const u = s.session; if (!u || !s.settings) return false;
  return !!(s.settings.perms[u.role] || {})[perm];
}
export function currentUser() { return state.session; }
export function signIn(userId) {
  const u = (state.settings?.users || []).find((x) => x.id === userId); if (!u) return;
  sessionStorage.setItem('cdp-user', userId); state = { ...state, session: u }; emit(); log('sign in', 'session', u.name);
}
export function signOut() { sessionStorage.removeItem('cdp-user'); state = { ...state, session: null }; emit(); }
export function restoreSession() {
  const id = sessionStorage.getItem('cdp-user'); const u = (state.settings?.users || []).find((x) => x.id === id);
  if (u) { state = { ...state, session: u }; emit(); }
}

// ---- writes ----
export async function save(store, rec, opts = {}) {
  const need = STORE_PERM[store];
  if (!opts.pub && need && !can(need)) throw new Error('forbidden:' + need);
  const r = { ...rec, id: rec.id || uid(store[0]) };
  await tx(store, 'readwrite', (o) => o.put(r));
  const list = state[store] || [];
  const i = list.findIndex((x) => x.id === r.id);
  state = { ...state, [store]: i < 0 ? [...list, r] : list.map((x) => (x.id === r.id ? r : x)) };
  if (store === 'settings') state.settings = r;
  emit(); bc && bc.postMessage('changed');
  return r;
}
export async function bulk(store, recs) {
  await new Promise((res, rej) => { const t = db.transaction(store, 'readwrite'); const o = t.objectStore(store); recs.forEach((r) => o.put(r)); t.oncomplete = res; t.onerror = () => rej(t.error); });
}
export async function hardDelete(store, id) {
  await tx(store, 'readwrite', (o) => o.delete(id));
  if (store === 'attachments') await tx('blobs', 'readwrite', (o) => o.delete(id));
  state = { ...state, [store]: state[store].filter((x) => x.id !== id) }; emit(); bc && bc.postMessage('changed');
}
export const softDelete = (store, rec, label) => { log('moved to recycle bin', store, label); return save(store, { ...rec, deleted: Date.now() }); };
export const restore = (store, rec, label) => { log('restored', store, label); const { deleted, ...r } = rec; return save(store, r); };
export async function putBlob(id, blob) { await tx('blobs', 'readwrite', (o) => o.put({ id, blob })); }
export async function getBlob(id) { const r = await tx('blobs', 'readonly', (o) => o.get(id)); return r?.blob; }

export function log(action, entity, label) {
  const u = state.session;
  return save('activity', { ts: Date.now(), user: u ? u.name : 'Public booking page', role: u ? u.role : 'public', action, entity, label }, { pub: true });
}

export async function wipeAll() {
  for (const s of [...STORES, 'blobs']) await tx(s, 'readwrite', (o) => o.clear());
  state = { ready: false, session: null }; emit();
}

export async function boot(seedFn) {
  db = await openDB();
  await reloadAll();
  if (!state.settings) { await seedFn({ save, putBlob, bulk }); await reloadAll(); }
  // v2.7: lab + pharmacy-lite demo data, added once, also for browsers that already hold v2.6 data
  if (!(state.settings || {}).labSeeded && !state.labOrders.length && !state.stock.length) {
    const { buildLabPharmSeed } = await import('./labdata.js'); const s = buildLabPharmSeed(state.patients, state.doctors);
    await bulk('labOrders', s.orders); await bulk('stock', s.stock); await bulk('stockMoves', s.moves);
    await bulk('settings', [{ ...state.settings, labSeeded: true }]); await reloadAll();
  }
  // v2.8: demo commission rates for doctors, added once (rates are editable on the Staff page)
  if (!(state.settings || {}).staffSeeded && state.doctors.length) {
    const demo = [40, 45, 40, 35];
    await bulk('doctors', state.doctors.map((x, i) => ({ ...x, commission: x.commission ?? demo[i % demo.length], fixed: x.fixed ?? 0, off: x.off || [] })));
    await bulk('settings', [{ ...state.settings, staffSeeded: true }]); await reloadAll();
  }
  restoreSession();
  if (bc) { let t; bc.onmessage = () => { clearTimeout(t); t = setTimeout(async () => { const sess = state.session; await reloadAll(); if (sess) { const u = state.settings.users.find((x) => x.id === sess.id); state = { ...state, session: u || null }; emit(); } }, 60); }; }
}
