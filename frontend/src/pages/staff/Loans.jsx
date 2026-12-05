import { useState } from 'react';
import { get, post } from '../../api';
import { useAuth } from '../../auth';
import { fmtDate, fromInput, label, money, toInput } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';
import { CONDITIONS } from './Collections';

export default function StaffLoans() {
  const { can } = useAuth();
  const [overdueOnly, setOverdueOnly] = useState(false);
  const s = useLoad(() => get(`/staff/loans?overdueOnly=${overdueOnly}`), [overdueOnly]);
  const [dlg, setDlg] = useState(null);
  const [result, setResult] = useState(null);
  const a = useAction();
  const close = () => { setDlg(null); a.setError(null); };

  const openReturn = (l) => {
    const issued = l.conditionReports.find((c) => c.type === 'ISSUE');
    const acc = issued ? issued.accessoriesPresent : [];
    setDlg({ kind: 'return', l, acc, present: new Set(acc), condition: issued?.condition || 'GOOD', damageVerified: false, requiresRepair: false, notes: '', photo: '', returnedAt: toInput(new Date()) });
  };
  const toggle = (x) => { const p = new Set(dlg.present); p.has(x) ? p.delete(x) : p.add(x); setDlg({ ...dlg, present: p }); };
  const submitReturn = () => a.run(() => post(`/staff/loans/${dlg.l.id}/return`, {
    returnedAt: fromInput(dlg.returnedAt), condition: dlg.condition, accessoriesPresent: [...dlg.present], damageVerified: dlg.damageVerified,
    requiresRepair: dlg.requiresRepair, notes: dlg.notes, photoUrls: dlg.photo ? [dlg.photo] : [],
  }), (r) => { close(); setResult(r); s.reload(); });

  return (
    <Card title="Active loans" actions={<label className="check"><input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} /> Overdue only</label>}>
      <Loader state={s}>{(rows) => rows.length === 0 ? <Empty>No active loans.</Empty> : (
        <table>
          <thead><tr><th>Item</th><th>Student</th><th>Issued</th><th>Due</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((l) => (
            <tr key={l.id}>
              <td><b>{l.equipment.name}</b><br /><small className="muted">{l.equipment.assetTag} · loan #{l.id}</small></td>
              <td>{l.student.fullName}<br /><small className="muted">{l.student.institutionId}</small></td>
              <td className="small">{fmtDate(l.issuedAt)}<br />by {l.issuedBy.fullName}</td>
              <td>{fmtDate(l.dueAt)}</td>
              <td>{l.overdue ? <Badge value="OVERDUE">Overdue · {money(l.estimatedLateFee)}</Badge> : <Badge value="ACTIVE" />}</td>
              <td className="actions">
                <button className="primary" onClick={() => openReturn(l)}>Receive return…</button>
                <button className="danger" onClick={() => setDlg({ kind: 'lost', l, charge: '', notes: '' })}>Report lost</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}</Loader>

      {dlg?.kind === 'return' && (
        <Modal title={`Return of ${dlg.l.equipment.name}`} onClose={close}>
          <p className="small muted">Due {fmtDate(dlg.l.dueAt)}. Late fees use the policy recorded at issue: {money(dlg.l.appliedDailyRate)}/day after {dlg.l.appliedGraceMinutes} min grace{dlg.l.appliedFineCap ? `, cap ${money(dlg.l.appliedFineCap)}` : ''}. Returns are accepted even if the student owes money.</p>
          <Field label="Returned at"><input type="datetime-local" value={dlg.returnedAt} onChange={(e) => setDlg({ ...dlg, returnedAt: e.target.value })} /></Field>
          <Field label="Condition"><select value={dlg.condition} onChange={(e) => setDlg({ ...dlg, condition: e.target.value })}>{CONDITIONS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></Field>
          {dlg.acc.length > 0 && <fieldset><legend>Accessories returned</legend>{dlg.acc.map((x) => <label key={x} className="check"><input type="checkbox" checked={dlg.present.has(x)} onChange={() => toggle(x)} /> {x}</label>)}</fieldset>}
          <label className="check"><input type="checkbox" checked={dlg.damageVerified} onChange={(e) => setDlg({ ...dlg, damageVerified: e.target.checked })} /> Damage beyond normal wear, verified</label>
          <label className="check"><input type="checkbox" checked={dlg.requiresRepair} onChange={(e) => setDlg({ ...dlg, requiresRepair: e.target.checked })} /> Needs repair (keeps the item unavailable)</label>
          <Field label="Inspection notes"><textarea rows={2} value={dlg.notes} onChange={(e) => setDlg({ ...dlg, notes: e.target.value })} /></Field>
          <Field label="Photo link (optional)"><input value={dlg.photo} onChange={(e) => setDlg({ ...dlg, photo: e.target.value })} /></Field>
          <ErrorBox error={a.error} />
          <button className="primary" disabled={a.busy} onClick={submitReturn}>Record return</button>
        </Modal>
      )}
      {dlg?.kind === 'lost' && (
        <Modal title={`Report ${dlg.l.equipment.name} lost`} onClose={close}>
          <Field label="Circumstances (required)"><textarea rows={3} value={dlg.notes} onChange={(e) => setDlg({ ...dlg, notes: e.target.value })} /></Field>
          {can('ASSESS_CHARGES') && <Field label="Replacement charge (optional)"><input type="number" step="0.01" value={dlg.charge} onChange={(e) => setDlg({ ...dlg, charge: e.target.value })} /></Field>}
          <ErrorBox error={a.error} />
          <button className="danger" disabled={a.busy || !dlg.notes.trim()} onClick={() => a.run(() => post(`/staff/loans/${dlg.l.id}/lost`, { notes: dlg.notes, charge: dlg.charge || null }), () => { close(); s.reload(); })}>Confirm loss</button>
        </Modal>
      )}
      {result && (
        <Modal title="Return recorded" onClose={() => setResult(null)}>
          <p>{result.lateFee ? <>Late fee assessed: <b>{money(result.lateFee.amount)}</b>. {result.lateFee.description}</> : 'Returned on time; no late fee.'}</p>
          {(() => { const r = result.loan.conditionReports.find((c) => c.type === 'RETURN'); return r && (r.damageVerified || r.missingAccessories.length > 0); })() && (
            can('ASSESS_CHARGES') ? <ChargeForm loan={result.loan} onDone={() => setResult(null)} /> : <p className="warn">Damage or missing accessories were recorded. A colleague with charge-assessment permission must assess any charge.</p>
          )}
        </Modal>
      )}
    </Card>
  );
}

function ChargeForm({ loan, onDone }) {
  const r = loan.conditionReports.find((c) => c.type === 'RETURN');
  const [f, setF] = useState({ type: r.damageVerified ? 'DAMAGE' : 'MISSING_ACCESSORY', amount: '', assessment: '' });
  const a = useAction();
  return (
    <div className="stack">
      <h3>Assess an additional charge</h3>
      <Field label="Type"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="DAMAGE">Damage</option><option value="MISSING_ACCESSORY">Missing accessory</option></select></Field>
      <Field label="Amount"><input type="number" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
      <Field label="Documented assessment (required)"><textarea rows={2} value={f.assessment} onChange={(e) => setF({ ...f, assessment: e.target.value })} /></Field>
      <ErrorBox error={a.error} />
      <div className="row gap"><button className="primary" disabled={a.busy} onClick={() => a.run(() => post(`/staff/loans/${loan.id}/charges`, f), onDone)}>Add charge</button><button onClick={onDone}>No charge</button></div>
    </div>
  );
}
