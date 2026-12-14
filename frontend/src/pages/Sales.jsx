import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth.jsx";
import Modal from "../components/Modal.jsx";
import Receipt from "../components/Receipt.jsx";
import { dateTime, inr, toDateInput } from "../utils";

export default function Sales() {
  const { user } = useAuth();
  const [from, setFrom] = useState(toDateInput());
  const [to, setTo] = useState(toDateInput());
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState("");

  const load = () =>
    api("/sales/", { params: { from, to, search } }).then(setRows).catch((e) => setError(e.message));
  useEffect(() => {
    setError("");
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, search]);

  const voidBill = async () => {
    const reason = window.prompt("Reason for voiding this bill?");
    if (reason === null) return;
    try {
      const updated = await api(`/sales/${open.id}/void/`, { method: "POST", body: { reason } });
      setOpen(updated);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const completed = rows.filter((r) => r.status === "completed");
  const sum = completed.reduce((a, r) => a + Number(r.total), 0);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Sales</h1>
        <p className="muted">{completed.length} bills · {inr(sum)}</p>
      </div>
      <div className="toolbar">
        <label className="inline">From <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="inline">To <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <input className="grow" placeholder="Search bill number or customer phone" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && <p className="error">{error}</p>}
      <table className="ledger">
        <thead>
          <tr><th>Bill</th><th>Time</th><th>Cashier</th><th>Payment</th><th className="num">Total</th><th>Status</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="click" onClick={() => setOpen(r)}>
              <td>{r.invoice_no}</td>
              <td>{dateTime(r.created_at)}</td>
              <td>{r.cashier_name}</td>
              <td>{r.payment_method.toUpperCase()}</td>
              <td className="num">{inr(r.total)}</td>
              <td><span className={`tag ${r.status}`}>{r.status}</span></td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan="6" className="empty">No bills in this period.</td></tr>}
        </tbody>
      </table>
      {open && (
        <Modal title={open.invoice_no} onClose={() => setOpen(null)}>
          <Receipt sale={open} />
          <div className="modal-actions">
            {user.is_staff && open.status === "completed" && <button className="btn danger" onClick={voidBill}>Void bill</button>}
            <button className="btn" onClick={() => window.print()}>Print</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
