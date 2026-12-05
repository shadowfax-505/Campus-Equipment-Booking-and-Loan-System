import { useState } from 'react';
import { get, post } from '../../api';
import { useAuth } from '../../auth';
import { fmtDate } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

export default function Requests() {
  const { can } = useAuth();
  const s = useLoad(() => get('/staff/requests'));
  const [dlg, setDlg] = useState(null);
  const a = useAction();
  const close = () => { setDlg(null); a.setError(null); };
  const approve = (entry, override) => a.run(() => post(`/staff/reservations/${entry.reservation.id}/approve`, { override, reason: dlg?.reason }), () => { close(); s.reload(); });
  const reject = () => a.run(() => post(`/staff/reservations/${dlg.entry.reservation.id}/reject`, { reason: dlg.reason }), () => { close(); s.reload(); });
  return (
    <div className="stack">
      <p className="muted">Requests for the same item with overlapping periods are grouped and ranked: eligible students first, highest borrowing score first, earliest request on ties.
        A group can be decided once its decision window closes. Approving anything other than the top request needs the override permission and a reason.</p>
      <ErrorBox error={!dlg && a.error} />
      <Loader state={s}>{(groups) => groups.length === 0 ? <Empty>No pending requests.</Empty> : groups.map((g, gi) => (
        <Card key={gi} title={`${g.equipment.name} (${g.equipment.assetTag})`}
          actions={g.decidable ? <Badge value="APPROVED">Ready to decide</Badge> : <Badge value="PENDING">Window closes {fmtDate(g.windowClosesAt)}</Badge>}>
          <table>
            <thead><tr><th>Rank</th><th>Student</th><th>Score</th><th>Period</th><th>Submitted</th><th>Eligibility</th><th /></tr></thead>
            <tbody>{g.requests.map((e) => (
              <tr key={e.reservation.id} className={e.recommended ? 'highlight' : ''}>
                <td>{e.rank ?? '—'}{e.recommended && <Badge value="APPROVED">Recommended</Badge>}</td>
                <td>{e.reservation.student.fullName}<br /><small className="muted">{e.reservation.student.institutionId}</small></td>
                <td><b>{e.score.toFixed(1)}</b></td>
                <td className="small">{fmtDate(e.reservation.startAt)}<br />→ {fmtDate(e.reservation.endAt)}</td>
                <td className="small">{fmtDate(e.reservation.createdAt)}{e.reservation.status === 'WAITLISTED' && <><br /><Badge value="WAITLISTED" /></>}</td>
                <td className="small">{e.eligible ? <Badge value="APPROVED">Eligible</Badge> : <span className="warn">{e.reasons.join('; ')}</span>}</td>
                <td className="actions">
                  {e.recommended && <button className="primary" disabled={a.busy} onClick={() => approve(e, false)}>Approve</button>}
                  {!e.recommended && e.eligible && can('OVERRIDE_ALLOCATION') && <button onClick={() => setDlg({ kind: 'override', entry: e, reason: '' })}>Override…</button>}
                  <button className="danger" onClick={() => setDlg({ kind: 'reject', entry: e, reason: '' })}>Reject</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      ))}</Loader>
      {dlg && (
        <Modal title={dlg.kind === 'reject' ? 'Reject request' : 'Approve with override'} onClose={close}>
          <p>{dlg.entry.reservation.student.fullName}, {dlg.entry.reservation.equipment.name}</p>
          {dlg.kind === 'override' && <p className="warn small">This bypasses the credit ranking or the decision window. The reason is recorded in the audit log and shown in reports.</p>}
          <Field label="Reason (required)"><textarea rows={3} value={dlg.reason} onChange={(e) => setDlg({ ...dlg, reason: e.target.value })} /></Field>
          <ErrorBox error={a.error} />
          <button className={dlg.kind === 'reject' ? 'danger' : 'primary'} disabled={a.busy || !dlg.reason.trim()} onClick={() => (dlg.kind === 'reject' ? reject() : approve(dlg.entry, true))}>Confirm</button>
        </Modal>
      )}
    </div>
  );
}
