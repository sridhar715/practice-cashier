import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Modal from "../components/Modal.jsx";
import Receipt from "../components/Receipt.jsx";
import { inr, round2 } from "../utils";

const METHODS = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"]];

export default function Billing() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [shift, setShift] = useState(undefined); // undefined = still loading, null = no open shift
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState("");
  const [method, setMethod] = useState("cash");
  const [tendered, setTendered] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sale, setSale] = useState(null);
  const searchRef = useRef(null);

  const load = async () => {
    const [p, c, s] = await Promise.all([
      api("/products/", { params: { active: 1 } }),
      api("/categories/"),
      api("/shifts/current/"),
    ]);
    setProducts(p);
    setCategories(c);
    setShift(s);
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!category || String(p.category) === category) &&
        (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || "").toLowerCase().includes(q))
    );
  }, [products, query, category]);

  const addToCart = (product) => {
    const line = cart.find((l) => l.product.id === product.id);
    if ((line?.qty ?? 0) + 1 > product.stock) {
      setError(`Only ${product.stock} of ${product.name} in stock.`);
      return;
    }
    setError("");
    setCart(line ? cart.map((l) => (l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l)) : [...cart, { product, qty: 1 }]);
  };

  const setQty = (id, qty) => {
    const line = cart.find((l) => l.product.id === id);
    if (qty <= 0) return setCart(cart.filter((l) => l.product.id !== id));
    if (qty > line.product.stock) return setError(`Only ${line.product.stock} of ${line.product.name} in stock.`);
    setError("");
    setCart(cart.map((l) => (l.product.id === id ? { ...l, qty } : l)));
  };

  // Barcode scanners type the code and press Enter.
  const onSearchKey = (e) => {
    if (e.key !== "Enter") return;
    const q = query.trim().toLowerCase();
    if (!q) return;
    const exact = products.find((p) => p.sku.toLowerCase() === q || (p.barcode || "").toLowerCase() === q);
    const pick = exact || (filtered.length === 1 ? filtered[0] : null);
    if (pick) {
      addToCart(pick);
      setQuery("");
    }
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    cart.forEach((l) => {
      const lineSub = round2(Number(l.product.price) * l.qty);
      subtotal += lineSub;
      tax += round2((lineSub * Number(l.product.tax_percent)) / 100);
    });
    subtotal = round2(subtotal);
    tax = round2(tax);
    const disc = Math.min(round2(Number(discount) || 0), round2(subtotal + tax));
    return { subtotal, tax, discount: disc, total: round2(subtotal + tax - disc) };
  }, [cart, discount]);

  const paid = method === "cash" ? (tendered === "" ? totals.total : Number(tendered)) : totals.total;
  const change = round2(paid - totals.total);
  const canCharge = shift && cart.length > 0 && !busy && paid >= totals.total;

  const charge = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api("/sales/", {
        method: "POST",
        body: {
          items: cart.map((l) => ({ product: l.product.id, quantity: l.qty })),
          discount: totals.discount.toFixed(2),
          payment_method: method,
          amount_paid: paid.toFixed(2),
          customer_phone: phone.trim(),
          customer_name: name.trim(),
        },
      });
      setSale(result);
      setCart([]);
      setDiscount("");
      setTendered("");
      setPhone("");
      setName("");
      setMethod("cash");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const closeReceipt = () => {
    setSale(null);
    searchRef.current?.focus();
  };

  return (
    <div className="billing">
      <section className="catalog">
        {shift === null && (
          <div className="notice">
            No shift is open. <Link to="/shift">Open a shift</Link> to start billing.
          </div>
        )}
        <div className="toolbar">
          <input
            ref={searchRef}
            className="grow"
            placeholder="Scan barcode or search item"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
            autoFocus
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        {filtered.length === 0 && <p className="empty">No items match “{query}”.</p>}
        <div className="tiles">
          {filtered.map((p) => (
            <button key={p.id} className="tile" onClick={() => addToCart(p)} disabled={p.stock === 0}>
              <span className="tile-name">{p.name}</span>
              <span className="tile-price">{inr(p.price)}</span>
              <span className={`tile-stock ${p.stock <= 5 ? "low" : ""}`}>{p.stock === 0 ? "Out of stock" : `${p.stock} left`}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="slip" aria-label="Current bill">
        <h2>Current bill</h2>
        <div className="slip-lines">
          {cart.length === 0 && <p className="empty">Tap an item or scan a barcode to begin.</p>}
          {cart.map((l) => (
            <div className="slip-line" key={l.product.id}>
              <div className="row">
                <span>{l.product.name}</span>
                <span>{inr(round2(Number(l.product.price) * l.qty))}</span>
              </div>
              <div className="qty">
                <small>{inr(l.product.price)} each</small>
                <span>
                  <button className="btn sm" onClick={() => setQty(l.product.id, l.qty - 1)} aria-label={`Remove one ${l.product.name}`}>−</button>
                  <b>{l.qty}</b>
                  <button className="btn sm" onClick={() => setQty(l.product.id, l.qty + 1)} aria-label={`Add one ${l.product.name}`}>+</button>
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="slip-sums">
          <div className="row"><span>Subtotal</span><span>{inr(totals.subtotal)}</span></div>
          <div className="row"><span>GST</span><span>{inr(totals.tax)}</span></div>
          <div className="row">
            <span>Discount (₹)</span>
            <input className="mini" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
          </div>
          <div className="row grand"><span>Total</span><span>{inr(totals.total)}</span></div>
        </div>

        <div className="pay">
          <div className="seg" role="radiogroup" aria-label="Payment method">
            {METHODS.map(([key, label]) => (
              <button key={key} role="radio" aria-checked={method === key} className={method === key ? "on" : ""} onClick={() => setMethod(key)}>{label}</button>
            ))}
          </div>
          {method === "cash" && (
            <>
              <label>Cash received
                <input type="number" min="0" step="0.01" value={tendered} onChange={(e) => setTendered(e.target.value)} placeholder={totals.total ? String(totals.total) : "0"} />
              </label>
              <div className="quick">
                <button className="btn sm" onClick={() => setTendered("")}>Exact</button>
                {[100, 200, 500, 2000].map((n) => (
                  <button key={n} className="btn sm" onClick={() => setTendered(String(n))}>{n}</button>
                ))}
              </div>
              <div className={`row change ${change < 0 ? "short" : ""}`}>
                <span>{change < 0 ? "Still to collect" : "Change to give"}</span>
                <span>{inr(Math.abs(change))}</span>
              </div>
            </>
          )}
          <div className="two">
            <input placeholder="Customer phone (optional)" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <input placeholder="Customer name" value={name} onChange={(e) => setName(e.target.value)} disabled={!phone.trim()} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="two">
            <button className="btn" onClick={() => { setCart([]); setDiscount(""); setTendered(""); setError(""); }} disabled={!cart.length}>Clear</button>
            <button className="btn primary" onClick={charge} disabled={!canCharge}>{busy ? "Saving…" : `Charge ${inr(totals.total)}`}</button>
          </div>
        </div>
      </section>

      {sale && (
        <Modal title="Bill saved" onClose={closeReceipt}>
          <Receipt sale={sale} />
          <div className="modal-actions">
            <button className="btn" onClick={() => window.print()}>Print receipt</button>
            <button className="btn primary" onClick={closeReceipt}>New bill</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
