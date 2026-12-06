import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate, label } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, useAction, useLoad } from '../../components/ui';

export default function Disputes() {
  const s = useLoad(() => Promise.all([get('/disputes'), get('/fines'), get('/loans'), get('/credit')]));
  const [f, setF] = useState({ type: 'FINE', subjectId: '', description: '' });
  const a = useAction();
  return (
    <Loader state={s}>{([disputes, fines, loans, credit]) => {
      const options = {
        FINE: fines.fines.map((x) => [x.id, `Fine #${x.id}: ${label(x.type)} ${x.amount} (${label(x.status)})`]),
        CONDITION_REPORT: loans.flatMap((l) => l.conditionReports.filter((c) => c.type === 'RETURN').map((c) => [c.id, `Return report #${c.id}: ${l.equipment.name}, ${label(c.condition)}`])),
        SCORE: credit.history.filter((h) => h.eventType !== 'INITIAL').map((h) => [h.id, `#${h.id}: ${h.previousScore.toFixed(1)} → ${h.newScore.toFixed(1)}, ${h.reason}`]),
      };
      return (
        <div className="grid two">
          <Card title="Open a dispute">
            <form onSubmit={(e) => { e.preventDefault(); a.run(() => post('/disputes', f), () => { setF({ ...f, subjectId: '', description: '' }); s.reload(); }); }}>
              <Field label="What is wrong?">
                <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, subjectId: '' })}>
                  <option value="FINE">A fine</option><option value="CONDITION_REPORT">A condition report</option><option value="SCORE">A score change</option>
                </select>
              </Field>
              <Field label="Record">
                <select required value={f.subjectId} onChange={(e) => setF({ ...f, subjectId: e.target.value })}>
                  <option value="">Choose…</option>{options[f.type].map(([id, l]) => <option key={id} value={id}>{l}</option>)}
                </select>
              </Field>
              <Field label="Explain"><textarea required rows={4} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
              <ErrorBox error={a.error} />
              <button className="primary" disabled={a.busy}>Submit dispute</button>
              <p className="small muted">A disputed fine stays payable while it is reviewed, according to the published policy.</p>
            </form>
          </Card>
          <Card title="My disputes">
            {disputes.length === 0 ? <Empty>No disputes.</Empty> : disputes.map((d) => (
              <div key={d.id} className="item">
                <div><b>#{d.id} {label(d.type)} #{d.subjectId}</b> <Badge value={d.status} /></div>
                <small>{d.description}</small>
                {d.resolution && <small><b>Outcome:</b> {d.resolution}</small>}
                <small className="muted">{fmtDate(d.createdAt)}</small>
              </div>
            ))}
          </Card>
        </div>
      );
    }}</Loader>
  );
}
