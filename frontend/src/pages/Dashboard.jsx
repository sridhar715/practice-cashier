import { useEffect, useState } from "react";
import { api } from "../api";
import { inr, toDateInput } from "../utils";

const LABELS = { cash: "Cash", upi: "UPI", card: "Card" };

export default function Dashboard() {
  const [day, setDay] = useState(toDateInput());
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    api("/reports/summary/", { params: { date: day } }).then(setData).catch((e) => setError(e.message));
  }, [day]);

  return (
    <div className="page narrow">
      <div className="page-head">
        <h1>Day summary</h1>
        <input type="date" value={day} max={toDateInput()} onChange={(e) => setDay(e.target.value)} />
      </div>
      {error && <p className="error">{error}</p>}
      {data && (
        <>
          <div className="headline">
            <div>
              <span className="muted">Sales for the day</span>
              <strong>{inr(data.total)}</strong>
            </div>
            <dl className="facts compact">
              <div><dt>Bills</dt><dd>{data.bills}</dd></div>
              <div><dt>GST collected</dt><dd>{inr(data.tax)}</dd></div>
              <div><dt>Discounts given</dt><dd>{inr(data.discount)}</dd></div>
              <div><dt>Voided bills</dt><dd>{data.voided_bills}</dd></div>
            </dl>
          </div>

          <h2 className="section">By payment method</h2>
          <table className="ledger">
            <tbody>
              {Object.entries(data.by_method).map(([k, v]) => (
                <tr key={k}><td>{LABELS[k]}</td><td className="num">{inr(v)}</td></tr>
              ))}
            </tbody>
          </table>

          <h2 className="section">Best sellers</h2>
          <table className="ledger">
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {data.top_products.map((p) => (
                <tr key={p.name}><td>{p.name}</td><td className="num">{p.quantity}</td><td className="num">{inr(p.amount)}</td></tr>
              ))}
              {data.top_products.length === 0 && <tr><td colSpan="3" className="empty">No sales on this day.</td></tr>}
            </tbody>
          </table>

          <h2 className="section">Running low (≤ {data.low_stock_level} in stock)</h2>
          <table className="ledger">
            <tbody>
              {data.low_stock.map((p) => (
                <tr key={p.id}><td>{p.name}</td><td>{p.sku}</td><td className="num neg">{p.stock}</td></tr>
              ))}
              {data.low_stock.length === 0 && <tr><td className="empty">Nothing is running low.</td></tr>}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
