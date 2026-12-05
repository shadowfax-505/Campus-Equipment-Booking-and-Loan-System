import { useState } from 'react';
import { get, post } from '../../api';
import { fmtDate, label, money } from '../../format';
import { Badge, Card, Empty, ErrorBox, Field, Loader, Modal, useAction, useLoad } from '../../components/ui';

export default function Fines() {
  const s = useLoad(() => Promise.all([get('/fines'), get('/payments')]));
  const [pay, setPay] = useState(null);
  const [checkout, setCheckout] = useState(null);
  const a = useAction();
  const startPay = (summary, mode) => {
    const payable = summary.fines.filter((f) => f.balance > 0);
    setPay({ mode, amount: money(payable.reduce((t, f) => t + Number(f.balance), 0)), fineIds: payable.map((f) => f.id), receipt: '', notes: '', evidenceUrl: '' });
  };
  const submit = () => {
    if (pay.mode === 'online') {
      a.run(() => post('/payments/online', { amount: pay.amount, fineIds: pay.fineIds }), (c) => { setPay(null); setCheckout(c); });
    } else {
      a.run(() => post('/payments/external', { amount: pay.amount, fineIds: pay.fineIds, receiptReference: pay.receipt, notes: pay.notes, evidenceUrl: pay.evidenceUrl }), () => { setPay(null); s.reload(); });
    }
  };
  const finish = (succeed) => a.run(() => post(`/payments/mock-checkout/${encodeURIComponent(checkout.payment.reference)}?succeed=${succeed}`), () => { setCheckout(null); s.reload(); });
  return (
    <Loader state={s}>{([summary, payments]) => (
      <div className="stack">
        <div className={`banner ${summary.blocked ? 'red' : 'green'}`}>
          {summary.blocked ? <>Outstanding balance <b>{money(summary.outstanding)}</b>. New requests, approvals, collections and extensions are blocked until it is paid. You can still return items, pay, dispute and cancel.</>
            : <>No blocking fines. You can request equipment.</>}
        </div>
        <Card title="Fines" actions={Number(summary.outstanding) > 0 && <>
          <button className="primary" onClick={() => startPay(summary, 'online')}>Pay online</button>
          <button onClick={() => startPay(summary, 'external')}>I paid at the office</button></>}>
          {summary.fines.length === 0 ? <Empty>No fines. Keep it up!</Empty> : (
            <table>
              <thead><tr><th>#</th><th>Type</th><th>Details</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>{summary.fines.map((f) => (
                <tr key={f.id}>
                  <td>{f.id}</td><td>{label(f.type)}</td>
                  <td className="small">{f.description}{f.adjustmentReason && <div className="muted">Adjusted: {f.adjustmentReason}</div>}<div className="muted">{fmtDate(f.assessedAt)}</div></td>
                  <td>{money(f.amount)}</td><td>{money(f.paidAmount)}</td><td><b>{money(f.balance)}</b></td>
                  <td><Badge value={f.status} />{f.disputed && <Badge value="UNDER_REVIEW">Disputed</Badge>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </Card>
        <Card title="Payment history">
          {payments.length === 0 ? <Empty>No payments.</Empty> : (
            <table>
              <thead><tr><th>Date</th><th>Amount</th><th>Channel</th><th>Reference</th><th>Status</th></tr></thead>
              <tbody>{payments.map((p) => (
                <tr key={p.id}><td>{fmtDate(p.submittedAt)}</td><td>{money(p.amount)}</td><td>{label(p.channel)}</td><td className="small">{p.reference}</td>
                  <td><Badge value={p.status} />{p.failureReason && <div className="small muted">{p.failureReason}</div>}</td></tr>
              ))}</tbody>
            </table>
          )}
        </Card>
        {pay && (
          <Modal title={pay.mode === 'online' ? 'Pay online' : 'Submit an office payment'} onClose={() => { setPay(null); a.setError(null); }}>
            <Field label="Amount" hint="Partial payments are allowed; the rest stays outstanding."><input type="number" step="0.01" min="0.01" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
            {pay.mode === 'external' && <>
              <Field label="Receipt / transaction number"><input required value={pay.receipt} onChange={(e) => setPay({ ...pay, receipt: e.target.value })} /></Field>
              <Field label="Link to receipt image (optional)"><input value={pay.evidenceUrl} onChange={(e) => setPay({ ...pay, evidenceUrl: e.target.value })} /></Field>
              <Field label="Notes"><input value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} /></Field>
              <p className="muted small">Staff verify this against the office records. Your fines stay outstanding until they do.</p>
            </>}
            <ErrorBox error={a.error} />
            <button className="primary" disabled={a.busy} onClick={submit}>Continue</button>
          </Modal>
        )}
        {checkout && (
          <Modal title="Payment provider (demo)" onClose={() => setCheckout(null)}>
            <p>This stands in for the provider's checkout page. Amount: <b>{money(checkout.payment.amount)}</b></p>
            <p className="small muted">Reference {checkout.payment.reference}</p>
            <ErrorBox error={a.error} />
            <div className="row gap"><button className="primary" disabled={a.busy} onClick={() => finish(true)}>Pay</button><button className="danger" disabled={a.busy} onClick={() => finish(false)}>Simulate decline</button></div>
          </Modal>
        )}
      </div>
    )}</Loader>
  );
}
