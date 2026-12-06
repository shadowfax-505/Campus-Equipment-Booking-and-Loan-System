import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { get, post } from '../../api';
import { useAuth } from '../../auth';
import { fmtDate, fromInput, label, money, roundUpHour, toInput } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, useAction, useLoad } from '../../components/ui';

export default function EquipmentDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const s = useLoad(() => Promise.all([get(`/equipment/${id}`), get(`/equipment/${id}/availability`)]), [id]);
  const [f, setF] = useState({ start: toInput(roundUpHour(2)), end: toInput(roundUpHour(26)), purpose: '' });
  const a = useAction();
  return (
    <Loader state={s}>{([e, blocks]) => (
      <div className="grid two">
        <Card title={e.name} actions={<Badge value={e.status} />}>
          <p>{e.description}</p>
          <dl className="kv">
            <dt>Asset ID</dt><dd>{e.assetTag}</dd>
            <dt>Category</dt><dd>{e.category.name}</dd>
            <dt>Location</dt><dd>{e.location.name}{e.location.room && `, room ${e.location.room}`}</dd>
            <dt>Condition</dt><dd>{label(e.condition)}</dd>
            {e.serialNumber && <><dt>Serial</dt><dd>{e.serialNumber}</dd></>}
            <dt>Accessories</dt><dd>{e.accessories.length ? e.accessories.join(', ') : 'None'}</dd>
          </dl>
          <h3>Borrowing rules</h3>
          <ul className="plain rules">
            <li>Bookings of {e.policy.minLoanMinutes} minutes to {e.policy.maxLoanHours} hours, up to {e.policy.maxAdvanceDays} days ahead.</li>
            <li>Late fee {money(e.dailyOverdueRate)} per started day after a {e.policy.gracePeriodMinutes}-minute grace period{e.policy.fineCap ? `, capped at ${money(e.policy.fineCap)}` : ''}.</li>
            <li>Competing requests are compared for {e.policy.decisionWindowMinutes} minutes; the highest borrowing score wins, ties go to the earliest request.</li>
            <li>Collect within {e.policy.collectionWindowHours} hours of the start time or the booking expires.</li>
            <li>Cancel at least {e.policy.cancellationCutoffHours} hours before the start to avoid a reliability penalty. Up to {e.policy.maxExtensions} extension(s).</li>
            {e.borrowingNotes && <li>{e.borrowingNotes}</li>}
          </ul>
        </Card>
        <div className="stack">
          <Card title="Booked periods">
            {blocks.length === 0 ? <Empty>No bookings in the next {e.policy.maxAdvanceDays} days.</Empty> : (
              <ul className="plain">{blocks.map((b, i) => (
                <li key={i}><Badge value={b.type === 'MAINTENANCE' ? 'UNDER_MAINTENANCE' : b.type === 'ON_LOAN' ? 'ACTIVE' : 'APPROVED'}>{label(b.type)}</Badge> {fmtDate(b.start)} → {b.end ? fmtDate(b.end) : 'until further notice'} {b.note && <small className="muted">{b.note}</small>}</li>
              ))}</ul>
            )}
          </Card>
          {user.role === 'STUDENT' && e.status !== 'RETIRED' && e.status !== 'LOST' && (
            <Card title="Request this item">
              <form onSubmit={(ev) => { ev.preventDefault(); a.run(() => post('/reservations', { equipmentId: e.id, startAt: fromInput(f.start), endAt: fromInput(f.end), purpose: f.purpose }), () => nav('/bookings')); }}>
                <div className="row gap">
                  <Field label="From"><input type="datetime-local" required value={f.start} onChange={(x) => setF({ ...f, start: x.target.value })} /></Field>
                  <Field label="Until"><input type="datetime-local" required value={f.end} onChange={(x) => setF({ ...f, end: x.target.value })} /></Field>
                </div>
                <Field label="Purpose (optional)"><input value={f.purpose} onChange={(x) => setF({ ...f, purpose: x.target.value })} /></Field>
                <ErrorBox error={a.error} />
                <button className="primary" disabled={a.busy}>Submit request</button>
              </form>
            </Card>
          )}
        </div>
      </div>
    )}</Loader>
  );
}
