import { Link } from 'react-router-dom';
import { get } from '../../api';
import { fmtDate, money } from '../../format';
import { Badge, Card, Empty, Loader, ScoreRing, Stat, useLoad } from '../../components/ui';

export default function StudentDashboard() {
  const s = useLoad(() => get('/dashboard/student'));
  return (
    <Loader state={s}>{(d) => (
      <div className="stack">
        {!d.eligibility.eligible && (
          <div className="banner red">
            <b>You cannot request equipment right now.</b> {d.eligibility.reasons.join(' ')} {d.fines.blocked && <Link to="/fines">Pay fines →</Link>}
          </div>
        )}
        <div className="stats">
          <Stat label="Items on loan" value={d.currentLoans.length} />
          <Stat label="Open requests & bookings" value={d.pendingAndUpcoming.length} />
          <Stat label="Outstanding fines" value={money(d.fines.outstanding)} tone={d.fines.outstanding > 0 ? 'red' : ''} />
          <Stat label={`Active limit (${d.eligibility.activeCount}/${d.eligibility.limit})`} value={d.eligibility.eligible ? 'Eligible' : 'Blocked'} tone={d.eligibility.eligible ? 'green' : 'red'} />
        </div>
        <div className="grid two">
          <Card title="Current loans">
            {d.currentLoans.length === 0 ? <Empty>Nothing on loan.</Empty> : d.currentLoans.map((l) => (
              <div key={l.id} className="item">
                <div><b>{l.equipment.name}</b> <small className="muted">{l.equipment.assetTag}</small></div>
                <div>Due {fmtDate(l.dueAt)} {l.overdue && <Badge value="OVERDUE">Overdue · est. {money(l.estimatedLateFee)}</Badge>}</div>
              </div>
            ))}
          </Card>
          <Card title="Borrowing score" actions={<Link to="/credit">Details</Link>}>
            <div className="row gap">
              <ScoreRing score={d.score} />
              <ul className="plain">
                {d.recentScoreChanges.map((h) => (
                  <li key={h.id}><b className={h.newScore >= h.previousScore ? 'up' : 'down'}>{h.newScore >= h.previousScore ? '▲' : '▼'} {Math.abs(h.newScore - h.previousScore).toFixed(1)}</b> {h.reason}</li>
                ))}
              </ul>
            </div>
          </Card>
          <Card title="Pending and upcoming bookings" actions={<Link to="/bookings">All bookings</Link>}>
            {d.pendingAndUpcoming.length === 0 ? <Empty>No open requests. <Link to="/browse">Browse equipment</Link></Empty> : d.pendingAndUpcoming.map((r) => (
              <div key={r.id} className="item">
                <div><b>{r.equipment.name}</b> <Badge value={r.status} /></div>
                <small>{fmtDate(r.startAt)} → {fmtDate(r.endAt)}{r.collectionDeadline && <> · collect by {fmtDate(r.collectionDeadline)}</>}</small>
              </div>
            ))}
          </Card>
          <Card title="Latest notifications" actions={<Link to="/notifications">All</Link>}>
            {d.notifications.items.length === 0 ? <Empty>No notifications.</Empty> : d.notifications.items.map((n) => (
              <div key={n.id} className="item"><b>{n.title}</b><small className="muted">{n.message}</small></div>
            ))}
          </Card>
        </div>
      </div>
    )}</Loader>
  );
}
