import { useEffect, useState } from "react";
import { api } from "../api";
import { dateTime, inr } from "../utils";

export default function Shift() {
  const [shift, setShift] = useState(undefined);
  const [history, setHistory] = useState([]);
  const [opening, setOpening] = useState("");
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [current, all] = await Promise.all([api("/shifts/current/"), api("/shifts/")]);
    setShift(current);
    setHistory(all.filter((s) => s.status === "closed").slice(0, 15));
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openShift = (e) => {
    e.preventDefault();
    setResult(null);
    run(() => api("/shifts/open/", { method: "POST", body: { opening_cash: opening || "0" } }).then(() => setOpening("")));
  };

  const closeShift = (e) => {
    e.preventDefault();
    if (!window.confirm("Close this shift? You will not be able to bill until you open a new one.")) return;
    run(async () => {
      const closed = await api(`/shifts/${shift.id}/close/`, { method: "POST", body: { closing_cash: counted, note } });
      setResult(closed);
      setCounted("");
      setNote("");
    });
  };

  const diff = result ? Number(result.difference) : 0;

  return (
    <div className="page narrow">
      <div className="page-head"><h1>Shift &amp; cash</h1></div>
      {error && <p className="error">{error}</p>}

      {result && (
        <div className="notice done">
          <b>Shift closed.</b> Expected {inr(result.expected_cash)}, counted {inr(result.closing_cash)} —{" "}
          {diff === 0 ? "the drawer matches." : diff < 0 ? `short by ${inr(Math.abs(diff))}.` : `over by ${inr(diff)}.`}
        </div>
      )}

      {shift === null && (
        <form onSubmit={openShift} className="panel">
          <h2>Open a shift</h2>
          <p className="muted">Count the cash already in the drawer and enter it as the opening float.</p>
          <label>Opening cash (₹)<input type="number" min="0" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0.00" /></label>
          <button className="btn primary" disabled={busy}>Open shift</button>
        </form>
      )}

      {shift && (
        <>
          <div className="panel">
            <h2>Shift in progress</h2>
            <p className="muted">Opened {dateTime(shift.opened_at)}</p>
            <dl className="facts">
              <div><dt>Bills</dt><dd>{shift.totals.bills}</dd></div>
              <div><dt>Cash sales</dt><dd>{inr(shift.totals.by_method.cash)}</dd></div>
              <div><dt>UPI sales</dt><dd>{inr(shift.totals.by_method.upi)}</dd></div>
              <div><dt>Card sales</dt><dd>{inr(shift.totals.by_method.card)}</dd></div>
              <div><dt>Opening cash</dt><dd>{inr(shift.opening_cash)}</dd></div>
              <div className="strong"><dt>Cash that should be in drawer</dt><dd>{inr(shift.expected_cash)}</dd></div>
            </dl>
          </div>
          <form onSubmit={closeShift} className="panel">
            <h2>Close shift</h2>
            <label>Cash counted in drawer (₹)<input type="number" min="0" step="0.01" value={counted} onChange={(e) => setCounted(e.target.value)} required /></label>
            <label>Note (optional)<input value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} /></label>
            <button className="btn danger" disabled={busy}>Close shift</button>
          </form>
        </>
      )}

      <h2 className="section">Earlier shifts</h2>
      <table className="ledger">
        <thead><tr><th>Cashier</th><th>Opened</th><th>Closed</th><th className="num">Expected</th><th className="num">Counted</th><th className="num">Difference</th></tr></thead>
        <tbody>
          {history.map((s) => (
            <tr key={s.id}>
              <td>{s.cashier_name}</td><td>{dateTime(s.opened_at)}</td><td>{dateTime(s.closed_at)}</td>
              <td className="num">{inr(s.expected_cash)}</td><td className="num">{inr(s.closing_cash)}</td>
              <td className={`num ${Number(s.difference) < 0 ? "neg" : ""}`}>{inr(s.difference)}</td>
            </tr>
          ))}
          {history.length === 0 && <tr><td colSpan="6" className="empty">No closed shifts yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
