import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate, fromInput, label } from '../../format';
import { Card, Empty, ErrorBox, Field, Loader, useAction, useLoad } from '../../components/ui';
import { CONDITIONS } from './Collections';

export default function Maintenance() {
  const s = useLoad(() => Promise.all([get('/staff/maintenance'), get('/equipment')]));
  const [f, setF] = useState({ equipmentId: '', reason: '', startAt: '', endAt: '' });
  const a = useAction();
  return (
    <Loader state={s}>{([open, equipment]) => (
      <div className="grid two">
        <Card title="Open maintenance">
          <ErrorBox error={a.error} />
          {open.length === 0 ? <Empty>Nothing under maintenance.</Empty> : open.map((m) => (
            <div key={m.id} className="item">
              <div><b>{m.equipment.name}</b> <small className="muted">{m.equipment.assetTag}</small></div>
              <small>{m.reason}</small>
              <small className="muted">From {fmtDate(m.startAt)}{m.endAt && ` until ${fmtDate(m.endAt)}`}</small>
              <div className="row gap">
                {CONDITIONS.slice(0, 4).map((c) => <button key={c} disabled={a.busy} onClick={() => a.run(() => post(`/staff/maintenance/${m.id}/complete`, { notes: 'Cleared for use', condition: c }), s.reload)}>Clear as {label(c)}</button>)}
              </div>
            </div>
          ))}
        </Card>
        <Card title="Mark equipment unavailable">
          <form onSubmit={(e) => { e.preventDefault(); a.run(() => post(`/staff/equipment/${f.equipmentId}/maintenance`, { reason: f.reason, startAt: fromInput(f.startAt), endAt: fromInput(f.endAt) }), () => { setF({ equipmentId: '', reason: '', startAt: '', endAt: '' }); s.reload(); }); }}>
            <Field label="Item"><select required value={f.equipmentId} onChange={(e) => setF({ ...f, equipmentId: e.target.value })}><option value="">Choose…</option>
              {equipment.filter((e) => e.status === 'ACTIVE').map((e) => <option key={e.id} value={e.id}>{e.assetTag} · {e.name}</option>)}</select></Field>
            <Field label="Reason"><input required value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
            <div className="row gap">
              <Field label="From (blank = now)"><input type="datetime-local" value={f.startAt} onChange={(e) => setF({ ...f, startAt: e.target.value })} /></Field>
              <Field label="Until (blank = open-ended)"><input type="datetime-local" value={f.endAt} onChange={(e) => setF({ ...f, endAt: e.target.value })} /></Field>
            </div>
            <button className="primary" disabled={a.busy}>Block for maintenance</button>
            <p className="small muted">Approved bookings in that period are flagged for review, not cancelled.</p>
          </form>
        </Card>
      </div>
    )}</Loader>
  );
}
