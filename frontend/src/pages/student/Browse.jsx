import { useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../../api';
import { fromInput, label } from '../../format';
import { Badge, Card, Empty, Loader, useLoad } from '../../components/ui';

const CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'WORN', 'DAMAGED', 'UNUSABLE'];

export default function Browse() {
  const [f, setF] = useState({ q: '', categoryId: '', locationId: '', condition: '', available: '', from: '', to: '' });
  const meta = useLoad(() => Promise.all([get('/categories'), get('/locations')]));
  const qs = new URLSearchParams(Object.entries({ ...f, from: fromInput(f.from) || '', to: fromInput(f.to) || '' }).filter(([, v]) => v)).toString();
  const list = useLoad(() => get(`/equipment?${qs}`), [qs]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [cats, locs] = meta.data || [[], []];
  return (
    <div className="stack">
      <Card title="Find equipment">
        <div className="filters">
          <input placeholder="Search name, description or asset ID" value={f.q} onChange={set('q')} />
          <select value={f.categoryId} onChange={set('categoryId')}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={f.locationId} onChange={set('locationId')}><option value="">All locations</option>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <select value={f.condition} onChange={set('condition')}><option value="">Any condition</option>{CONDITIONS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
          <select value={f.available} onChange={set('available')}><option value="">Any availability</option><option value="true">Available</option><option value="false">Unavailable</option></select>
          <input type="datetime-local" title="Available from" value={f.from} onChange={set('from')} />
          <input type="datetime-local" title="Available until" value={f.to} onChange={set('to')} />
        </div>
        <small className="muted">Set both dates to check availability for that whole period; otherwise availability means right now.</small>
      </Card>
      <Loader state={list}>{(items) => items.length === 0 ? <Empty>No equipment matches.</Empty> : (
        <div className="tiles">
          {items.map((e) => (
            <Link key={e.id} to={`/equipment/${e.id}`} className="tile">
              <div className="row between"><small className="muted">{e.assetTag}</small>
                {e.status !== 'ACTIVE' ? <Badge value={e.status} /> : <Badge value={e.availableNow ? 'APPROVED' : 'PENDING'}>{e.availableNow ? 'Available now' : 'In use'}</Badge>}</div>
              <h3>{e.name}</h3>
              <p className="muted clamp">{e.description}</p>
              <small>{e.category.name} · {e.location.name} · {label(e.condition)}</small>
            </Link>
          ))}
        </div>
      )}</Loader>
    </div>
  );
}
