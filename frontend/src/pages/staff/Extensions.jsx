import { useState } from 'react';
import { get, post } from '../../api';
import { useAuth } from '../../auth';
import { fmtDate } from '../../format';
import { Card, Empty, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

export default function Extensions() {
  const { can } = useAuth();
  const s = useLoad(() => get('/staff/extensions'));
  const [dlg, setDlg] = useState(null);
  const a = useAction();
  const close = () => { setDlg(null); a.setError(null); };
  return (
    <Card title="Extension requests">
      <ErrorBox error={!dlg && a.error} />
      <Loader state={s}>{(rows) => rows.length === 0 ? <Empty>No pending extension requests.</Empty> : (
        <table>
          <thead><tr><th>Item</th><th>Student</th><th>Current due</th><th>Requested</th><th>Reason</th><th /></tr></thead>
          <tbody>{rows.map((x) => (
            <tr key={x.id}>
              <td><b>{x.equipment.name}</b></td><td>{x.student.fullName}</td><td>{fmtDate(x.currentDueAt)}</td><td>{fmtDate(x.requestedDueAt)}</td><td className="small">{x.studentReason}</td>
              <td className="actions">
                <button className="primary" disabled={a.busy} onClick={() => a.run(() => post(`/staff/extensions/${x.id}/approve`, {}), s.reload)}>Approve</button>
                {can('GRANT_EXCEPTIONS') && <button onClick={() => setDlg({ kind: 'exception', x, reason: '' })}>Approve with exception…</button>}
                <button className="danger" onClick={() => setDlg({ kind: 'reject', x, reason: '' })}>Reject</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}</Loader>
      {dlg && (
        <Modal title={dlg.kind === 'reject' ? 'Reject extension' : 'Approve with authorised exception'} onClose={close}>
          {dlg.kind === 'exception' && <p className="small warn">Use when the student has unpaid fines but a justified exception applies. It is audited.</p>}
          <Field label="Reason (required)"><textarea rows={3} value={dlg.reason} onChange={(e) => setDlg({ ...dlg, reason: e.target.value })} /></Field>
          <ErrorBox error={a.error} />
          <button className={dlg.kind === 'reject' ? 'danger' : 'primary'} disabled={a.busy || !dlg.reason.trim()} onClick={() => a.run(() => post(`/staff/extensions/${dlg.x.id}/${dlg.kind === 'reject' ? 'reject' : 'approve'}`, dlg.kind === 'reject' ? { reason: dlg.reason } : { grantException: true, reason: dlg.reason }), () => { close(); s.reload(); })}>Confirm</button>
        </Modal>
      )}
    </Card>
  );
}
