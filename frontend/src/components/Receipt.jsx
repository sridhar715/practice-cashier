import { dateTime, inr, STORE_NAME } from "../utils";

const METHOD = { cash: "Cash", card: "Card", upi: "UPI" };

export default function Receipt({ sale }) {
  return (
    <div className="receipt print-area">
      <h3>{STORE_NAME}</h3>
      <p className="center">Tax invoice</p>
      <hr />
      <div className="row"><span>Bill</span><span>{sale.invoice_no}</span></div>
      <div className="row"><span>Date</span><span>{dateTime(sale.created_at)}</span></div>
      <div className="row"><span>Cashier</span><span>{sale.cashier_name}</span></div>
      {sale.customer_phone && <div className="row"><span>Customer</span><span>{sale.customer_name} · {sale.customer_phone}</span></div>}
      {sale.status === "voided" && <p className="void-flag">VOIDED{sale.void_reason ? ` - ${sale.void_reason}` : ""}</p>}
      <hr />
      {sale.items.map((it) => (
        <div key={it.id} className="item">
          <div className="row"><span>{it.name}</span><span>{inr(it.line_subtotal)}</span></div>
          <small>{it.quantity} × {inr(it.unit_price)}{Number(it.tax_percent) > 0 ? `  (GST ${Number(it.tax_percent)}%)` : ""}</small>
        </div>
      ))}
      <hr />
      <div className="row"><span>Subtotal</span><span>{inr(sale.subtotal)}</span></div>
      <div className="row"><span>GST</span><span>{inr(sale.tax_total)}</span></div>
      {Number(sale.discount) > 0 && <div className="row"><span>Discount</span><span>- {inr(sale.discount)}</span></div>}
      <div className="row grand"><span>Total</span><span>{inr(sale.total)}</span></div>
      <div className="row"><span>Paid by {METHOD[sale.payment_method]}</span><span>{inr(sale.amount_paid)}</span></div>
      {Number(sale.change_due) > 0 && <div className="row"><span>Change</span><span>{inr(sale.change_due)}</span></div>}
      <hr />
      <p className="center">Thank you. Visit again.</p>
    </div>
  );
}
