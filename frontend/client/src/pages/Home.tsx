import { useEffect, useMemo, useState } from "react";
import { clearAuth, createOrder, fetchDesserts, getToken, getUsername, login, register, saveAuth } from "@/lib/api";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  Heart,
  Leaf,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Product = {
  id: number;
  name: string;
  english: string;
  description: string;
  price: number;
  category: string;
  tag?: string;
  rating: string;
  image: string;
  stock: number;
};

type CartItem = Product & { quantity: number };

// 圖片與文案對照（依甜點名稱關鍵字對應，避免 API 回傳順序不同造成圖文不符）
const productMeta = [
  {

    english: "Strawberry Cloud",
    description: "當季草莓、香草戚風與輕盈鮮奶油。",
    category: "蛋糕",
    tag: "本週人氣",
    rating: "4.9",
    image: "/assets/strawberry-cloud.jpg",
  },
  {

    english: "Matcha Tiramisu",
    description: "京都抹茶與北海道乳酪的溫柔交會。",
    category: "乳酪",
    tag: "新品",
    rating: "4.8",
    image: "/assets/matcha-tiramisu.jpg",
  },
  {

    english: "Lemon Cheesecake",
    description: "微酸檸檬香，收尾是一點焦糖脆響。",
    category: "乳酪",
    rating: "4.7",
    image: "/assets/lemon-cheesecake.jpg",
  },
  {

    english: "Sea Salt Cacao",
    description: "濃郁可可甘苦，留一口海鹽提亮風味。",
    category: "塔派",
    tag: "限量",
    rating: "4.9",
    image: "/assets/chocolate-cake.jpg",
  },
];

const categories = ["全部甜點", "蛋糕", "乳酪", "塔派", "餅乾禮盒"];
const formatPrice = (price: number) => `NT$ ${price.toLocaleString()}`;

export default function Home() {
  const [category, setCategory] = useState("全部甜點");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [ordered, setOrdered] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [token, setToken] = useState<string | null>(() => getToken());
  const [username, setUsername] = useState<string | null>(() => getUsername());
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authName, setAuthName] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderId, setOrderId] = useState<number | null>(null);

  // 載入真實甜點清單
  useEffect(() => {
    fetchDesserts()
      .then((desserts) =>
        setProducts(
          desserts
            .filter((d) => d.enabled !== false && !d.deleted)
            .sort((a, b) => a.id - b.id)
            .map((d, i) => {
              const meta =
                productMeta.find((m) =>
                  d.name.includes("草莓") ? m.image.includes("strawberry") :
                  d.name.includes("抹茶") ? m.image.includes("matcha") :
                  d.name.includes("檸檬") ? m.image.includes("lemon") :
                  d.name.includes("巧克力") || d.name.includes("可可") ? m.image.includes("chocolate") : false,
                ) ?? productMeta[i % productMeta.length];
              return { ...meta, id: d.id, name: d.name, price: Number(d.price), stock: d.stock };
            }),
        ),
      )
      .catch((e) => setLoadError(e instanceof Error ? e.message : "甜點載入失敗"))
      .finally(() => setLoading(false));
  }, []);

  const handleAuth = async () => {
    setAuthError("");
    try {
      const result = authMode === "login" ? await login(authName, authPassword) : await register(authName, authPassword);
      saveAuth(result.token, result.username);
      setToken(result.token);
      setUsername(result.username);
      setLoginOpen(false);
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : "登入失敗");
    }
  };

  const handleLogout = () => {
    clearAuth();
    setToken(null);
    setUsername(null);
  };

  // 前往結帳：未登入先提示登入，已登入開啟訂購確認步驟
  const handleGoCheckout = () => {
    setCheckoutError("");
    if (!token) {
      setCheckoutError("請先登入再結帳");
      setLoginOpen(true);
      return;
    }
    setCartOpen(false);
    setConfirmOpen(true);
  };

  // 訂購確認送出：驗證姓名/手機後送訂單到後端
  const handleCheckout = async () => {
    setCheckoutError("");
    if (!customerName.trim()) return setCheckoutError("請填寫姓名");
    if (!/^09\d{8}$/.test(phone)) return setCheckoutError("手機格式需為 09 開頭共 10 碼");
    setSubmitting(true);
    try {
      const result = await createOrder({
        customerName: customerName.trim(),
        phone,
        items: cart.map((item) => ({ dessertId: item.id, quantity: item.quantity })),
      });
      setOrderId(result?.id ?? result?.data?.id ?? null);
      setOrdered(true);
      setCart([]);
      setConfirmOpen(false);
      setCartOpen(false);
    } catch (e) {
      setCheckoutError(e instanceof Error ? e.message : "訂單送出失敗");
    } finally {
      setSubmitting(false);
    }
  };
  const [favorites, setFavorites] = useState<number[]>([]);

  const filteredProducts = useMemo(
    () =>
      products.filter((product) => {
        const matchesCategory = category === "全部甜點" || product.category === category;
        const matchesQuery = `${product.name}${product.english}`.toLowerCase().includes(query.toLowerCase());
        return matchesCategory && matchesQuery;
      }),
    [products, category, query],
  );

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = subtotal === 0 || subtotal >= 2000 ? 0 : 60; // 與後端一致：小計滿 2000 免運，否則 60

  const addToCart = (product: Product) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      if (existing) return current.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, { ...product, quantity: 1 }];
    });
  };

  const updateQuantity = (id: number, delta: number) => {
    setCart((current) => current.flatMap((item) => item.id !== id ? item : item.quantity + delta <= 0 ? [] : [{ ...item, quantity: item.quantity + delta }]));
  };

  const toggleFavorite = (id: number) => {
    setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f8f5ef] text-[#242b26]">
      <div className="border-b border-[#dfe5db] bg-[#e6efe2] px-4 py-2 text-center text-[11px] font-medium tracking-[0.16em] text-[#526750] sm:text-xs">
        訂購滿 NT$ 2,000｜台灣本島冷藏宅配免運
      </div>

      <header className="sticky top-0 z-30 border-b border-[#e7e2d8]/80 bg-[#f8f5ef]/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 lg:px-10">
          <a href="#top" className="group flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#293d2f] text-lg text-[#f7c7bd] shadow-[0_6px_18px_rgba(41,61,47,0.18)] transition-transform duration-200 group-hover:rotate-6">✦</span>
            <span>
              <span className="block font-serif text-[22px] leading-none tracking-[-0.04em]">LUMIÈRE</span>
              <span className="mt-1 block text-[9px] font-semibold tracking-[0.3em] text-[#7b857b]">DESSERT ATELIER</span>
            </span>
          </a>

          <nav className="hidden items-center gap-8 text-sm text-[#657067] lg:flex">
            <a className="font-semibold text-[#293d2f]" href="#menu">甜點櫥窗</a>
            <a className="transition-colors hover:text-[#293d2f]" href="#story">關於我們</a>
            <a className="transition-colors hover:text-[#293d2f]" href="#notes">甜點筆記</a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden w-40 sm:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#909991]" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋甜點" className="h-9 rounded-full border-[#e2ded5] bg-white/70 pl-9 text-xs shadow-none placeholder:text-[#a0a79f] focus-visible:ring-[#8ea789]" />
            </div>
            {token ? <span className="flex items-center gap-2 text-xs font-semibold text-[#526057]"><span className="hidden sm:inline">{username} 已登入</span><button onClick={handleLogout} className="rounded-full border border-[#e2ded5] bg-white/60 px-3 py-2 transition hover:bg-white">登出</button></span> : <button aria-label="登入" onClick={() => setLoginOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e2ded5] bg-white/60 text-[#526057] transition hover:border-[#9cad96] hover:bg-white"><UserRound className="h-4 w-4" /></button>}
            <button aria-label="購物車" onClick={() => setCartOpen(true)} className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#293d2f] text-white transition hover:bg-[#3d5944] active:scale-95"><ShoppingBag className="h-4 w-4" />{cartCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e78373] px-1 text-[10px] font-bold">{cartCount}</span>}</button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-16 pt-8 lg:grid-cols-[0.9fr_1.1fr] lg:px-10 lg:pb-24 lg:pt-12">
          <div className="flex flex-col justify-center lg:pr-8">
            <div className="mb-6 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.28em] text-[#7f9b77]"><span className="h-px w-8 bg-[#9db296]" />Handmade daily</div>
            <h1 className="max-w-xl font-serif text-[clamp(3.4rem,7vw,6.8rem)] leading-[0.92] tracking-[-0.065em] text-[#293d2f]">今天，<br /><em className="font-normal text-[#c96258]">想吃點甜的。</em></h1>
            <p className="mt-7 max-w-md text-[15px] leading-7 text-[#6d776e]">在城市裡，留一個給自己的柔軟時刻。每日少量手作，選用當季食材，為你把甜點送到剛剛好的溫度。</p>
            <div className="mt-9 flex flex-wrap items-center gap-3"><Button onClick={() => document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" })} className="h-12 rounded-full bg-[#293d2f] px-7 text-sm font-semibold text-white shadow-[0_12px_24px_rgba(41,61,47,0.18)] transition hover:bg-[#3d5944] active:scale-[0.97]">開始選甜點 <ArrowRight className="ml-2 h-4 w-4" /></Button><a href="#story" className="flex h-12 items-center rounded-full px-4 text-sm font-medium text-[#627064] transition hover:bg-white/60">認識 LUMIÈRE <span className="ml-2">↗</span></a></div>
            <div className="mt-12 flex items-center gap-5 border-t border-[#e2ded5] pt-5 text-xs text-[#7d877e]"><div className="flex items-center gap-2"><Leaf className="h-4 w-4 text-[#849e7b]" />每日新鮮製作</div><div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#c98b72]" />14:00 前下單隔日出貨</div></div>
          </div>
          <div className="relative min-h-[390px] overflow-hidden rounded-[2rem] bg-[#d6d5c4] shadow-[0_24px_60px_rgba(61,73,57,0.14)] lg:min-h-[580px]"><img src="/assets/lumier-hero.jpg" alt="草莓鮮奶油蛋糕與午後陽光" className="absolute inset-0 h-full w-full object-cover" /><div className="absolute inset-0 bg-gradient-to-r from-[#293d2f]/10 via-transparent to-[#293d2f]/20" /><div className="absolute bottom-5 left-5 rounded-2xl border border-white/35 bg-white/20 px-4 py-3 text-white backdrop-blur-md"><p className="text-[10px] font-bold uppercase tracking-[0.2em]">Seasonal pick</p><p className="mt-1 font-serif text-xl">草莓雲朵蛋糕</p></div><div className="absolute right-5 top-5 flex h-16 w-16 rotate-6 items-center justify-center rounded-full border border-white/50 bg-[#f4d1c7]/80 text-center font-serif text-xs leading-4 text-[#71453e] shadow-lg backdrop-blur-sm">fresh<br />today</div></div>
        </section>

        <section id="menu" className="mx-auto max-w-7xl scroll-mt-24 px-5 pb-20 lg:px-10">
          <div className="mb-8 flex flex-col justify-between gap-5 border-b border-[#e2ded5] pb-5 sm:flex-row sm:items-end"><div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#c47568]">The counter</p><h2 className="font-serif text-4xl tracking-[-0.04em] text-[#293d2f]">今日甜點櫃</h2></div><div className="flex gap-1 overflow-x-auto rounded-full bg-white/65 p-1">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition ${category === item ? "bg-[#293d2f] text-white shadow-sm" : "text-[#7d877e] hover:bg-[#edf1ea]"}`}>{item}</button>)}</div></div>
          <div className="mb-6 flex items-center justify-between"><p className="text-sm text-[#7e877e]">少量製作，售完為止 <span className="ml-2 text-[#b2bab1]">/ {filteredProducts.length} items</span></p><button className="hidden items-center gap-2 text-xs font-semibold text-[#677568] sm:flex">推薦排序 <ChevronDown className="h-3.5 w-3.5" /></button></div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {filteredProducts.map((product, index) => <article key={product.id} className="group relative animate-in fade-in slide-in-from-bottom-2 duration-500" style={{ animationDelay: `${index * 60}ms` }}><div className="relative aspect-[0.92] overflow-hidden rounded-[1.45rem] bg-[#e9e2d6]"><img src={product.image} alt={product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-70" />{product.tag && <span className="absolute left-3 top-3 rounded-full bg-[#f8f5ef]/90 px-3 py-1 text-[10px] font-bold tracking-[0.12em] text-[#536b53] backdrop-blur">{product.tag}</span>}<button aria-label="收藏" onClick={() => toggleFavorite(product.id)} className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#677568] backdrop-blur transition hover:bg-white"> <Heart className={`h-4 w-4 ${favorites.includes(product.id) ? "fill-[#d66f65] text-[#d66f65]" : ""}`} /></button></div><div className="px-1 pt-4"><div className="flex items-start justify-between gap-3"><div><p className="font-serif text-xl text-[#293d2f]">{product.name}</p><p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a0a79f]">{product.english}</p></div><span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#8a755e]"><Star className="h-3 w-3 fill-[#dca354] text-[#dca354]" />{product.rating}</span></div><p className="mt-3 text-xs leading-5 text-[#7e877f]">{product.description}</p><div className="mt-4 flex items-center justify-between"><span className="font-semibold text-[#334638]">{formatPrice(product.price)}<span className="ml-2 text-xs font-normal text-[#9aa49b]">庫存 {product.stock}</span></span><button disabled={product.stock <= 0} onClick={() => { addToCart(product); setCartOpen(true); }} className="flex items-center gap-2 rounded-full border border-[#cad6c5] px-3.5 py-2 text-xs font-bold text-[#526b52] transition hover:bg-[#e6efe2] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40">{product.stock <= 0 ? "已售完" : "加入購物車"} <Plus className="h-3.5 w-3.5" /></button></div></div></article>)}
          </div>
          {loading && <div className="py-16 text-center text-sm text-[#7d877e]">甜點載入中…</div>}
          {!loading && loadError && <div className="rounded-3xl border border-dashed border-[#e0b8b0] bg-white/45 py-16 text-center text-sm text-[#b0564a]">甜點載入失敗：{loadError}</div>}
          {!loading && !loadError && filteredProducts.length === 0 && <div className="rounded-3xl border border-dashed border-[#cfd8cc] bg-white/45 py-16 text-center text-sm text-[#7d877e]">{products.length === 0 ? "目前沒有上架的甜點，敬請期待。" : "找不到這個口味，換個關鍵字試試看吧。"}</div>}
        </section>

        <section id="story" className="border-y border-[#e1e5dd] bg-[#e8f0e4] scroll-mt-20"><div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 lg:grid-cols-[1fr_1.1fr] lg:px-10 lg:py-24"><div><p className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#779271]">A little slower, a little sweeter</p><h2 className="max-w-lg font-serif text-4xl leading-tight tracking-[-0.04em] text-[#293d2f] sm:text-5xl">我們相信，<br />好吃的甜點值得被好好等待。</h2></div><div className="max-w-xl text-[15px] leading-8 text-[#68766a]"><p>LUMIÈRE 是一間藏在巷子裡的小甜點工作室。每天只做剛剛好的數量，讓每一口都保有最好的狀態。沒有大量生產，也不追趕流行，我們只想把季節最好的味道，放進你的午後。</p><div className="mt-7 flex flex-wrap gap-3"><span className="rounded-full border border-[#b9cdb4] bg-white/35 px-4 py-2 text-xs font-semibold text-[#59715a]">當季水果</span><span className="rounded-full border border-[#b9cdb4] bg-white/35 px-4 py-2 text-xs font-semibold text-[#59715a]">法國奶油</span><span className="rounded-full border border-[#b9cdb4] bg-white/35 px-4 py-2 text-xs font-semibold text-[#59715a]">少量手作</span></div></div></div></section>

        <section id="notes" className="mx-auto max-w-7xl px-5 py-16 lg:px-10 lg:py-20"><div className="flex items-end justify-between"><div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#c47568]">From our journal</p><h2 className="font-serif text-4xl tracking-[-0.04em] text-[#293d2f]">甜點筆記</h2></div><a href="#notes" className="hidden items-center gap-2 text-xs font-semibold text-[#68766a] sm:flex">看更多文章 <ArrowRight className="h-3.5 w-3.5" /></a></div><div className="mt-8 grid gap-5 md:grid-cols-3"><div className="rounded-3xl bg-[#f3e0d8] p-6"><Sparkles className="h-5 w-5 text-[#c77166]" /><p className="mt-12 text-[11px] font-bold uppercase tracking-[0.18em] text-[#a8655d]">Ingredient story</p><h3 className="mt-2 font-serif text-2xl text-[#613f3b]">草莓季，從哪裡開始？</h3><p className="mt-3 text-xs leading-6 text-[#886b65]">我們挑選果肉飽滿、香氣清亮的草莓，讓蛋糕不只好看，也真的有草莓的味道。</p></div><div className="rounded-3xl bg-[#e3eadf] p-6"><Leaf className="h-5 w-5 text-[#718b6b]" /><p className="mt-12 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6f866b]">Behind the bake</p><h3 className="mt-2 font-serif text-2xl text-[#40593f]">甜點師的一日</h3><p className="mt-3 text-xs leading-6 text-[#6f806d]">凌晨五點，烤箱亮起來之前，我們先用一杯熱咖啡迎接今天。</p></div><div className="rounded-3xl bg-[#eee8dc] p-6"><Clock3 className="h-5 w-5 text-[#aa8762]" /><p className="mt-12 text-[11px] font-bold uppercase tracking-[0.18em] text-[#9a7f60]">Serving guide</p><h3 className="mt-2 font-serif text-2xl text-[#5d4b39]">冷藏甜點怎麼吃？</h3><p className="mt-3 text-xs leading-6 text-[#887a67]">從冰箱取出後等待 10 分鐘，讓香氣和口感回到最舒服的位置。</p></div></div></section>
      </main>

      <footer className="border-t border-[#e2ded5] bg-[#293d2f] px-5 py-10 text-[#d6dfd3] lg:px-10"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 sm:flex-row sm:items-end"><div><p className="font-serif text-2xl text-white">LUMIÈRE</p><p className="mt-2 text-xs text-[#a9baa7]">把今天的甜，留給你。</p></div><div className="text-left text-xs leading-6 text-[#a9baa7] sm:text-right">台北市大安區某某路 12 號<br />週二至週日 12:00–19:00</div></div></footer>

      {cartOpen && <div className="fixed inset-0 z-40 bg-[#162019]/35 backdrop-blur-[2px]" onClick={() => setCartOpen(false)} />}
      <aside className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-[#f8f5ef] shadow-2xl transition-transform duration-300 ${cartOpen ? "translate-x-0" : "translate-x-full"}`}>
        <div className="flex items-center justify-between border-b border-[#e2ded5] px-6 py-5"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Your selection</p><h2 className="mt-1 font-serif text-2xl text-[#293d2f]">購物車 <span className="font-sans text-sm text-[#9aa49b]">({cartCount})</span></h2></div><button aria-label="關閉購物車" onClick={() => setCartOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e2ded5] text-[#718074] hover:bg-white"><X className="h-4 w-4" /></button></div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{cart.length === 0 ? <div className="flex h-full flex-col items-center justify-center text-center"><div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e6efe2] text-[#779271]"><ShoppingBag className="h-6 w-6" /></div><p className="mt-5 font-serif text-xl text-[#293d2f]">購物車還是空的</p><p className="mt-2 text-sm text-[#89948a]">去挑一份今天的甜吧。</p><button onClick={() => { setCartOpen(false); document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" }); }} className="mt-6 rounded-full bg-[#293d2f] px-5 py-3 text-xs font-semibold text-white">去逛逛甜點</button></div> : <div className="space-y-5">{cart.map((item) => <div key={item.id} className="flex gap-4 border-b border-[#e4e0d8] pb-5"><img src={item.image} alt="" className="h-20 w-20 rounded-2xl object-cover" /><div className="min-w-0 flex-1"><div className="flex justify-between gap-3"><div><p className="font-serif text-lg text-[#293d2f]">{item.name}</p><p className="mt-1 text-xs text-[#8b958b]">{formatPrice(item.price)}</p></div><button onClick={() => setCart((current) => current.filter((cartItem) => cartItem.id !== item.id))} className="text-[#a6afa6] hover:text-[#cf6c61]"><Trash2 className="h-4 w-4" /></button></div><div className="mt-3 flex items-center gap-2"><button onClick={() => updateQuantity(item.id, -1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#d8e0d5] text-[#617260]"><Minus className="h-3 w-3" /></button><span className="w-5 text-center text-sm font-semibold">{item.quantity}</span><button onClick={() => updateQuantity(item.id, 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#d8e0d5] text-[#617260]"><Plus className="h-3 w-3" /></button></div></div></div>)}</div>}</div>
        <div className="border-t border-[#e2ded5] bg-white/45 px-6 py-5"><div className="space-y-2 text-sm text-[#7f8a80]"><div className="flex justify-between"><span>小計</span><span>{formatPrice(subtotal)}</span></div><div className="flex justify-between"><span>冷藏配送</span><span>{shipping === 0 ? "免費" : formatPrice(shipping)}</span></div><div className="mt-3 flex justify-between border-t border-[#e2ded5] pt-3 text-base font-bold text-[#293d2f]"><span>總計</span><span>{formatPrice(subtotal + shipping)}</span></div></div>{cart.length > 0 && checkoutError && !confirmOpen && <p className="mt-4 text-xs text-[#b0564a]">{checkoutError}</p>}<button disabled={!cart.length} onClick={handleGoCheckout} className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[#293d2f] text-sm font-semibold text-white transition hover:bg-[#3d5944] disabled:cursor-not-allowed disabled:opacity-40">前往結帳 <ArrowRight className="ml-2 h-4 w-4" /></button></div>
      </aside>

      {confirmOpen && <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[#162019]/40 px-5 backdrop-blur-sm" onClick={() => !submitting && setConfirmOpen(false)}><div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[2rem] bg-[#f8f5ef] p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Order confirmation</p><h2 className="mt-1 font-serif text-3xl text-[#293d2f]">訂購確認</h2></div><button aria-label="關閉訂購確認" disabled={submitting} onClick={() => setConfirmOpen(false)} className="text-[#8d988f] disabled:opacity-40"><X className="h-5 w-5" /></button></div><div className="mt-6 space-y-3">{cart.map((item) => <div key={item.id} className="flex items-center gap-3"><img src={item.image} alt="" className="h-12 w-12 rounded-xl object-cover" /><div className="min-w-0 flex-1"><p className="truncate font-serif text-base text-[#293d2f]">{item.name}</p><p className="text-xs text-[#8b958b]">{formatPrice(item.price)} × {item.quantity}</p></div><span className="text-sm font-semibold text-[#334638]">{formatPrice(item.price * item.quantity)}</span></div>)}</div><div className="mt-6 space-y-2 border-t border-[#e2ded5] pt-4 text-sm text-[#7f8a80]"><div className="flex justify-between"><span>小計</span><span>{formatPrice(subtotal)}</span></div><div className="flex justify-between"><span>冷藏配送</span><span>{shipping === 0 ? "免費" : formatPrice(shipping)}</span></div><div className="flex justify-between border-t border-[#e2ded5] pt-3 text-base font-bold text-[#293d2f]"><span>總計</span><span>{formatPrice(subtotal + shipping)}</span></div></div><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="訂購人姓名" className="mt-6 h-11 rounded-xl border-[#dedbd2] bg-white" /><Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="手機（09xxxxxxxx）" inputMode="tel" className="mt-3 h-11 rounded-xl border-[#dedbd2] bg-white" />{checkoutError && <p className="mt-3 text-xs text-[#b0564a]">{checkoutError}</p>}<button disabled={submitting || !cart.length} onClick={handleCheckout} className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[#293d2f] text-sm font-semibold text-white transition hover:bg-[#3d5944] disabled:cursor-not-allowed disabled:opacity-40">{submitting ? "送出中…" : "確認送出訂單"}</button><button disabled={submitting} onClick={() => { setConfirmOpen(false); setCartOpen(true); }} className="mt-3 h-11 w-full rounded-full border border-[#dedbd2] bg-white/60 text-sm font-semibold text-[#526057] transition hover:bg-white disabled:opacity-40">返回購物車</button></div></div>}

      {loginOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#162019]/40 px-5 backdrop-blur-sm" onClick={() => setLoginOpen(false)}><div className="w-full max-w-sm rounded-[2rem] bg-[#f8f5ef] p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Welcome back</p><h2 className="mt-1 font-serif text-3xl text-[#293d2f]">歡迎回來</h2></div><button onClick={() => setLoginOpen(false)} className="text-[#8d988f]"><X className="h-5 w-5" /></button></div><p className="mt-3 text-sm leading-6 text-[#7c877d]">登入後可以查看訂單、收藏喜歡的甜點。</p><Input value={authName} onChange={(e) => setAuthName(e.target.value)} className="mt-7 h-11 rounded-xl border-[#dedbd2] bg-white" placeholder="帳號" /><Input value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} className="mt-3 h-11 rounded-xl border-[#dedbd2] bg-white" type="password" placeholder="密碼" />{authError && <p className="mt-3 text-xs text-[#b0564a]">{authError}</p>}<button onClick={handleAuth} className="mt-5 h-11 w-full rounded-full bg-[#293d2f] text-sm font-semibold text-white">{authMode === "login" ? "登入" : "註冊"}</button><p className="mt-4 text-center text-xs text-[#929b92]">{authMode === "login" ? "還沒有帳號？" : "已經有帳號？"} <button onClick={() => setAuthMode(authMode === "login" ? "register" : "login")} className="font-semibold text-[#668063]">{authMode === "login" ? "立即註冊" : "前往登入"}</button></p></div></div>}

      {ordered && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#162019]/40 px-5 backdrop-blur-sm"><div className="w-full max-w-sm rounded-[2rem] bg-[#f8f5ef] p-8 text-center shadow-2xl"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#e6efe2] text-[#63805f]"><Check className="h-7 w-7" /></div><p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Order received</p><h2 className="mt-2 font-serif text-3xl text-[#293d2f]">謝謝你的訂購</h2><p className="mt-3 text-sm leading-6 text-[#7c877d]">{orderId ? `訂單編號 #${orderId} 已成立，我們會盡快為你準備。` : "訂單已成立，我們會盡快為你準備。"}</p><button onClick={() => { setOrdered(false); setCartOpen(false); }} className="mt-6 h-11 w-full rounded-full bg-[#293d2f] text-sm font-semibold text-white">回到甜點櫥窗</button></div></div>}
    </div>
  );
}
