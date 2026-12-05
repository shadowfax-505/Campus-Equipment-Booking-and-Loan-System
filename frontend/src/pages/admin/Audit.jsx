import { useState } from 'react';
import { get } from '../../api';
import { fmtDate } from '../../format';
import { Card, Loader, useLoad } from '../../components/ui';

export default function Audit() {
  const [f, setF] = useState({ entityType: '', action: '' });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const s = useLoad(() => get(`/admin/audit?size=300&${qs}`), [qs]);
  return (
    <Card title="Audit log" actions={<>
      <input placeholder="Entity type (e.g. Fine)" value={f.entityType} onChange={(e) => setF({ ...f, entityType: e.target.value })} />
      <input placeholder="Action (e.g. FINE_WAIVED)" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value.toUpperCase() })} /></>}>
      <Loader state={s}>{(rows) => (
        <table>
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Details</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}><td className="small">{fmtDate(r.createdAt)}</td><td>{r.actor?.fullName || 'System'}</td><td><code>{r.action}</code></td>
              <td className="small">{r.entityType} #{r.entityId}</td><td className="small">{r.details}</td></tr>
          ))}</tbody>
        </table>
      )}</Loader>
    </Card>
  );
}
