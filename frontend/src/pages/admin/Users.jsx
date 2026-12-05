import { useState } from 'react';
import { get, post, put } from '../../api';
import { label } from '../../format';
import { Badge, Card, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';
import CreditDetail from '../../components/CreditDetail';

const PERMS = ['VERIFY_PAYMENTS', 'OVERRIDE_ALLOCATION', 'GRANT_EXCEPTIONS', 'ASSESS_CHARGES'];
const blank = { email: '', password: '', fullName: '', institutionId: '', department: '', phone: '', role: 'STUDENT', status: 'ACTIVE', permissions: [], locationIds: [] };

export default function Users() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const s = useLoad(() => Promise.all([get(`/admin/users?${new URLSearchParams({ ...(q && { q }), ...(role && { role }) })}`), get('/locations')]), [q, role]);
  const [edit, setEdit] = useState(null);
  const [credit, setCredit] = useState(null);
  const a = useAction();
  const save = () => {
    const body = { ...edit, permissions: edit.permissions, locationIds: edit.locationIds, password: edit.password || null };
    a.run(() => (edit.id ? put(`/admin/users/${edit.id}`, body) : post('/admin/users', body)), () => { setEdit(null); s.reload(); });
  };
  const toggle = (k, v) => setEdit({ ...edit, [k]: edit[k].includes(v) ? edit[k].filter((x) => x !== v) : [...edit[k], v] });
  const openCredit = (u) => get(`/admin/users/${u.id}/credit`).then((c) => setCredit({ u, c, points: '', reason: '' }));
  return (
    <Card title="Users" actions={<>
      <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      <select value={role} onChange={(e) => setRole(e.target.value)}><option value="">All roles</option><option>STUDENT</option><option>STAFF</option><option>ADMIN</option></select>
      <button className="primary" onClick={() => setEdit({ ...blank })}>New user</button></>}>
      <Loader state={s}>{([users, locations]) => (
        <>
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Permissions / locations</th><th /></tr></thead>
            <tbody>{users.map((u) => (
              <tr key={u.id}>
                <td>{u.fullName}<br /><small className="muted">{u.institutionId}</small></td><td>{u.email}</td>
                <td><Badge value={u.role} /></td><td><Badge value={u.status} /></td>
                <td className="small">{u.permissions.map(label).join(', ')}{u.managedLocations.length > 0 && <div className="muted">{u.managedLocations.map((l) => l.name).join(', ')}</div>}</td>
                <td className="actions">
                  <button onClick={() => setEdit({ ...blank, ...u, password: '', locationIds: u.managedLocations.map((l) => l.id) })}>Edit</button>
                  {u.role === 'STUDENT' && <button onClick={() => openCredit(u)}>Score</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
          {edit && (
            <Modal title={edit.id ? `Edit ${edit.fullName}` : 'New user'} onClose={() => { setEdit(null); a.setError(null); }}>
              <div className="row gap">
                <Field label="Full name"><input value={edit.fullName} onChange={(e) => setEdit({ ...edit, fullName: e.target.value })} /></Field>
                <Field label="Institution ID"><input value={edit.institutionId || ''} onChange={(e) => setEdit({ ...edit, institutionId: e.target.value })} /></Field>
              </div>
              {!edit.id && <Field label="Email"><input value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>}
              <Field label={edit.id ? 'Reset password (leave blank to keep)' : 'Password'}><input type="password" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></Field>
              <div className="row gap">
                <Field label="Role"><select value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}><option>STUDENT</option><option>STAFF</option><option>ADMIN</option></select></Field>
                <Field label="Status"><select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option>ACTIVE</option><option>SUSPENDED</option><option>DEACTIVATED</option></select></Field>
              </div>
              {edit.role === 'STAFF' && <>
                <fieldset><legend>Permissions</legend>{PERMS.map((p) => <label key={p} className="check"><input type="checkbox" checked={edit.permissions.includes(p)} onChange={() => toggle('permissions', p)} /> {label(p)}</label>)}</fieldset>
                <fieldset><legend>Responsible for</legend>{locations.map((l) => <label key={l.id} className="check"><input type="checkbox" checked={edit.locationIds.includes(l.id)} onChange={() => toggle('locationIds', l.id)} /> {l.name}</label>)}</fieldset>
              </>}
              <ErrorBox error={a.error} />
              <button className="primary" disabled={a.busy} onClick={save}>Save</button>
            </Modal>
          )}
          {credit && (
            <Modal title={`Credit score: ${credit.u.fullName}`} onClose={() => { setCredit(null); a.setError(null); }}>
              <CreditDetail c={credit.c} />
              <h3>Adjust score</h3>
              <div className="row gap">
                <Field label="Points (+/-)"><input type="number" step="0.5" value={credit.points} onChange={(e) => setCredit({ ...credit, points: e.target.value })} /></Field>
                <Field label="Reason (mandatory, audited)"><input value={credit.reason} onChange={(e) => setCredit({ ...credit, reason: e.target.value })} /></Field>
              </div>
              <ErrorBox error={a.error} />
              <button className="primary" disabled={a.busy || !credit.reason.trim() || !Number(credit.points)} onClick={() => a.run(() => post(`/admin/users/${credit.u.id}/credit/adjust`, { points: Number(credit.points), reason: credit.reason }), (c) => setCredit({ ...credit, c, points: '', reason: '' }))}>Apply adjustment</button>
            </Modal>
          )}
        </>
      )}</Loader>
    </Card>
  );
}
