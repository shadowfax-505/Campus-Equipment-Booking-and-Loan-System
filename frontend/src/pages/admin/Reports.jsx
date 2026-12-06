import { useState } from 'react';
import { get } from '../../api';
import { fmtDate, fromInput, label, money, toInput } from '../../format';
import { Card, Empty, Loader, Stat, useLoad } from '../../components/ui';

const NAMES = ['utilization', 'activity', 'most-requested', 'overdue', 'finances', 'incidents', 'maintenance', 'overrides'];

function Table({ rows, cols }) {
  if (!rows || rows.length === 0) return <Empty>No data in this period.</Empty>;
  const keys = cols || Object.keys(rows[0]);
  return (
    <table><thead><tr>{keys.map((k) => <th key={k}>{label(k.replace(/([A-Z])/g, '_$1'))}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{keys.map((k) => <td key={k} className="small">{fmtCell(k, r[k])}</td>)}</tr>)}</tbody></table>
  );
}
const fmtCell = (k, v) => {
  if (v == null) return '—';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (/At$|^at$/.test(k)) return fmtDate(v);
  return String(v);
};

export default function Reports() {
  const [range, setRange] = useState({ from: toInput(new Date(Date.now() - 30 * 864e5)), to: toInput(new Date()) });
  const qs = `from=${encodeURIComponent(fromInput(range.from))}&to=${encodeURIComponent(fromInput(range.to))}`;
  const s = useLoad(() => Promise.all(NAMES.map((n) => get(`/admin/reports/${n}?${qs}`))), [qs]);
  return (
    <div className="stack">
      <Card title="Reporting period" actions={<>
        <input type="datetime-local" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <input type="datetime-local" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></>} />
      <Loader state={s}>{([util, activity, top, overdue, fin, incidents, maint, overrides]) => (
        <>
          <div className="stats">
            <Stat label="Loans issued" value={activity.loansIssued} />
            <Stat label="Loans returned" value={activity.loansReturned} />
            <Stat label="Late-return rate" value={`${overdue.lateReturnRatePct}%`} tone={overdue.lateReturnRatePct > 20 ? 'red' : ''} />
            <Stat label="Avg hours late" value={overdue.averageHoursLate} />
            <Stat label="Outstanding fines" value={money(fin.outstandingNow)} tone={fin.outstandingNow > 0 ? 'amber' : ''} />
            <Stat label="Collected" value={money(fin.collectedInPeriod)} tone="green" />
          </div>
          <div className="grid two">
            <Card title="Equipment utilization"><Table rows={util.slice(0, 15)} cols={['assetTag', 'name', 'loans', 'hoursOnLoan', 'utilizationPct']} />
              <div className="bars">{util.slice(0, 8).map((u) => <div key={u.equipmentId} className="barrow"><span>{u.assetTag}</span><div className="bar"><i style={{ width: `${Math.min(100, u.utilizationPct)}%` }} /></div><small>{u.utilizationPct}%</small></div>)}</div>
            </Card>
            <Card title="Reservation activity">
              <dl className="kv">{Object.entries(activity.reservationsByStatus).flatMap(([k, v]) => [<dt key={k}>{label(k)}</dt>, <dd key={k + 'v'}>{v}</dd>])}</dl>
              <h3>Most requested</h3><Table rows={top} cols={['assetTag', 'name', 'requests']} />
            </Card>
            <Card title="Overdue"><p className="small">Returns in period {overdue.returnsInPeriod}, late {overdue.lateReturns}, max {overdue.maxHoursLate} h late.</p>
              <h3>Currently overdue</h3><Table rows={overdue.currentlyOverdue} /></Card>
            <Card title="Fines and payments">
              <dl className="kv">
                <dt>Assessed in period</dt><dd>{money(fin.assessedInPeriod)}</dd>
                {Object.entries(fin.assessedByType).flatMap(([k, v]) => [<dt key={k}>· {label(k)}</dt>, <dd key={k + 'v'}>{money(v)}</dd>])}
                <dt>Collected</dt><dd>{money(fin.collectedInPeriod)}</dd><dt>Waived</dt><dd>{money(fin.waivedInPeriod)}</dd>
                <dt>Outstanding now</dt><dd>{money(fin.outstandingNow)} ({fin.studentsWithOutstanding} students)</dd>
              </dl>
            </Card>
            <Card title="Damage and loss incidents"><Table rows={incidents} cols={['type', 'assetTag', 'student', 'missing', 'notes', 'voided', 'at']} /></Card>
            <Card title="Maintenance history"><Table rows={maint} cols={['assetTag', 'reason', 'startAt', 'endAt', 'completed']} /></Card>
            <Card title={`Allocation overrides (${overrides.overrides.length} of ${overrides.allocationDecisions} decisions)`}><Table rows={overrides.overrides} cols={['assetTag', 'decidedBy', 'reason', 'candidates', 'at']} /></Card>
            <Card title="Score adjustments"><Table rows={overrides.scoreAdjustments} cols={['student', 'points', 'reason', 'by', 'voided', 'at']} /></Card>
          </div>
        </>
      )}</Loader>
    </div>
  );
}
