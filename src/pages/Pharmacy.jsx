import { useState } from 'react';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Empty, Field } from '../ui.jsx';
import { today, addDays, uid, downloadCSV } from '../util.js';

const stateOf = (i) => (i.exp < today() ? 'expired' : i.qty <= i.min ? 'lowstock' : i.exp <= addDays(today(), 60) ? 'expiring' : 'instock');
const LABEL = { expired: 'Expired', lowstock: 'Low stock', expiring: 'Expires soon', instock: 'In stock' };

function ItemModal({ item, onClose }) {
  const { t } = useT(); const [f, setF] = useState(item || { name: '', nameAr: '', unit: 'strip', qty: 0, min: 10, price: 0, exp: addDays(today(), 365) }); const [err, setErr] = useState('');
  const set = (k, v) => setF({ ...f, [k]: v });
  const store = async () => {
    if (f.name.trim().length < 2) return setErr(t('Enter the item name.'));
    await save('stock', { ...f, id: f.id || uid('st'), name: f.name.trim(), qty: Number(f.qty) || 0, min: Number(f.min) || 0, price: Number(f.price) || 0 }, { pub: true });
    log(item ? 'stock item edited' : 'stock item added', 'stock', f.name); onClose();
  };
  return (
    <Modal title={item ? t('Edit item') : t('Add item')} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={store}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Name (English)')}><input value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label={t('Name (Arabic)')}><input value={f.nameAr || ''} onChange={(e) => set('nameAr', e.target.value)} dir="rtl" /></Field>
        <Field label={t('Unit')}><input value={f.unit} onChange={(e) => set('unit', e.target.value)} /></Field>
        <Field label={t('Quantity')}><input type="number" min="0" value={f.qty} onChange={(e) => set('qty', e.target.value)} /></Field>
        <Field label={t('Reorder level')}><input type="number" min="0" value={f.min} onChange={(e) => set('min', e.target.value)} /></Field>
        <Field label={t('Selling price (EGP)')}><input type="number" min="0" value={f.price} onChange={(e) => set('price', e.target.value)} /></Field>
        <Field label={t('Expiry date')}><input type="date" value={f.exp} onChange={(e) => set('exp', e.target.value)} /></Field>
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

function MoveModal({ item, kind, onClose }) {
  const d = useData(); const { t, lang } = useT(); const out = kind === 'out';
  const [qty, setQty] = useState(1); const [q, setQ] = useState(''); const [pid, setPid] = useState(''); const [exp, setExp] = useState(''); const [err, setErr] = useState('');
  const matches = q.length > 1 ? d.patients.filter((p) => !p.deleted && p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 4) : [];
  const chosen = d.patients.find((p) => p.id === pid);
  const submit = async () => {
    const n = Math.floor(Number(qty));
    if (!(n > 0)) return setErr(t('Enter a quantity above zero.'));
    const fresh = d.stock.find((x) => x.id === item.id);
    if (out && fresh.exp < today()) return setErr(t('This item is expired and cannot be dispensed.'));
    if (out && n > fresh.qty) return setErr(t('Only {n} left in stock.', { n: fresh.qty }));
    await save('stock', { ...fresh, qty: fresh.qty + (out ? -n : n), ...(!out && exp ? { exp } : {}) }, { pub: true });
    await save('stockMoves', { id: uid('sm'), itemId: item.id, type: kind, qty: n, date: today(), ts: Date.now(), patientId: out && pid ? pid : null, by: d.session?.name }, { pub: true });
    log(out ? 'stock dispensed' : 'stock received', 'stock', `${item.name} x${n}`); onClose();
  };
  return (
    <Modal title={`${out ? t('Dispense') : t('Receive stock')} · ${lang === 'ar' && item.nameAr ? item.nameAr : item.name}`} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={submit}>{out ? t('Dispense') : t('Receive')}</button></>}>
      <p className="muted">{t('In stock')}: <b>{item.qty}</b> {item.unit}</p>
      <Field label={t('Quantity')}><input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
      {out && (chosen ? <div className="summary"><b>{chosen.name}</b> <button className="btn sm" onClick={() => { setPid(''); setQ(''); }}>{t('Change')}</button></div> : <>
        <input className="search" placeholder={t('Patient (optional): search by name')} value={q} onChange={(e) => setQ(e.target.value)} />
        {matches.length > 0 && <ul className="pick-list">{matches.map((p) => <li key={p.id} onClick={() => setPid(p.id)}><b>{p.name}</b> <span className="muted">{p.fileNo}</span></li>)}</ul>}</>)}
      {!out && <Field label={t('New expiry date (optional)')}><input type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></Field>}
      {!out && <p className="tiny muted">{t('One expiry date per item: the app does not track separate batches.')}</p>}
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export default function Pharmacy() {
  const d = useData(); const { t, lang, date, money } = useT(); const [q, setQ] = useState(''); const [edit, setEdit] = useState(null); const [move, setMove] = useState(null);
  const items = [...(d.stock || [])].filter((i) => !i.deleted).sort((a, b) => a.name.localeCompare(b.name));
  const shown = items.filter((i) => !q || (i.name + ' ' + (i.nameAr || '')).toLowerCase().includes(q.toLowerCase()));
  const st = items.map((i) => ({ i, s: stateOf(i) }));
  const low = st.filter((x) => x.s === 'lowstock').length; const soon = st.filter((x) => x.s === 'expiring').length; const exp = st.filter((x) => x.s === 'expired').length;
  const value = items.filter((i) => i.exp >= today()).reduce((s, i) => s + i.qty * i.price, 0);
  const dash = (n) => (lang === 'ar' ? n.toLocaleString('ar-EG') : n);
  const nm = (i) => (lang === 'ar' && i.nameAr ? i.nameAr : i.name);
  const moves = [...(d.stockMoves || [])].sort((a, b) => b.ts - a.ts).slice(0, 12);
  const order = () => downloadCSV('reorder-list.csv', [['Item', 'Unit', 'In stock', 'Reorder level', 'Suggested order'], ...st.filter((x) => x.s === 'lowstock' || x.s === 'expired').map(({ i }) => [i.name, i.unit, i.qty, i.min, Math.max(i.min * 2 - i.qty, i.min)])]);
  return (
    <>
      <div className="topbar"><div><h1>{t('Pharmacy')}</h1><p className="muted">{t('Clinic stock: medicines and supplies, with dispensing and expiry.')}</p></div>
        <div className="row-gap"><button className="btn" onClick={order}><Icon name="upload" size={15} /> {t('Reorder list (CSV)')}</button><button className="btn primary" onClick={() => setEdit({})}><Icon name="plus" size={16} /> {t('Add item')}</button></div></div>
      <div className="stats">
        <div className="stat"><span className="k">{t('Items')}</span><b>{dash(items.length)}</b><small>{t('Stock value at selling price')}: {money(value)}</small></div>
        <div className="stat"><span className="k">{t('Low stock')}</span><b className={low ? 'neg' : ''}>{dash(low)}</b><small>{t('at or below the reorder level')}</small></div>
        <div className="stat"><span className="k">{t('Expires within 60 days')}</span><b>{dash(soon)}</b><small>{dash(exp)} {t('already expired')}</small></div>
      </div>
      <section className="card">
        <input className="search" placeholder={t('Search items')} value={q} onChange={(e) => setQ(e.target.value)} />
        {shown.length === 0 ? <Empty>{t('No items found.')}</Empty> : (
          <div className="scroll-x"><table className="tbl stack"><thead><tr><th>{t('Item')}</th><th>{t('In stock')}</th><th>{t('Expiry date')}</th><th>{t('Price')}</th><th>{t('Status')}</th><th /></tr></thead><tbody>
            {shown.map((i) => { const s = stateOf(i); return (
              <tr key={i.id}><td data-label={t('Item')}><b>{nm(i)}</b><small className="sub">{i.unit} · {t('reorder at')} {dash(i.min)}</small></td><td data-label={t('In stock')} className="mono"><b>{dash(i.qty)}</b></td><td data-label={t('Expiry date')} style={{ whiteSpace: 'nowrap' }}>{date(i.exp)}</td><td data-label={t('Price')}>{money(i.price)}</td>
                <td data-label={t('Status')}><Badge status={s} label={t(LABEL[s])} /></td>
                <td className="actions" data-label=""><button className="btn sm primary" disabled={s === 'expired' || i.qty === 0} onClick={() => setMove({ i, kind: 'out' })}>{t('Dispense')}</button><button className="btn sm" onClick={() => setMove({ i, kind: 'in' })}>{t('Receive')}</button><button className="btn sm" onClick={() => setEdit(i)}>{t('Edit')}</button></td></tr>); })}
          </tbody></table></div>)}
      </section>
      <section className="card"><div className="card-h"><h2>{t('Recent movements')}</h2></div>
        {moves.length === 0 ? <Empty>{t('Nothing yet.')}</Empty> : <ul className="hist">{moves.map((m) => { const it = d.stock.find((x) => x.id === m.itemId); const p = d.patients.find((x) => x.id === m.patientId); return <li key={m.id}><b>{m.type === 'out' ? '−' : '+'}{dash(m.qty)}</b> {it ? nm(it) : '-'}{p ? ` · ${p.name}` : ''} <small>{date(m.date)}</small></li>; })}</ul>}
      </section>
      <div className="infobox">{t('Honest note: this is a simple stock book for one clinic. It does not track batches, suppliers or purchase prices, and it does not add dispensed items to a patient invoice.')}</div>
      {edit && <ItemModal item={edit.id ? edit : null} onClose={() => setEdit(null)} />}
      {move && <MoveModal item={move.i} kind={move.kind} onClose={() => setMove(null)} />}
    </>
  );
}
