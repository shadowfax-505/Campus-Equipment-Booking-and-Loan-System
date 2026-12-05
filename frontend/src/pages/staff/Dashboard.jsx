import { Link } from 'react-router-dom';
import { get } from '../../api';
import { fmtDate, money } from '../../format';
import { Badge, Card, Empty, Loader, Stat, useLoad } from '../../components/ui';

export default function StaffDashboard() {
  const s = useLoad(() => get('/staff/dashboard'));
  return (
    <Loader state={s}>{(d) => (
      <div className="stack">
        <div className="stats">
          <Stat label="Requests awaiting review" value={d.requestsAwaiting} />
          <Stat label="Groups ready to decide" value={d.decidableGroups} tone={d.decidableGroups ? 'amber' : ''} />
          <Stat label="Awaiting collection" value={d.awaitingCollection.length} />
          <Stat label="Overdue loans" value={d.overdue.length} tone={d.overdue.length ? 'red' : ''} />
          <Stat label="Extension requests" value={d.extensions.length} />
          <Stat label="Payments to verify" value={d.paymentsToVerify} />
        </div>
        <div className="grid two">
          <Card title="Competing requests" actions={<Link to="/staff/requests">Open queue</Link>}>
            {d.competing.length === 0 ? <Empty>No items with competing requests.</Empty> : d.competing.map((g, i) => (
              <div key={i} className="item">
                <div><b>{g.equipment.name}</b> · {g.requests.length} requests {g.decidable ? <Badge value="APPROVED">Ready</Badge> : <Badge value="PENDING">Window open</Badge>}</div>
                <small>Top: {g.requests[0].reservation.student.fullName} (score {g.requests[0].score.toFixed(1)})</small>
              </div>
            ))}
          </Card>
          <Card title="Overdue" actions={<Link to="/staff/loans">Loans</Link>}>
            {d.overdue.length === 0 ? <Empty>Nothing overdue.</Empty> : d.overdue.map((l) => (
              <div key={l.id} className="item"><div><b>{l.equipment.name}</b> · {l.student.fullName}</div><small className="warn">Due {fmtDate(l.dueAt)} · accrued {money(l.estimatedLateFee)}</small></div>
            ))}
          </Card>
          <Card title="Awaiting collection" actions={<Link to="/staff/collections">Issue</Link>}>
            {d.awaitingCollection.length === 0 ? <Empty>None.</Empty> : d.awaitingCollection.map((r) => (
              <div key={r.id} className="item"><div><b>{r.equipment.name}</b> · {r.student.fullName} {r.flaggedForReview && <Badge value="OUTSTANDING">Flagged</Badge>}</div><small>{fmtDate(r.startAt)} · collect by {fmtDate(r.collectionDeadline)}</small></div>
            ))}
          </Card>
          <Card title="Returns due within 48 hours">
            {d.dueSoon.length === 0 ? <Empty>None.</Empty> : d.dueSoon.map((l) => (
              <div key={l.id} className="item"><div><b>{l.equipment.name}</b> · {l.student.fullName}</div><small>Due {fmtDate(l.dueAt)}</small></div>
            ))}
          </Card>
          <Card title="Under maintenance" actions={<Link to="/staff/maintenance">Manage</Link>}>
            {d.maintenance.length === 0 ? <Empty>None.</Empty> : d.maintenance.map((m) => (
              <div key={m.id} className="item"><div><b>{m.equipment.name}</b></div><small>{m.reason}</small></div>
            ))}
          </Card>
          <Card title="Bookings flagged for review">
            {d.flagged.length === 0 ? <Empty>None.</Empty> : d.flagged.map((r) => (
              <div key={r.id} className="item"><div><b>{r.equipment.name}</b> · {r.student.fullName}</div><small className="warn">{r.flagReason}</small></div>
            ))}
          </Card>
        </div>
      </div>
    )}</Loader>
  );
}
