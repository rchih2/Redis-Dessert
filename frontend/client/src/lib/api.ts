// 後端 API 串接模組（與前端同網域，直接用相對路徑）
export type Dessert = {
  id: number;
  name: string;
  price: number;
  stock: number;
  enabled?: boolean;
  deleted?: boolean;
  imageUrl?: string | null;
  description?: string | null;
};

export type DessertPayload = {
  name: string;
  price: number;
  stock: number;
  enabled: boolean;
  imageUrl?: string | null;
  description?: string | null;
};

export type OrderItem = {
  dessertId?: number;
  dessertName?: string;
  name?: string;
  quantity: number;
  unitPrice?: number;
  price?: number;
};

export type Order = {
  id: number;
  customerName?: string;
  phone?: string;
  lineId?: string | null;
  totalAmount?: number;
  orderTime?: string;
  createdAt?: string;
  deleted?: boolean;
  items?: OrderItem[];
};

export type OrderPayload = {
  customerName: string;
  phone: string;
  lineId?: string;
  items: { dessertId: number; quantity: number }[];
};

const TOKEN_KEY = "lumiere-token";
const USER_KEY = "lumiere-username";
const ROLE_KEY = "lumiere-role";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const getUsername = () => localStorage.getItem(USER_KEY);
export const getRole = () => {
  const saved = localStorage.getItem(ROLE_KEY);
  if (saved) return saved.replace(/^ROLE_/, "");
  // 舊登入狀態沒有存 role：從 JWT payload 的 role claim 解析
  try {
    const token = getToken();
    if (!token) return null;
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const role = typeof payload?.role === "string" ? payload.role.replace(/^ROLE_/, "") : null;
    if (role) localStorage.setItem(ROLE_KEY, role);
    return role;
  } catch { return null; }
};
export const saveAuth = (token: string, username: string, role?: string | null) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, username);
  if (role) localStorage.setItem(ROLE_KEY, role);
  else localStorage.removeItem(ROLE_KEY);
};
export const clearAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ROLE_KEY);
};

// 統一處理後端錯誤訊息格式
async function parseResponse(res: Response) {
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.success === false)) {
    const detail = data?.successCount != null ? `成功 ${data.successCount} 筆、失敗 ${data.failedCount ?? 0} 筆` : "";
    throw new Error(data?.message || data?.error || detail || `請求失敗（${res.status}）`);
  }
  return data;
}

export async function fetchDesserts(): Promise<Dessert[]> {
  const res = await fetch("/api/desserts");
  const data = await parseResponse(res);
  return Array.isArray(data) ? data : data?.data ?? [];
}

// 登入與註冊共用：token 欄位相容 token / accessToken 兩種命名
async function auth(path: string, username: string, password: string) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await parseResponse(res);
  const body = data?.data ?? data;
  const token = body?.token ?? body?.accessToken;
  if (!token) throw new Error("登入成功但未取得 token，請稍後再試");
  return { token, username: body?.username ?? username, role: ((body?.role as string | undefined) ?? "").replace(/^ROLE_/, "") || null };
}

export const login = (u: string, p: string) => auth("/api/auth/login", u, p);
export const register = (u: string, p: string) => auth("/api/auth/register", u, p);

export async function createOrder(payload: OrderPayload) {
  const token = getToken();
  const res = await fetch("/api/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

// ===== 管理者 API（ADMIN / STAFF）=====
function authHeaders(json = true): Record<string, string> {
  const token = getToken();
  return {
    ...(json ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function adminRequest(path: string, init: RequestInit) {
  const res = await fetch(path, init);
  // 刪除類端點可能回 204 無內容
  if (res.status === 204) return null;
  return parseResponse(res);
}

export const createDessert = (payload: DessertPayload) =>
  adminRequest("/api/desserts", { method: "POST", headers: authHeaders(), body: JSON.stringify(payload) });

export const updateDessert = (id: number, payload: DessertPayload) =>
  adminRequest(`/api/desserts/${id}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify(payload) });

export const deleteDessert = (id: number) =>
  adminRequest(`/api/desserts/${id}`, { method: "DELETE", headers: authHeaders(false) });

export const deleteAllDesserts = () =>
  adminRequest("/api/desserts", { method: "DELETE", headers: authHeaders(false) });

export const purgeDessert = (id: number) =>
  adminRequest(`/api/admin/desserts/${id}/purge`, { method: "DELETE", headers: authHeaders(false) });

export const purgeAllDesserts = (ids: number[], resetSequence: boolean) =>
  adminRequest(`/api/admin/desserts/purge?resetSequence=${resetSequence}`, {
    method: "DELETE",
    headers: authHeaders(),
    body: JSON.stringify(ids),
  });

export async function importDessertsCsv(file: File) {
  const form = new FormData();
  form.append("file", file);
  return adminRequest("/api/admin/desserts/csv", { method: "POST", headers: authHeaders(false), body: form });
}

export async function fetchAllOrders(): Promise<Order[]> {
  const data = await adminRequest("/api/orders", { method: "GET", headers: authHeaders(false) });
  return Array.isArray(data) ? data : data?.data ?? [];
}

export const deleteOrder = (id: number) =>
  adminRequest(`/api/orders/${id}`, { method: "DELETE", headers: authHeaders(false) });

export const deleteAllOrders = () =>
  adminRequest("/api/orders", { method: "DELETE", headers: authHeaders(false) });

export const purgeOrder = (id: number) =>
  adminRequest(`/api/admin/orders/${id}/purge`, { method: "DELETE", headers: authHeaders(false) });

export const createStaff = (username: string, password: string) =>
  adminRequest("/api/auth/admin/create-staff", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ username, password }),
  });
