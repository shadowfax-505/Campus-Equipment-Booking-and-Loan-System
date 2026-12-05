import { useState } from 'react';
import { get, post, put } from '../../api';
import { money } from '../../format';
import { Card, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

const NUM_FIELDS = [
  ['maxLoanHours', 'Max loan length (hours, incl. extensions)'], ['minLoanMinutes', 'Min booking (minutes)'], ['maxAdvanceDays', 'Book ahead up to (days)'],
  ['maxActiveBookings', 'Max active bookings per student'], ['dailyOverdueRate', 'Daily overdue rate'], ['gracePeriodMinutes', 'Grace period (minutes)'],
  ['fineCap', 'Late-fee cap (blank = none)'], ['decisionWindowMinutes', 'Decision window (minutes)'], ['collectionWindowHours', 'Collection deadline (hours after start)'],
  ['earlyCollectionMinutes', 'Early collection allowed (minutes)'], ['cancellationCutoffHours', 'Late cancellation cutoff (hours)'], ['maxExtensions', 'Max extensions'],
];
const FLAGS = [['defaultPolicy', 'Default policy (its booking limit applies system-wide)'], ['waitlistUnsuccessful', 'Waitlist unsuccessful competitors (otherwise reject)'],
  ['disputedFinesBlock', 'Disputed fines still block borrowing'], ['overdueLoanBlocks', 'An overdue item blocks new requests']];
const WEIGHTS = [['weightPunctuality', 'T punctuality'], ['weightCare', 'C care'], ['weightPayment', 'P payment'], ['weightReliability', 'R reliability'], ['weightHistory', 'H history']];
const CFG = [['neutralValue', 'Neutral / starting value'], ['recentHistoryDays', 'Recent-history period (days)'], ['latePenaltyPerDay', 'Punctuality penalty per day late'],
  ['promptPaymentDays', 'Prompt payment within (days)'], ['historyTarget', 'Clean loans for full history score'], ['significantChange', 'Notify on change of at least']];

export default function Policies() {
  const s = useLoad(() => Promise.all([get('/admin/policies'), get('/admin/credit-config')]));
  const [edit, setEdit] = useState(null);
  const [cfg, setCfg] = useState(null);
  const a = useAction();
  return (
    <Loader state={s}>{([policies, config]) => {
      const c = cfg || config;
      const sum = WEIGHTS.reduce((t, [k]) => t + Number(c[k] || 0), 0);
      return (
        <div className="stack">
          <Card title="Borrowing policies" actions={<button className="primary" onClick={() => setEdit({ ...policies.find((p) => p.defaultPolicy), id: null, name: '', defaultPolicy: false })}>New policy</button>}>
            <table>
              <thead><tr><th>Name</th><th>Max hours</th><th>Limit</th><th>Rate</th><th>Grace</th><th>Cap</th><th>Window</th><th /></tr></thead>
              <tbody>{policies.map((p) => (
                <tr key={p.id}><td>{p.name}{p.defaultPolicy && <small className="muted"> (default)</small>}</td><td>{p.maxLoanHours}</td><td>{p.maxActiveBookings}</td>
                  <td>{money(p.dailyOverdueRate)}</td><td>{p.gracePeriodMinutes} min</td><td>{p.fineCap ? money(p.fineCap) : '—'}</td><td>{p.decisionWindowMinutes} min</td>
                  <td><button onClick={() => setEdit(p)}>Edit</button></td></tr>
              ))}</tbody>
            </table>
            <p className="small muted">Each loan records the rate, grace period and cap in force when it was issued, so editing a policy never changes historical charges.</p>
          </Card>
          <Card title="Credit-score parameters">
            <p className="small">S = {WEIGHTS.map(([k, l]) => `${Number(c[k]).toFixed(2)}·${l.split(' ')[0]}`).join(' + ')} <span className={Math.abs(sum - 1) > 0.001 ? 'warn' : 'muted'}>(sum {sum.toFixed(2)})</span></p>
            <div className="formgrid">
              {WEIGHTS.map(([k, l]) => <Field key={k} label={`Weight ${l}`}><input type="number" step="0.05" value={c[k]} onChange={(e) => setCfg({ ...c, [k]: e.target.value })} /></Field>)}
              {CFG.map(([k, l]) => <Field key={k} label={l}><input type="number" step="any" value={c[k]} onChange={(e) => setCfg({ ...c, [k]: e.target.value })} /></Field>)}
            </div>
            <ErrorBox error={!edit && a.error} />
            <button className="primary" disabled={a.busy || !cfg} onClick={() => a.run(() => put('/admin/credit-config', Object.fromEntries(Object.entries(c).map(([k, v]) => [k, k === 'updatedAt' ? v : Number(v)]))), () => { setCfg(null); s.reload(); })}>Save and recalculate all scores</button>
          </Card>
          {edit && (
            <Modal title={edit.id ? `Edit ${edit.name}` : 'New policy'} onClose={() => { setEdit(null); a.setError(null); }}>
              <Field label="Name"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <div className="formgrid">{NUM_FIELDS.map(([k, l]) => <Field key={k} label={l}><input type="number" step="any" value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>)}</div>
              {FLAGS.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={!!edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.checked })} /> {l}</label>)}
              <ErrorBox error={a.error} />
              <button className="primary" disabled={a.busy} onClick={() => {
                const body = { ...edit, fineCap: edit.fineCap === '' || edit.fineCap == null ? null : edit.fineCap };
                a.run(() => (edit.id ? put(`/admin/policies/${edit.id}`, body) : post('/admin/policies', body)), () => { setEdit(null); s.reload(); });
              }}>Save</button>
            </Modal>
          )}
        </div>
      );
    }}</Loader>
  );
}
