const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");
console.log("API BASE URL:", BASE);
export const getToken = () => localStorage.getItem("cashier_token");

export function saveSession(token, user) {
  localStorage.setItem("cashier_token", token);
  localStorage.setItem("cashier_user", JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem("cashier_token");
  localStorage.removeItem("cashier_user");
}

function messageFrom(data, status) {
  if (!data) return `Request failed (${status})`;
  if (typeof data === "string") return data.length < 200 ? data : `Request failed (${status})`;
  if (data.detail) return data.detail;
  return Object.entries(data)
    .map(([key, value]) => {
      const text = Array.isArray(value)
        ? value.map((v) => (typeof v === "object" ? JSON.stringify(v) : v)).join(" ")
        : typeof value === "object"
        ? JSON.stringify(value)
        : value;
      return key === "non_field_errors" ? text : `${key}: ${text}`;
    })
    .join(" | ");
}

export async function api(path, { method = "GET", body, params } = {}) {
  const url = new URL(BASE + path, window.location.origin);
  console.log("DEBUG BASE:", BASE);
console.log("DEBUG PATH:", path);
console.log("DEBUG FINAL URL:", url.href);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  });
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Token ${token}`;

  let res;
  try {
    res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Cannot reach the server. Is the Django backend running?");
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (res.status === 401 && token) {
    clearSession();
    window.dispatchEvent(new Event("auth-expired"));
  }
  if (!res.ok) throw new Error(messageFrom(data, res.status));
  return data;
}
