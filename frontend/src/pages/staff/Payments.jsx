import { get, post } from '../../api';
import { useAuth } from '../../auth';
import { fmtDate, money } from '../../format';
import { Card, Empty, ErrorBox, Loader, useAction, useLoad } from '../../components/ui';

export default function PaymentChecks() {
  const { can } = useAuth();
  const s = useLoad(() => get('/staff/payments/pending'));
  const a = useAction();
  const decide = (p, approve) => {
    const note = approve ? null : window.prompt('Why is this payment being rejected?');
    if (!approve && !note) return;
    a.run(() => post(`/staff/payments/${p.id}/verify`, { approve, note }), s.reload);
  };
  return (
    <Card title="Externally collected payments awaiting verification">
      {!can('VERIFY_PAYMENTS') && <p className="warn">You can view these but need the "verify payments" permission to decide them.</p>}
      <ErrorBox error={a.error} />
      <Loader state={s}>{(rows) => rows.length === 0 ? <Empty>Nothing to verify.</Empty> : (
        <table>
          <thead><tr><th>Submitted</th><th>Student</th><th>Amount</th><th>Receipt</th><th>Notes</th><th /></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id}>
              <td>{fmtDate(p.submittedAt)}</td><td>{p.student.fullName}</td><td><b>{money(p.amount)}</b></td>
              <td className="small">{p.reference}{p.evidenceUrl && <><br /><a href={p.evidenceUrl} target="_blank" rel="noreferrer">evidence</a></>}</td>
              <td className="small">{p.notes}</td>
              <td className="actions">{can('VERIFY_PAYMENTS') && <>
                <button className="primary" disabled={a.busy} onClick={() => decide(p, true)}>Verified</button>
                <button className="danger" disabled={a.busy} onClick={() => decide(p, false)}>Reject</button></>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}</Loader>
    </Card>
  );
}
