import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth.jsx";
import Modal from "../components/Modal.jsx";
import { inr } from "../utils";

const blank = { name: "", sku: "", barcode: "", category: "", price: "", tax_percent: "0", stock: "0", is_active: true };

export default function Products() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(null);
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const load = async () => {
    const [p, c] = await Promise.all([api("/products/"), api("/categories/")]);
    setItems(p);
    setCategories(c);
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || "").includes(q));
  }, [items, search]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setFormError("");
    const body = { ...form, category: form.category || null };
    try {
      if (form.id) await api(`/products/${form.id}/`, { method: "PATCH", body });
      else await api("/products/", { method: "POST", body });
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Delete ${p.name}?`)) return;
    try {
      await api(`/products/${p.id}/`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const addCategory = async () => {
    if (!newCategory.trim()) return;
    try {
      const c = await api("/categories/", { method: "POST", body: { name: newCategory.trim() } });
      setCategories([...categories, c]);
      setForm({ ...form, category: String(c.id) });
      setNewCategory("");
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Products</h1>
        {user.is_staff && <button className="btn primary" onClick={() => { setFormError(""); setForm({ ...blank }); }}>Add product</button>}
      </div>
      <div className="toolbar">
        <input className="grow" placeholder="Search name, SKU or barcode" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && <p className="error">{error}</p>}
      <table className="ledger">
        <thead>
          <tr><th>Name</th><th>SKU</th><th>Category</th><th className="num">Price</th><th className="num">GST %</th><th className="num">Stock</th><th>Status</th>{user.is_staff && <th />}</tr>
        </thead>
        <tbody>
          {shown.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td><td>{p.sku}</td><td>{p.category_name || "-"}</td>
              <td className="num">{inr(p.price)}</td><td className="num">{Number(p.tax_percent)}</td>
              <td className={`num ${p.stock <= 5 ? "neg" : ""}`}>{p.stock}</td>
              <td><span className={`tag ${p.is_active ? "completed" : "voided"}`}>{p.is_active ? "active" : "inactive"}</span></td>
              {user.is_staff && (
                <td className="actions">
                  <button className="btn sm" onClick={() => { setFormError(""); setForm({ ...p, category: p.category ? String(p.category) : "" }); }}>Edit</button>
                  <button className="btn sm danger" onClick={() => remove(p)}>Delete</button>
                </td>
              )}
            </tr>
          ))}
          {shown.length === 0 && <tr><td colSpan="8" className="empty">No products found.</td></tr>}
        </tbody>
      </table>

      {form && (
        <Modal title={form.id ? "Edit product" : "Add product"} onClose={() => setForm(null)}>
          <form onSubmit={save} className="form-grid">
            <label className="span2">Name<input value={form.name} onChange={set("name")} required /></label>
            <label>SKU<input value={form.sku} onChange={set("sku")} required /></label>
            <label>Barcode<input value={form.barcode} onChange={set("barcode")} /></label>
            <label>Price (₹)<input type="number" min="0" step="0.01" value={form.price} onChange={set("price")} required /></label>
            <label>GST %<input type="number" min="0" max="100" step="0.01" value={form.tax_percent} onChange={set("tax_percent")} /></label>
            <label>Stock<input type="number" min="0" step="1" value={form.stock} onChange={set("stock")} required /></label>
            <label>Category
              <select value={form.category} onChange={set("category")}>
                <option value="">None</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <div className="span2 two">
              <input placeholder="New category name" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
              <button type="button" className="btn" onClick={addCategory}>Add category</button>
            </div>
            <label className="check span2"><input type="checkbox" checked={form.is_active} onChange={set("is_active")} /> Available for sale</label>
            {formError && <p className="error span2">{formError}</p>}
            <div className="span2 modal-actions"><button className="btn primary">Save product</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
