import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate, label } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

export default function AdminDisputes() {
  const s = useLoad(() => get('/admin/disputes'));
  const [dlg, setDlg] = useState(null);
  const a = useAction();
  return (
    <Card title="Disputes">
      <ErrorBox error={!dlg && a.error} />
      <Loader state={s}>{(rows) => rows.length === 0 ? <Empty>No disputes.</Empty> : (
        <table>
          <thead><tr><th>#</th><th>Student</th><th>Subject</th><th>Description</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((d) => (
            <tr key={d.id}>
              <td>{d.id}</td><td>{d.student.fullName}<br /><small className="muted">{fmtDate(d.createdAt)}</small></td>
              <td>{label(d.type)} #{d.subjectId}</td><td className="small">{d.description}{d.resolution && <div><b>Outcome:</b> {d.resolution}</div>}</td>
              <td><Badge value={d.status} /></td>
              <td className="actions">
                {d.status === 'OPEN' && <button onClick={() => a.run(() => post(`/admin/disputes/${d.id}/review`), s.reload)}>Start review</button>}
                {['OPEN', 'UNDER_REVIEW'].includes(d.status) && <button className="primary" onClick={() => setDlg({ d, upheld: true, resolution: '', correctedAmount: '', waiveRelatedCharges: true })}>Resolve…</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}</Loader>
      {dlg && (
        <Modal title={`Resolve dispute #${dlg.d.id}`} onClose={() => { setDlg(null); a.setError(null); }}>
          <p className="small">{dlg.d.description}</p>
          <label className="check"><input type="radio" checked={dlg.upheld} onChange={() => setDlg({ ...dlg, upheld: true })} /> Uphold (correct the record)</label>
          <label className="check"><input type="radio" checked={!dlg.upheld} onChange={() => setDlg({ ...dlg, upheld: false })} /> Dismiss</label>
          {dlg.upheld && dlg.d.type === 'FINE' && <Field label="Corrected amount (blank = waive the balance)"><input type="number" step="0.01" value={dlg.correctedAmount} onChange={(e) => setDlg({ ...dlg, correctedAmount: e.target.value })} /></Field>}
          {dlg.upheld && dlg.d.type === 'CONDITION_REPORT' && <label className="check"><input type="checkbox" checked={dlg.waiveRelatedCharges} onChange={(e) => setDlg({ ...dlg, waiveRelatedCharges: e.target.checked })} /> Also waive damage / accessory charges for this loan</label>}
          {dlg.upheld && dlg.d.type === 'SCORE' && <p className="small muted">A disputed manual adjustment is voided; other score entries are recalculated from corrected records.</p>}
          <Field label="Outcome explanation (shown to the student)"><textarea rows={3} value={dlg.resolution} onChange={(e) => setDlg({ ...dlg, resolution: e.target.value })} /></Field>
          <ErrorBox error={a.error} />
          <button className="primary" disabled={a.busy || !dlg.resolution.trim()} onClick={() => a.run(() => post(`/admin/disputes/${dlg.d.id}/resolve`, { ...dlg, d: undefined, correctedAmount: dlg.correctedAmount === '' ? null : dlg.correctedAmount }), () => { setDlg(null); s.reload(); })}>Confirm</button>
        </Modal>
      )}
    </Card>
  );
}
