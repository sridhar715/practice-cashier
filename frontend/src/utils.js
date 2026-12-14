const rupee = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export const inr = (value) => rupee.format(Number(value) || 0);
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const toDateInput = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const dateTime = (iso) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";
export const STORE_NAME = import.meta.env.VITE_STORE_NAME || "My Store";
