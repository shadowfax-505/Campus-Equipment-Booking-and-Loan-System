import { useState } from 'react';
import { get, post, put } from '../../api';
import { label, money } from '../../format';
import { Badge, Card, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

const CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'WORN', 'DAMAGED', 'UNUSABLE'];

export default function Inventory() {
  const s = useLoad(() => Promise.all([get('/equipment'), get('/categories'), get('/locations'), get('/admin/policies')]));
  const [edit, setEdit] = useState(null);
  const [simple, setSimple] = useState(null);
  const [statusDlg, setStatusDlg] = useState(null);
  const a = useAction();
  const close = () => { setEdit(null); setSimple(null); setStatusDlg(null); a.setError(null); };
  return (
    <Loader state={s}>{([items, cats, locs, policies]) => (
      <div className="stack">
        <Card title="Equipment" actions={<button className="primary" onClick={() => setEdit({ assetTag: '', name: '', description: '', categoryId: cats[0]?.id, locationId: locs[0]?.id, serialNumber: '', condition: 'GOOD', policyId: policies.find((p) => p.defaultPolicy)?.id, overdueRateOverride: '', borrowingNotes: '', accessories: '' })}>Add equipment</button>}>
          <table>
            <thead><tr><th>Asset</th><th>Name</th><th>Category</th><th>Location</th><th>Condition</th><th>Status</th><th>Rate/day</th><th /></tr></thead>
            <tbody>{items.map((e) => (
              <tr key={e.id}>
                <td>{e.assetTag}</td><td>{e.name}<br /><small className="muted">{e.serialNumber}</small></td><td>{e.category.name}</td><td>{e.location.name}</td>
                <td>{label(e.condition)}</td><td><Badge value={e.status} /></td><td>{money(e.dailyOverdueRate)}</td>
                <td className="actions">
                  <button onClick={() => setEdit({ ...e, categoryId: e.category.id, locationId: e.location.id, policyId: e.policy.id, overdueRateOverride: e.dailyOverdueRate !== e.policy.dailyOverdueRate ? e.dailyOverdueRate : '', accessories: e.accessories.join(', ') })}>Edit</button>
                  <button onClick={() => setStatusDlg({ e, status: e.status === 'RETIRED' ? 'ACTIVE' : 'RETIRED', reason: '' })}>Status…</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
        <div className="grid two">
          <Card title="Categories" actions={<button onClick={() => setSimple({ kind: 'categories', name: '', description: '' })}>Add</button>}>
            <ul className="plain">{cats.map((c) => <li key={c.id}><button className="link" onClick={() => setSimple({ kind: 'categories', ...c })}>{c.name}</button> <small className="muted">{c.description}</small></li>)}</ul>
          </Card>
          <Card title="Locations" actions={<button onClick={() => setSimple({ kind: 'locations', name: '', department: '', room: '' })}>Add</button>}>
            <ul className="plain">{locs.map((l) => <li key={l.id}><button className="link" onClick={() => setSimple({ kind: 'locations', ...l })}>{l.name}</button> <small className="muted">{l.department} {l.room}</small></li>)}</ul>
          </Card>
        </div>
        {edit && (
          <Modal title={edit.id ? `Edit ${edit.assetTag}` : 'Add equipment'} onClose={close}>
            <div className="row gap">
              <Field label="Asset ID"><input value={edit.assetTag} onChange={(x) => setEdit({ ...edit, assetTag: x.target.value })} /></Field>
              <Field label="Serial number"><input value={edit.serialNumber || ''} onChange={(x) => setEdit({ ...edit, serialNumber: x.target.value })} /></Field>
            </div>
            <Field label="Name"><input value={edit.name} onChange={(x) => setEdit({ ...edit, name: x.target.value })} /></Field>
            <Field label="Description"><textarea rows={2} value={edit.description || ''} onChange={(x) => setEdit({ ...edit, description: x.target.value })} /></Field>
            <div className="row gap">
              <Field label="Category"><select value={edit.categoryId} onChange={(x) => setEdit({ ...edit, categoryId: Number(x.target.value) })}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
              <Field label="Location"><select value={edit.locationId} onChange={(x) => setEdit({ ...edit, locationId: Number(x.target.value) })}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
            </div>
            <div className="row gap">
              <Field label="Condition"><select value={edit.condition} onChange={(x) => setEdit({ ...edit, condition: x.target.value })}>{CONDITIONS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></Field>
              <Field label="Borrowing policy"><select value={edit.policyId} onChange={(x) => setEdit({ ...edit, policyId: Number(x.target.value) })}>{policies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <Field label="Rate override"><input type="number" step="0.01" value={edit.overdueRateOverride ?? ''} onChange={(x) => setEdit({ ...edit, overdueRateOverride: x.target.value })} /></Field>
            </div>
            <Field label="Accessories (comma-separated)"><input value={edit.accessories} onChange={(x) => setEdit({ ...edit, accessories: x.target.value })} /></Field>
            <Field label="Borrowing notes"><input value={edit.borrowingNotes || ''} onChange={(x) => setEdit({ ...edit, borrowingNotes: x.target.value })} /></Field>
            <ErrorBox error={a.error} />
            <button className="primary" disabled={a.busy} onClick={() => {
              const body = { ...edit, overdueRateOverride: edit.overdueRateOverride === '' ? null : edit.overdueRateOverride, accessories: edit.accessories.split(',').map((x) => x.trim()).filter(Boolean) };
              a.run(() => (edit.id ? put(`/admin/equipment/${edit.id}`, body) : post('/admin/equipment', body)), () => { close(); s.reload(); });
            }}>Save</button>
          </Modal>
        )}
        {simple && (
          <Modal title={simple.kind === 'categories' ? 'Category' : 'Location'} onClose={close}>
            <Field label="Name"><input value={simple.name} onChange={(x) => setSimple({ ...simple, name: x.target.value })} /></Field>
            {simple.kind === 'categories' ? <Field label="Description"><input value={simple.description || ''} onChange={(x) => setSimple({ ...simple, description: x.target.value })} /></Field> : <>
              <Field label="Department"><input value={simple.department || ''} onChange={(x) => setSimple({ ...simple, department: x.target.value })} /></Field>
              <Field label="Room"><input value={simple.room || ''} onChange={(x) => setSimple({ ...simple, room: x.target.value })} /></Field></>}
            <ErrorBox error={a.error} />
            <button className="primary" disabled={a.busy} onClick={() => a.run(() => (simple.id ? put(`/admin/${simple.kind}/${simple.id}`, simple) : post(`/admin/${simple.kind}`, simple)), () => { close(); s.reload(); })}>Save</button>
          </Modal>
        )}
        {statusDlg && (
          <Modal title={`Change status of ${statusDlg.e.assetTag}`} onClose={close}>
            <Field label="New status"><select value={statusDlg.status} onChange={(x) => setStatusDlg({ ...statusDlg, status: x.target.value })}>{['ACTIVE', 'RETIRED', 'LOST'].map((v) => <option key={v} value={v}>{label(v)}</option>)}</select></Field>
            <Field label="Reason"><input value={statusDlg.reason} onChange={(x) => setStatusDlg({ ...statusDlg, reason: x.target.value })} /></Field>
            <p className="small muted">Retiring flags future approved bookings for review. Use Maintenance for temporary unavailability.</p>
            <ErrorBox error={a.error} />
            <button className="primary" disabled={a.busy || !statusDlg.reason.trim()} onClick={() => a.run(() => post(`/admin/equipment/${statusDlg.e.id}/status`, { status: statusDlg.status, reason: statusDlg.reason }), () => { close(); s.reload(); })}>Save</button>
          </Modal>
        )}
      </div>
    )}</Loader>
  );
}
