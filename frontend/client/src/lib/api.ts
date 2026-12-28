// 後端 API 串接模組（與前端同網域，直接用相對路徑）
export type Dessert = {
  id: number;
  name: string;
  price: number;
  stock: number;
  enabled?: boolean;
  deleted?: boolean;
};

export type OrderPayload = {
  customerName: string;
  phone: string;
  lineId?: string;
  items: { dessertId: number; quantity: number }[];
};

const TOKEN_KEY = "lumiere-token";
const USER_KEY = "lumiere-username";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const getUsername = () => localStorage.getItem(USER_KEY);
export const saveAuth = (token: string, username: string) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, username);
};
export const clearAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

// 統一處理後端錯誤訊息格式
async function parseResponse(res: Response) {
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.success === false)) {
    throw new Error(data?.message || data?.error || `請求失敗（${res.status}）`);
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
  return { token, username: body?.username ?? username };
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
