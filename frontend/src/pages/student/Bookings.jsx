import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate } from '../../format';
import { Badge, Card, Empty, ErrorBox, Loader, Modal, useAction, useLoad } from '../../components/ui';

const FILTERS = ['ALL', 'PENDING', 'WAITLISTED', 'APPROVED', 'FULFILLED', 'REJECTED', 'CANCELLED', 'EXPIRED'];

export default function Bookings() {
  const s = useLoad(() => get('/reservations'));
  const [filter, setFilter] = useState('ALL');
  const [outcome, setOutcome] = useState(null);
  const a = useAction();
  const cancel = (r) => {
    const late = r.status === 'APPROVED';
    if (late && !window.confirm('Cancel this approved booking? Cancelling close to the start time lowers your reliability score.')) return;
    a.run(() => post(`/reservations/${r.id}/cancel`, { reason: 'Cancelled by student' }), s.reload);
  };
  const showOutcome = (r) => a.run(() => get(`/reservations/${r.id}/allocation`), setOutcome);
  return (
    <Card title="My bookings" actions={<div className="chips">{FILTERS.map((x) => <button key={x} className={filter === x ? 'on' : ''} onClick={() => setFilter(x)}>{x === 'ALL' ? 'All' : x.toLowerCase()}</button>)}</div>}>
      <ErrorBox error={a.error} />
      <Loader state={s}>{(rows) => {
        const list = rows.filter((r) => filter === 'ALL' || r.status === filter);
        return list.length === 0 ? <Empty>No bookings here.</Empty> : (
          <table>
            <thead><tr><th>Item</th><th>Period</th><th>Status</th><th>Details</th><th /></tr></thead>
            <tbody>{list.map((r) => (
              <tr key={r.id}>
                <td><b>{r.equipment.name}</b><br /><small className="muted">{r.equipment.assetTag} · {r.equipment.location}</small></td>
                <td>{fmtDate(r.startAt)}<br />→ {fmtDate(r.endAt)}</td>
                <td><Badge value={r.status} />{r.flaggedForReview && <Badge value="OUTSTANDING">Flagged</Badge>}</td>
                <td className="small">
                  {r.status === 'PENDING' && <>Decision window closes {fmtDate(r.decisionWindowEndsAt)}</>}
                  {r.status === 'APPROVED' && <>Collect by {fmtDate(r.collectionDeadline)}</>}
                  {r.flagReason && <div className="warn">{r.flagReason}</div>}
                  {r.decisionReason && <div>{r.decisionReason}</div>}
                </td>
                <td className="actions">
                  {r.allocationDecisionId && <button onClick={() => showOutcome(r)}>Outcome</button>}
                  {['PENDING', 'WAITLISTED', 'APPROVED'].includes(r.status) && <button className="danger" disabled={a.busy} onClick={() => cancel(r)}>Cancel</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        );
      }}</Loader>
      {outcome && (
        <Modal title="Allocation outcome" onClose={() => setOutcome(null)}>
          <dl className="kv">
            <dt>Result</dt><dd>{outcome.selected ? 'Selected' : 'Not selected'}</dd>
            <dt>Competing requests</dt><dd>{outcome.candidates}</dd>
            <dt>Your rank</dt><dd>{outcome.myRank ?? 'Not eligible'}</dd>
            <dt>Your score then</dt><dd>{outcome.myScoreSnapshot.toFixed(1)}</dd>
            {outcome.exclusionReason && <><dt>Why excluded</dt><dd>{outcome.exclusionReason}</dd></>}
          </dl>
          <p>{outcome.explanation}</p>
          <small className="muted">Other students' scores and details are never shown.</small>
        </Modal>
      )}
    </Card>
  );
}
