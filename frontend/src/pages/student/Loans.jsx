import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate, fromInput, label, money, toInput } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

export default function Loans() {
  const s = useLoad(() => Promise.all([get('/loans'), get('/extensions')]));
  const [ext, setExt] = useState(null);
  const [report, setReport] = useState(null);
  const a = useAction();
  return (
    <Loader state={s}>{([loans, exts]) => (
      <div className="stack">
        <Card title="My loans">
          {loans.length === 0 ? <Empty>No loans yet.</Empty> : (
            <table>
              <thead><tr><th>Item</th><th>Collected</th><th>Due</th><th>Status</th><th /></tr></thead>
              <tbody>{loans.map((l) => (
                <tr key={l.id}>
                  <td><b>{l.equipment.name}</b><br /><small className="muted">{l.equipment.assetTag}</small></td>
                  <td>{fmtDate(l.issuedAt)}</td>
                  <td>{fmtDate(l.dueAt)}{l.extensionCount > 0 && <><br /><small className="muted">extended {l.extensionCount}×</small></>}</td>
                  <td>{l.overdue ? <Badge value="OVERDUE">Overdue · est. {money(l.estimatedLateFee)}</Badge> : <Badge value={l.status} />}
                    {l.returnedAt && <><br /><small>returned {fmtDate(l.returnedAt)}</small></>}</td>
                  <td className="actions">
                    {l.status === 'ACTIVE' && !l.overdue && <button onClick={() => setExt({ loan: l, due: toInput(new Date(new Date(l.dueAt).getTime() + 24 * 3600e3)), reason: '' })}>Request extension</button>}
                    {l.conditionReports.length > 0 && <button onClick={() => setReport(l)}>Condition</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </Card>
        <Card title="Extension requests">
          {exts.length === 0 ? <Empty>No extension requests.</Empty> : exts.map((x) => (
            <div key={x.id} className="item">
              <div><b>{x.equipment.name}</b> <Badge value={x.status === 'PENDING' ? 'PENDING' : x.status === 'APPROVED' ? 'APPROVED' : 'REJECTED'}>{label(x.status)}</Badge></div>
              <small>{fmtDate(x.currentDueAt)} → {fmtDate(x.requestedDueAt)} {x.decisionReason && `· ${x.decisionReason}`}</small>
            </div>
          ))}
        </Card>
        {ext && (
          <Modal title={`Extend ${ext.loan.equipment.name}`} onClose={() => { setExt(null); a.setError(null); }}>
            <p className="muted">Currently due {fmtDate(ext.loan.dueAt)}. The new time cannot overlap another booking.</p>
            <Field label="New due time"><input type="datetime-local" value={ext.due} onChange={(e) => setExt({ ...ext, due: e.target.value })} /></Field>
            <Field label="Reason"><input value={ext.reason} onChange={(e) => setExt({ ...ext, reason: e.target.value })} /></Field>
            <ErrorBox error={a.error} />
            <button className="primary" disabled={a.busy} onClick={() => a.run(() => post(`/loans/${ext.loan.id}/extensions`, { requestedDueAt: fromInput(ext.due), reason: ext.reason }), () => { setExt(null); s.reload(); })}>Send request</button>
          </Modal>
        )}
        {report && (
          <Modal title="Condition reports" onClose={() => setReport(null)}>
            {report.conditionReports.map((c) => (
              <div key={c.id} className="item">
                <div><b>{label(c.type)}</b> · {label(c.condition)} · {fmtDate(c.recordedAt)} {c.voided && <Badge value="CANCELLED">Voided</Badge>}</div>
                {c.missingAccessories.length > 0 && <div className="warn">Missing: {c.missingAccessories.join(', ')}</div>}
                {c.damageVerified && <div className="warn">Verified damage</div>}
                {c.notes && <small>{c.notes}</small>}
                <small className="muted">Report #{c.id}. You can dispute it from the Disputes page.</small>
              </div>
            ))}
          </Modal>
        )}
      </div>
    )}</Loader>
  );
}
