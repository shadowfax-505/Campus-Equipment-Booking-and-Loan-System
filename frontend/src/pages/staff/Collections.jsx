import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate, label } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

export const CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'WORN', 'DAMAGED', 'UNUSABLE'];

export default function Collections() {
  const s = useLoad(() => get('/staff/reservations?status=APPROVED'));
  const [dlg, setDlg] = useState(null);
  const a = useAction();
  const open = (r) => get(`/equipment/${r.equipment.id}`).then((e) => setDlg({ r, e, condition: e.condition, present: new Set(e.accessories), notes: '' }));
  const toggle = (x) => { const p = new Set(dlg.present); p.has(x) ? p.delete(x) : p.add(x); setDlg({ ...dlg, present: p }); };
  return (
    <Card title="Approved bookings awaiting collection">
      <ErrorBox error={!dlg && a.error} />
      <Loader state={s}>{(rows) => rows.length === 0 ? <Empty>No approved bookings.</Empty> : (
        <table>
          <thead><tr><th>Item</th><th>Student</th><th>Starts</th><th>Collect by</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><b>{r.equipment.name}</b><br /><small className="muted">{r.equipment.assetTag}</small></td>
              <td>{r.student.fullName}{r.flaggedForReview && <div className="warn small">{r.flagReason}</div>}</td>
              <td>{fmtDate(r.startAt)}</td><td>{fmtDate(r.collectionDeadline)}</td>
              <td className="actions">
                <button className="primary" onClick={() => open(r)}>Issue…</button>
                {r.flaggedForReview && <button onClick={() => a.run(() => post(`/staff/reservations/${r.id}/clear-flag`, { reason: 'Reviewed' }), s.reload)}>Clear flag</button>}
                <button className="danger" onClick={() => { const reason = window.prompt('Reason for cancelling this booking?'); if (reason) a.run(() => post(`/staff/reservations/${r.id}/cancel`, { reason }), s.reload); }}>Cancel</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}</Loader>
      {dlg && (
        <Modal title={`Issue ${dlg.e.name}`} onClose={() => { setDlg(null); a.setError(null); }}>
          <p>To <b>{dlg.r.student.fullName}</b>, due back {fmtDate(dlg.r.endAt)}. <Badge value="ACTIVE">{dlg.e.assetTag}</Badge></p>
          <Field label="Condition at issue"><select value={dlg.condition} onChange={(e) => setDlg({ ...dlg, condition: e.target.value })}>{CONDITIONS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></Field>
          {dlg.e.accessories.length > 0 && <fieldset><legend>Accessories handed over</legend>
            {dlg.e.accessories.map((x) => <label key={x} className="check"><input type="checkbox" checked={dlg.present.has(x)} onChange={() => toggle(x)} /> {x}</label>)}</fieldset>}
          <Field label="Notes"><input value={dlg.notes} onChange={(e) => setDlg({ ...dlg, notes: e.target.value })} /></Field>
          <ErrorBox error={a.error} />
          <button className="primary" disabled={a.busy} onClick={() => a.run(() => post(`/staff/reservations/${dlg.r.id}/issue`, { condition: dlg.condition, accessoriesPresent: [...dlg.present], notes: dlg.notes }), () => { setDlg(null); s.reload(); })}>Record issue</button>
        </Modal>
      )}
    </Card>
  );
}
