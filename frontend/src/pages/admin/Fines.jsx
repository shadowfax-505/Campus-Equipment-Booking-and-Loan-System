import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate, label, money } from '../../format';
import { Badge, Card, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

export default function AllFines() {
  const [outstanding, setOutstanding] = useState(true);
  const s = useLoad(() => get(`/admin/fines?outstandingOnly=${outstanding}`), [outstanding]);
  const [dlg, setDlg] = useState(null);
  const a = useAction();
  return (
    <Card title="Fines" actions={<label className="check"><input type="checkbox" checked={outstanding} onChange={(e) => setOutstanding(e.target.checked)} /> Outstanding only</label>}>
      <Loader state={s}>{(rows) => (
        <table>
          <thead><tr><th>#</th><th>Student</th><th>Type</th><th>Details</th><th>Amount</th><th>Balance</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((f) => (
            <tr key={f.id}>
              <td>{f.id}</td><td>{f.student.fullName}</td><td>{label(f.type)}</td>
              <td className="small">{f.description}<div className="muted">{fmtDate(f.assessedAt)}</div>{f.adjustmentReason && <div className="muted">Adjusted: {f.adjustmentReason}</div>}</td>
              <td>{money(f.amount)}</td><td><b>{money(f.balance)}</b></td>
              <td><Badge value={f.status} />{f.disputed && <Badge value="UNDER_REVIEW">Disputed</Badge>}</td>
              <td className="actions">{['OUTSTANDING', 'PARTIALLY_PAID'].includes(f.status) && <>
                <button onClick={() => setDlg({ kind: 'waive', f, reason: '' })}>Waive</button></>}
                {!['WAIVED', 'CANCELLED'].includes(f.status) && <button onClick={() => setDlg({ kind: 'correct', f, reason: '', amount: f.amount })}>Correct</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}</Loader>
      {dlg && (
        <Modal title={dlg.kind === 'waive' ? `Waive fine #${dlg.f.id}` : `Correct fine #${dlg.f.id}`} onClose={() => { setDlg(null); a.setError(null); }}>
          {dlg.kind === 'correct' && <Field label={`New amount (already paid ${money(dlg.f.paidAmount)})`}><input type="number" step="0.01" value={dlg.amount} onChange={(e) => setDlg({ ...dlg, amount: e.target.value })} /></Field>}
          <Field label="Reason (required, audited)"><textarea rows={3} value={dlg.reason} onChange={(e) => setDlg({ ...dlg, reason: e.target.value })} /></Field>
          <ErrorBox error={a.error} />
          <button className="primary" disabled={a.busy || !dlg.reason.trim()} onClick={() => a.run(() => post(`/admin/fines/${dlg.f.id}/${dlg.kind}`, dlg.kind === 'waive' ? { reason: dlg.reason } : { amount: dlg.amount, reason: dlg.reason }), () => { setDlg(null); s.reload(); })}>Confirm</button>
        </Modal>
      )}
    </Card>
  );
}
