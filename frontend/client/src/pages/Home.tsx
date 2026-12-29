import { useEffect, useMemo, useState } from "react";
import {
  clearAuth, createDessert, createOrder, createStaff, deleteAllDesserts, deleteAllOrders,
  deleteDessert, deleteOrder, fetchAllOrders, fetchDesserts, getRole, getToken, getUsername,
  importDessertsCsv, login, purgeAllDesserts, purgeDessert, purgeOrder, register, saveAuth,
  updateDessert, type Dessert, type Order,
} from "@/lib/api";
import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Clock3,
  Flame,
  Gift,
  Heart,
  ImagePlus,
  Leaf,
  MapPin,
  Minus,
  Plus,
  Pencil,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Upload,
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
const heroSlides = [
  { image: "/assets/lumier-hero.jpg", name: "草莓雲朵蛋糕", label: "Seasonal pick" },
  { image: "/assets/matcha-tiramisu.jpg", name: "抹茶生乳酪", label: "New this week" },
  { image: "/assets/chocolate-cake.jpg", name: "海鹽巧克力塔", label: "Slowly baked" },
];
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
  const [role, setRole] = useState<string | null>(() => getRole());
  const [adminOpen, setAdminOpen] = useState(false);
  const [aiTipOpen, setAiTipOpen] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Hero 輪播（5.2 秒自動切換）
  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroIndex((current) => (current + 1) % heroSlides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string) => setToast(message);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authName, setAuthName] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderId, setOrderId] = useState<number | null>(null);

  // 載入真實甜點清單（管理面板操作後也會呼叫同步首頁）
  const loadProducts = () => {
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
              return { ...meta, id: d.id, name: d.name, price: Number(d.price), stock: d.stock, image: d.imageUrl ? d.imageUrl : meta.image, description: d.description?.trim() ? d.description : meta.description };
            }),
        ),
      )
      .catch((e) => setLoadError(e instanceof Error ? e.message : "甜點載入失敗"))
      .finally(() => setLoading(false));
  };
  useEffect(loadProducts, []);

  const handleAuth = async () => {
    setAuthError("");
    try {
      const result = authMode === "login" ? await login(authName, authPassword) : await register(authName, authPassword);
      saveAuth(result.token, result.username, result.role);
      setToken(result.token);
      setUsername(result.username);
      setRole(result.role);
      setLoginOpen(false);
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : "登入失敗");
    }
  };

  const handleLogout = () => {
    clearAuth();
    setToken(null);
    setUsername(null);
    setRole(null);
    setAdminOpen(false);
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
    showToast(`${product.name} 已放入購物車`);
  };

  const updateQuantity = (id: number, delta: number) => {
    setCart((current) => current.flatMap((item) => item.id !== id ? item : item.quantity + delta <= 0 ? [] : [{ ...item, quantity: item.quantity + delta }]));
  };

  const toggleFavorite = (product: Product) => {
    const isFavorite = favorites.includes(product.id);
    setFavorites((current) => isFavorite ? current.filter((item) => item !== product.id) : [...current, product.id]);
    showToast(isFavorite ? `已取消收藏 ${product.name}` : `已收藏 ${product.name}`);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f8f5ef] text-[#242b26]">
      <div className="relative overflow-hidden border-b border-[#dfe5db] bg-[#e6efe2] px-4 py-2 text-center text-[11px] font-medium tracking-[0.16em] text-[#526750] sm:text-xs">
        <div className="lumiere-marquee whitespace-nowrap">訂購滿 NT$ 2,000｜台灣本島冷藏宅配免運　　✦　今日 14:00 前下單，明日送到你手上　　✦　每一份甜點都在出貨前新鮮製作</div>
      </div>

      <header className="sticky top-0 z-30 border-b border-[#e7e2d8]/80 bg-[#f8f5ef]/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 lg:px-10">
          <a href="#top" className="group flex items-center gap-3">
            <span className="lumiere-logo-mark flex h-10 w-10 items-center justify-center rounded-full bg-[#293d2f] text-lg text-[#f7c7bd] shadow-[0_6px_18px_rgba(41,61,47,0.18)] transition-transform duration-200 group-hover:rotate-6">✦</span>
            <span>
              <span className="block font-serif text-[22px] leading-none tracking-[-0.04em]">LUMIÈRE</span>
              <span className="mt-1 block text-[9px] font-semibold tracking-[0.3em] text-[#7b857b]">DESSERT ATELIER</span>
            </span>
          </a>

          <nav className="hidden items-center gap-8 text-sm text-[#657067] lg:flex">
            <a className="font-semibold text-[#293d2f] transition-colors hover:text-[#c96258]" href="#menu">甜點櫥窗</a>
            <a className="transition-colors hover:text-[#293d2f]" href="#story">關於我們</a>
            <a className="transition-colors hover:text-[#293d2f]" href="#moments">午後靈感</a>
            <a className="transition-colors hover:text-[#293d2f]" href="#notes">甜點筆記</a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button aria-label="開啟搜尋" onClick={() => setMobileSearchOpen((open) => !open)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e2ded5] bg-white/60 text-[#526057] transition hover:border-[#9cad96] hover:bg-white sm:hidden"><Search className="h-4 w-4" /></button>
            <div className="relative hidden w-40 sm:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#909991]" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋甜點" className="h-9 rounded-full border-[#e2ded5] bg-white/70 pl-9 text-xs shadow-none placeholder:text-[#a0a79f] focus-visible:ring-[#8ea789]" />
            </div>
            {token ? <span className="flex items-center gap-2 text-xs font-semibold text-[#526057]"><span className="hidden sm:inline">{username} 已登入</span>{(role === "ADMIN" || role === "STAFF") && <button onClick={() => setAdminOpen(true)} className="flex items-center gap-1 rounded-full bg-[#293d2f] px-3 py-2 text-white transition hover:bg-[#3d5944]"><ShieldCheck className="h-3.5 w-3.5" />管理</button>}<button onClick={handleLogout} className="rounded-full border border-[#e2ded5] bg-white/60 px-3 py-2 transition hover:bg-white">登出</button></span> : <button aria-label="登入" onClick={() => setLoginOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e2ded5] bg-white/60 text-[#526057] transition hover:border-[#9cad96] hover:bg-white"><UserRound className="h-4 w-4" /></button>}
            <button aria-label="購物車" onClick={() => setCartOpen(true)} className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#293d2f] text-white transition hover:bg-[#3d5944] active:scale-95"><ShoppingBag className="h-4 w-4" />{cartCount > 0 && <span className="lumiere-cart-badge absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e78373] px-1 text-[10px] font-bold">{cartCount}</span>}</button>
          </div>
        </div>
        {mobileSearchOpen && <div className="px-5 pb-4 sm:hidden"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#909991]" /><Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋草莓、抹茶、巧克力..." className="h-11 rounded-full border-[#e2ded5] bg-white pl-9 text-sm shadow-none" /></div></div>}
      </header>

      <main id="top">
        <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-16 pt-8 lg:grid-cols-[0.9fr_1.1fr] lg:px-10 lg:pb-24 lg:pt-12">
          <div className="flex flex-col justify-center lg:pr-8">
            <div className="mb-6 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.28em] text-[#7f9b77]"><span className="h-px w-8 bg-[#9db296]" />Handmade daily</div>
            <h1 className="lumiere-reveal max-w-xl font-serif text-[clamp(3.4rem,7vw,6.8rem)] leading-[0.92] tracking-[-0.065em] text-[#293d2f]">今天，<br /><em className="font-normal text-[#c96258]">想吃點甜的。</em></h1>
            <p className="lumiere-reveal lumiere-delay-1 mt-7 max-w-md text-[15px] leading-7 text-[#6d776e]">在城市裡，留一個給自己的柔軟時刻。每日少量手作，選用當季食材，為你把甜點送到剛剛好的溫度。</p>
            <div className="lumiere-reveal lumiere-delay-2 mt-9 flex flex-wrap items-center gap-3"><Button onClick={() => document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" })} className="h-12 rounded-full bg-[#293d2f] px-7 text-sm font-semibold text-white shadow-[0_12px_24px_rgba(41,61,47,0.18)] transition hover:bg-[#3d5944] active:scale-[0.97]">開始選甜點 <ArrowRight className="ml-2 h-4 w-4" /></Button><a href="#story" className="flex h-12 items-center rounded-full px-4 text-sm font-medium text-[#627064] transition hover:bg-white/60">認識 LUMIÈRE <span className="ml-2">↗</span></a></div>
            <div className="mt-12 flex flex-wrap items-center gap-5 border-t border-[#e2ded5] pt-5 text-xs text-[#7d877e]"><div className="flex items-center gap-2"><Leaf className="h-4 w-4 text-[#849e7b]" />每日新鮮製作</div><div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#c98b72]" />14:00 前下單隔日出貨</div></div>
          </div>
          <div className="lumiere-hero-stage group relative min-h-[430px] overflow-hidden rounded-[2rem] bg-[#d6d5c4] shadow-[0_24px_60px_rgba(61,73,57,0.14)] lg:min-h-[580px]">
            {heroSlides.map((slide, index) => <img key={slide.image} src={slide.image} alt={slide.name} className={`absolute inset-0 h-full w-full object-cover transition duration-1000 ${index === heroIndex ? "scale-100 opacity-100" : "scale-110 opacity-0"}`} />)}
            <div className="absolute inset-0 bg-gradient-to-r from-[#293d2f]/10 via-transparent to-[#293d2f]/20" />
            <div className="absolute bottom-5 left-5 rounded-2xl border border-white/35 bg-white/20 px-4 py-3 text-white backdrop-blur-md transition duration-500 group-hover:-translate-y-1"><p className="text-[10px] font-bold uppercase tracking-[0.2em]">{heroSlides[heroIndex].label}</p><p className="mt-1 font-serif text-xl">{heroSlides[heroIndex].name}</p></div>
            <div className="absolute right-5 top-5 flex h-16 w-16 rotate-6 items-center justify-center rounded-full border border-white/50 bg-[#f4d1c7]/80 text-center font-serif text-xs leading-4 text-[#71453e] shadow-lg backdrop-blur-sm">fresh<br />today</div>
            <div className="absolute bottom-6 right-6 flex items-center gap-2 rounded-full bg-[#f8f5ef]/75 p-1 backdrop-blur-md">{heroSlides.map((slide, index) => <button key={slide.image} aria-label={`切換到 ${slide.name}`} onClick={() => setHeroIndex(index)} className={`h-2 rounded-full transition-all ${index === heroIndex ? "w-7 bg-[#293d2f]" : "w-2 bg-[#293d2f]/35"}`} />)}</div>
            <div className="pointer-events-none absolute -bottom-10 -right-8 h-36 w-36 rounded-full border border-white/30 lumiere-orbit" />
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-14 lg:px-10">
          <div className="grid overflow-hidden rounded-[1.75rem] bg-[#293d2f] text-[#e9f1e6] sm:grid-cols-3">
            <div className="lumiere-stat-cell flex items-center gap-4 border-b border-white/10 px-6 py-5 sm:border-b-0 sm:border-r"><Sparkles className="h-5 w-5 text-[#f4c8bc]" /><div><p className="font-serif text-2xl">4.9 / 5</p><p className="text-[10px] uppercase tracking-[0.18em] text-[#a9baa7]">happy bites</p></div></div>
            <div className="lumiere-stat-cell flex items-center gap-4 border-b border-white/10 px-6 py-5 sm:border-b-0 sm:border-r"><Gift className="h-5 w-5 text-[#b9d5af]" /><div><p className="font-serif text-2xl">1,280+</p><p className="text-[10px] uppercase tracking-[0.18em] text-[#a9baa7]">boxes delivered</p></div></div>
            <div className="lumiere-stat-cell flex items-center gap-4 px-6 py-5"><MapPin className="h-5 w-5 text-[#f0bd91]" /><div><p className="font-serif text-2xl">Taipei</p><p className="text-[10px] uppercase tracking-[0.18em] text-[#a9baa7]">made with care</p></div></div>
          </div>
        </section>

        <section id="menu" className="mx-auto max-w-7xl scroll-mt-24 px-5 pb-20 lg:px-10">
          <div className="mb-8 flex flex-col justify-between gap-5 border-b border-[#e2ded5] pb-5 sm:flex-row sm:items-end"><div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#c47568]">The counter</p><h2 className="font-serif text-4xl tracking-[-0.04em] text-[#293d2f]">今日甜點櫃</h2></div><div className="flex gap-1 overflow-x-auto rounded-full bg-white/65 p-1">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition ${category === item ? "bg-[#293d2f] text-white shadow-sm" : "text-[#7d877e] hover:bg-[#edf1ea]"}`}>{item}</button>)}</div></div>
          <div className="mb-6 flex items-center justify-between"><p className="text-sm text-[#7e877e]">少量製作，售完為止 <span className="ml-2 text-[#b2bab1]">/ {filteredProducts.length} items</span></p><button className="hidden items-center gap-2 text-xs font-semibold text-[#677568] sm:flex">推薦排序 <ChevronDown className="h-3.5 w-3.5" /></button></div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {filteredProducts.map((product, index) => <article key={product.id} className="lumiere-card group relative" style={{ animationDelay: `${index * 70}ms` }}><div className="relative aspect-[0.92] overflow-hidden rounded-[1.45rem] bg-[#e9e2d6] shadow-[0_8px_24px_rgba(61,73,57,0.06)]"><img src={product.image} alt={product.name} className="h-full w-full object-cover transition duration-700 group-hover:scale-110" /><div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-70 transition-opacity duration-500 group-hover:opacity-90" />{product.tag && <span className="absolute left-3 top-3 rounded-full bg-[#f8f5ef]/90 px-3 py-1 text-[10px] font-bold tracking-[0.12em] text-[#536b53] backdrop-blur">{product.tag}</span>}<button aria-label={`收藏 ${product.name}`} onClick={() => toggleFavorite(product)} className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#677568] backdrop-blur transition hover:scale-110 hover:bg-white"> <Heart className={`h-4 w-4 transition ${favorites.includes(product.id) ? "fill-[#d66f65] text-[#d66f65]" : ""}`} /></button><button onClick={() => setPreviewProduct(product)} className="absolute bottom-3 left-3 rounded-full border border-white/45 bg-white/20 px-3 py-2 text-[10px] font-bold text-white opacity-0 backdrop-blur-md transition duration-300 group-hover:opacity-100">快速預覽 ↗</button></div><div className="px-1 pt-4"><div className="flex items-start justify-between gap-3"><div><p className="font-serif text-xl text-[#293d2f]">{product.name}</p><p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a0a79f]">{product.english}</p></div><span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#8a755e]"><Star className="h-3 w-3 fill-[#dca354] text-[#dca354]" />{product.rating}</span></div><p className="mt-3 text-xs leading-5 text-[#7e877f]">{product.description}</p><div className="mt-4 flex items-center justify-between"><span className="font-semibold text-[#334638]">{formatPrice(product.price)}<span className="ml-2 text-xs font-normal text-[#9aa49b]">庫存 {product.stock}</span></span><button disabled={product.stock <= 0} onClick={() => { addToCart(product); setCartOpen(true); }} className="flex items-center gap-2 rounded-full border border-[#cad6c5] px-3.5 py-2 text-xs font-bold text-[#526b52] transition hover:-translate-y-0.5 hover:bg-[#e6efe2] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40">{product.stock <= 0 ? "已售完" : "加入購物車"} <Plus className="h-3.5 w-3.5" /></button></div></div></article>)}
          </div>
          {loading && <div className="py-16 text-center text-sm text-[#7d877e]">甜點載入中…</div>}
          {!loading && loadError && <div className="rounded-3xl border border-dashed border-[#e0b8b0] bg-white/45 py-16 text-center text-sm text-[#b0564a]">甜點載入失敗：{loadError}</div>}
          {!loading && !loadError && filteredProducts.length === 0 && <div className="rounded-3xl border border-dashed border-[#cfd8cc] bg-white/45 py-16 text-center text-sm text-[#7d877e]">{products.length === 0 ? "目前沒有上架的甜點，敬請期待。" : "找不到這個口味，換個關鍵字試試看吧。"}</div>}
        </section>

        {products.length > 0 && <section id="moments" className="overflow-hidden border-y border-[#e1e5dd] bg-[#f0e4dc] scroll-mt-20"><div className="mx-auto max-w-7xl px-5 py-16 lg:px-10 lg:py-20"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#b36b60]">Little moments</p><h2 className="font-serif text-4xl tracking-[-0.04em] text-[#493e39]">把午後，切成幾口甜。</h2></div><p className="max-w-xs text-sm leading-6 text-[#806d66]">滑過圖片，看看今天適合哪一種口味。</p></div><div className="lumiere-photo-rail mt-9">{products.slice(0, 4).map((product, index) => <button key={product.id} onClick={() => setPreviewProduct(product)} className="lumiere-photo-card group relative min-w-[220px] overflow-hidden rounded-[1.5rem] text-left sm:min-w-[260px]"><img src={product.image} alt={product.name} className="h-72 w-full object-cover transition duration-700 group-hover:scale-110" /><div className="absolute inset-0 bg-gradient-to-t from-[#1c2d22]/75 via-transparent to-transparent" /><div className="absolute bottom-4 left-4 text-white"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#f3c9be]">0{index + 1} / bite</p><p className="mt-1 font-serif text-2xl">{product.name}</p></div></button>)}</div></div></section>}

        <section id="story" className="border-y border-[#e1e5dd] bg-[#e8f0e4] scroll-mt-20"><div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 lg:grid-cols-[1fr_1.1fr] lg:px-10 lg:py-24"><div><p className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#779271]">A little slower, a little sweeter</p><h2 className="max-w-lg font-serif text-4xl leading-tight tracking-[-0.04em] text-[#293d2f] sm:text-5xl">我們相信，<br />好吃的甜點值得被好好等待。</h2></div><div className="max-w-xl text-[15px] leading-8 text-[#68766a]"><p>LUMIÈRE 是一間藏在巷子裡的小甜點工作室。每天只做剛剛好的數量，讓每一口都保有最好的狀態。沒有大量生產，也不追趕流行，我們只想把季節最好的味道，放進你的午後。</p><div className="mt-7 flex flex-wrap gap-3"><span className="rounded-full border border-[#b9cdb4] bg-white/35 px-4 py-2 text-xs font-semibold text-[#59715a]">當季水果</span><span className="rounded-full border border-[#b9cdb4] bg-white/35 px-4 py-2 text-xs font-semibold text-[#59715a]">法國奶油</span><span className="rounded-full border border-[#b9cdb4] bg-white/35 px-4 py-2 text-xs font-semibold text-[#59715a]">少量手作</span></div></div></div></section>

        <section id="notes" className="mx-auto max-w-7xl px-5 py-16 lg:px-10 lg:py-20"><div className="flex items-end justify-between"><div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#c47568]">From our journal</p><h2 className="font-serif text-4xl tracking-[-0.04em] text-[#293d2f]">甜點筆記</h2></div><a href="#notes" className="hidden items-center gap-2 text-xs font-semibold text-[#68766a] sm:flex">看更多文章 <ArrowRight className="h-3.5 w-3.5" /></a></div><div className="mt-8 grid gap-5 md:grid-cols-3"><div className="lumiere-note-card rounded-3xl bg-[#f3e0d8] p-6"><Sparkles className="h-5 w-5 text-[#c77166]" /><p className="mt-12 text-[11px] font-bold uppercase tracking-[0.18em] text-[#a8655d]">Ingredient story</p><h3 className="mt-2 font-serif text-2xl text-[#613f3b]">草莓季，從哪裡開始？</h3><p className="mt-3 text-xs leading-6 text-[#886b65]">我們挑選果肉飽滿、香氣清亮的草莓，讓蛋糕不只好看，也真的有草莓的味道。</p></div><div className="lumiere-note-card rounded-3xl bg-[#e3eadf] p-6"><Leaf className="h-5 w-5 text-[#718b6b]" /><p className="mt-12 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6f866b]">Behind the bake</p><h3 className="mt-2 font-serif text-2xl text-[#40593f]">甜點師的一日</h3><p className="mt-3 text-xs leading-6 text-[#6f806d]">凌晨五點，烤箱亮起來之前，我們先用一杯熱咖啡迎接今天。</p></div><div className="lumiere-note-card rounded-3xl bg-[#eee8dc] p-6"><Clock3 className="h-5 w-5 text-[#aa8762]" /><p className="mt-12 text-[11px] font-bold uppercase tracking-[0.18em] text-[#9a7f60]">Serving guide</p><h3 className="mt-2 font-serif text-2xl text-[#5d4b39]">冷藏甜點怎麼吃？</h3><p className="mt-3 text-xs leading-6 text-[#887a67]">從冰箱取出後等待 10 分鐘，讓香氣和口感回到最舒服的位置。</p></div></div></section>
      </main>

      <footer className="border-t border-[#e2ded5] bg-[#293d2f] px-5 py-10 text-[#d6dfd3] lg:px-10"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 sm:flex-row sm:items-end"><div><p className="font-serif text-2xl text-white">LUMIÈRE</p><p className="mt-2 text-xs text-[#a9baa7]">把今天的甜，留給你。</p></div><div className="text-left text-xs leading-6 text-[#a9baa7] sm:text-right">台北市大安區某某路 12 號<br />週二至週日 12:00–19:00</div></div></footer>

      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2">
        {aiTipOpen && <div className="max-w-[240px] rounded-2xl border border-[#e2ded5] bg-white px-4 py-3 text-xs leading-5 text-[#526057] shadow-xl">AI 甜點小幫手建置中，敬請期待 🍰</div>}
        <button aria-label="AI 甜點小幫手（建置中）" onClick={() => setAiTipOpen((v) => !v)} className="flex items-center gap-2 rounded-full bg-[#293d2f] py-2 pl-2 pr-4 text-white shadow-[0_10px_28px_rgba(41,61,47,0.35)] transition hover:bg-[#3d5944] active:scale-95">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4d1c7] text-[#71453e]"><Bot className="h-5 w-5" /></span>
          <span className="text-left leading-tight"><span className="block text-xs font-bold">AI 甜點小幫手</span><span className="block text-[10px] text-[#c9d6c6]">建置中</span></span>
        </button>
      </div>

      {adminOpen && (role === "ADMIN" || role === "STAFF") && (
        <AdminPanel role={role} onClose={() => setAdminOpen(false)} onDessertsChanged={loadProducts} />
      )}

      {cartOpen && <div className="fixed inset-0 z-40 bg-[#162019]/35 backdrop-blur-[2px]" onClick={() => setCartOpen(false)} />}
      <aside className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-[#f8f5ef] shadow-2xl transition-transform duration-300 ${cartOpen ? "translate-x-0" : "translate-x-full"}`}>
        <div className="flex items-center justify-between border-b border-[#e2ded5] px-6 py-5"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Your selection</p><h2 className="mt-1 font-serif text-2xl text-[#293d2f]">購物車 <span className="font-sans text-sm text-[#9aa49b]">({cartCount})</span></h2></div><button aria-label="關閉購物車" onClick={() => setCartOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e2ded5] text-[#718074] hover:bg-white"><X className="h-4 w-4" /></button></div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{cart.length === 0 ? <div className="flex h-full flex-col items-center justify-center text-center"><div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e6efe2] text-[#779271]"><ShoppingBag className="h-6 w-6" /></div><p className="mt-5 font-serif text-xl text-[#293d2f]">購物車還是空的</p><p className="mt-2 text-sm text-[#89948a]">去挑一份今天的甜吧。</p><button onClick={() => { setCartOpen(false); document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" }); }} className="mt-6 rounded-full bg-[#293d2f] px-5 py-3 text-xs font-semibold text-white">去逛逛甜點</button></div> : <div className="space-y-5">{cart.map((item) => <div key={item.id} className="flex gap-4 border-b border-[#e4e0d8] pb-5"><img src={item.image} alt="" className="h-20 w-20 rounded-2xl object-cover" /><div className="min-w-0 flex-1"><div className="flex justify-between gap-3"><div><p className="font-serif text-lg text-[#293d2f]">{item.name}</p><p className="mt-1 text-xs text-[#8b958b]">{formatPrice(item.price)}</p></div><button onClick={() => setCart((current) => current.filter((cartItem) => cartItem.id !== item.id))} className="text-[#a6afa6] hover:text-[#cf6c61]"><Trash2 className="h-4 w-4" /></button></div><div className="mt-3 flex items-center gap-2"><button onClick={() => updateQuantity(item.id, -1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#d8e0d5] text-[#617260]"><Minus className="h-3 w-3" /></button><span className="w-5 text-center text-sm font-semibold">{item.quantity}</span><button onClick={() => updateQuantity(item.id, 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#d8e0d5] text-[#617260]"><Plus className="h-3 w-3" /></button></div></div></div>)}</div>}</div>
        <div className="border-t border-[#e2ded5] bg-white/45 px-6 py-5"><div className="space-y-2 text-sm text-[#7f8a80]"><div className="flex justify-between"><span>小計</span><span>{formatPrice(subtotal)}</span></div><div className="flex justify-between"><span>冷藏配送</span><span>{shipping === 0 ? "免費" : formatPrice(shipping)}</span></div><div className="mt-3 flex justify-between border-t border-[#e2ded5] pt-3 text-base font-bold text-[#293d2f]"><span>總計</span><span>{formatPrice(subtotal + shipping)}</span></div></div>{cart.length > 0 && checkoutError && !confirmOpen && <p className="mt-4 text-xs text-[#b0564a]">{checkoutError}</p>}<button disabled={!cart.length} onClick={handleGoCheckout} className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[#293d2f] text-sm font-semibold text-white transition hover:bg-[#3d5944] disabled:cursor-not-allowed disabled:opacity-40">前往結帳 <ArrowRight className="ml-2 h-4 w-4" /></button></div>
      </aside>

      {confirmOpen && <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[#162019]/40 px-5 backdrop-blur-sm" onClick={() => !submitting && setConfirmOpen(false)}><div className="lumiere-modal max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[2rem] bg-[#f8f5ef] p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Order confirmation</p><h2 className="mt-1 font-serif text-3xl text-[#293d2f]">訂購確認</h2></div><button aria-label="關閉訂購確認" disabled={submitting} onClick={() => setConfirmOpen(false)} className="text-[#8d988f] disabled:opacity-40"><X className="h-5 w-5" /></button></div><div className="mt-6 space-y-3">{cart.map((item) => <div key={item.id} className="flex items-center gap-3"><img src={item.image} alt="" className="h-12 w-12 rounded-xl object-cover" /><div className="min-w-0 flex-1"><p className="truncate font-serif text-base text-[#293d2f]">{item.name}</p><p className="text-xs text-[#8b958b]">{formatPrice(item.price)} × {item.quantity}</p></div><span className="text-sm font-semibold text-[#334638]">{formatPrice(item.price * item.quantity)}</span></div>)}</div><div className="mt-6 space-y-2 border-t border-[#e2ded5] pt-4 text-sm text-[#7f8a80]"><div className="flex justify-between"><span>小計</span><span>{formatPrice(subtotal)}</span></div><div className="flex justify-between"><span>冷藏配送</span><span>{shipping === 0 ? "免費" : formatPrice(shipping)}</span></div><div className="flex justify-between border-t border-[#e2ded5] pt-3 text-base font-bold text-[#293d2f]"><span>總計</span><span>{formatPrice(subtotal + shipping)}</span></div></div><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="訂購人姓名" className="mt-6 h-11 rounded-xl border-[#dedbd2] bg-white" /><Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="手機（09xxxxxxxx）" inputMode="tel" className="mt-3 h-11 rounded-xl border-[#dedbd2] bg-white" />{checkoutError && <p className="mt-3 text-xs text-[#b0564a]">{checkoutError}</p>}<button disabled={submitting || !cart.length} onClick={handleCheckout} className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[#293d2f] text-sm font-semibold text-white transition hover:bg-[#3d5944] disabled:cursor-not-allowed disabled:opacity-40">{submitting ? "送出中…" : "確認送出訂單"}</button><button disabled={submitting} onClick={() => { setConfirmOpen(false); setCartOpen(true); }} className="mt-3 h-11 w-full rounded-full border border-[#dedbd2] bg-white/60 text-sm font-semibold text-[#526057] transition hover:bg-white disabled:opacity-40">返回購物車</button></div></div>}

      {loginOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#162019]/40 px-5 backdrop-blur-sm" onClick={() => setLoginOpen(false)}><div className="lumiere-modal w-full max-w-sm rounded-[2rem] bg-[#f8f5ef] p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Welcome back</p><h2 className="mt-1 font-serif text-3xl text-[#293d2f]">歡迎回來</h2></div><button onClick={() => setLoginOpen(false)} className="text-[#8d988f]"><X className="h-5 w-5" /></button></div><p className="mt-3 text-sm leading-6 text-[#7c877d]">登入後可以查看訂單、收藏喜歡的甜點。</p><Input value={authName} onChange={(e) => setAuthName(e.target.value)} className="mt-7 h-11 rounded-xl border-[#dedbd2] bg-white" placeholder="帳號" /><Input value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} className="mt-3 h-11 rounded-xl border-[#dedbd2] bg-white" type="password" placeholder="密碼" />{authError && <p className="mt-3 text-xs text-[#b0564a]">{authError}</p>}<button onClick={handleAuth} className="mt-5 h-11 w-full rounded-full bg-[#293d2f] text-sm font-semibold text-white">{authMode === "login" ? "登入" : "註冊"}</button><p className="mt-4 text-center text-xs text-[#929b92]">{authMode === "login" ? "還沒有帳號？" : "已經有帳號？"} <button onClick={() => setAuthMode(authMode === "login" ? "register" : "login")} className="font-semibold text-[#668063]">{authMode === "login" ? "立即註冊" : "前往登入"}</button></p></div></div>}

      {previewProduct && <div className="fixed inset-0 z-[58] flex items-center justify-center bg-[#162019]/45 px-5 backdrop-blur-sm" onClick={() => setPreviewProduct(null)}><div className="lumiere-modal grid max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2rem] bg-[#f8f5ef] shadow-2xl sm:grid-cols-2" onClick={(event) => event.stopPropagation()}><div className="relative min-h-72"><img src={previewProduct.image} alt={previewProduct.name} className="absolute inset-0 h-full w-full object-cover" /><span className="absolute left-4 top-4 rounded-full bg-white/80 px-3 py-1 text-[10px] font-bold text-[#526b52] backdrop-blur">{previewProduct.tag ?? "Handmade today"}</span></div><div className="p-7 sm:p-9"><div className="flex justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">A closer look</p><h2 className="mt-2 font-serif text-3xl text-[#293d2f]">{previewProduct.name}</h2><p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a0a79f]">{previewProduct.english}</p></div><button aria-label="關閉快速預覽" onClick={() => setPreviewProduct(null)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e2ded5] text-[#718074] hover:bg-white"><X className="h-4 w-4" /></button></div><div className="mt-7 flex items-center gap-2 text-sm text-[#8a755e]"><Star className="h-4 w-4 fill-[#dca354] text-[#dca354]" />{previewProduct.rating} <span className="text-[#c1b9ae]">·</span> 庫存 {previewProduct.stock}</div><p className="mt-5 text-sm leading-7 text-[#6d776e]">{previewProduct.description} 每一份甜點都在出貨前完成最後裝飾，冷藏保存，讓你打開盒子的那一刻剛剛好。</p><div className="mt-8 flex items-center justify-between"><span className="font-semibold text-[#334638]">{formatPrice(previewProduct.price)}</span><button disabled={previewProduct.stock <= 0} onClick={() => { addToCart(previewProduct); setPreviewProduct(null); setCartOpen(true); }} className="rounded-full bg-[#293d2f] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#3d5944] disabled:cursor-not-allowed disabled:opacity-40">{previewProduct.stock <= 0 ? "已售完" : "加入購物車"} <Plus className="ml-1 inline h-3.5 w-3.5" /></button></div></div></div></div>}

      {toast && <div role="status" className="lumiere-toast fixed bottom-6 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#293d2f] px-5 py-3 text-xs font-semibold text-white shadow-xl"><Flame className="h-4 w-4 text-[#f4c8bc]" />{toast}</div>}

      {ordered && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#162019]/40 px-5 backdrop-blur-sm"><div className="w-full max-w-sm rounded-[2rem] bg-[#f8f5ef] p-8 text-center shadow-2xl"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#e6efe2] text-[#63805f]"><Check className="h-7 w-7" /></div><p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Order received</p><h2 className="mt-2 font-serif text-3xl text-[#293d2f]">謝謝你的訂購</h2><p className="mt-3 text-sm leading-6 text-[#7c877d]">{orderId ? `訂單編號 #${orderId} 已成立，我們會盡快為你準備。` : "訂單已成立，我們會盡快為你準備。"}</p><button onClick={() => { setOrdered(false); setCartOpen(false); }} className="mt-6 h-11 w-full rounded-full bg-[#293d2f] text-sm font-semibold text-white">回到甜點櫥窗</button></div></div>}
    </div>
  );
}

// ===== 管理者介面（ADMIN / STAFF）=====

// 選圖後縮到最長邊 800px、JPEG 0.8，轉 data URL 存入 imageUrl
function fileToResizedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("圖片處理失敗"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("圖片讀取失敗")); };
    img.src = url;
  });
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "操作失敗");

function AdminPanel({ role, onClose, onDessertsChanged }: { role: string; onClose: () => void; onDessertsChanged: () => void }) {
  const isAdmin = role === "ADMIN";
  const [tab, setTab] = useState<"desserts" | "orders" | "staff">("desserts");
  const [desserts, setDesserts] = useState<Dessert[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // 新增/修改表單（editingId 為 null = 新增）
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formName, setFormName] = useState("");
  const [formPrice, setFormPrice] = useState("");
  const [formStock, setFormStock] = useState("");
  const [formEnabled, setFormEnabled] = useState(true);
  const [formImage, setFormImage] = useState<string | null>(null);
  const [formDescription, setFormDescription] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");

  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [resetSequence, setResetSequence] = useState(false);
  const [staffName, setStaffName] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  // 頁面內確認彈窗（不用原生 window.confirm，避免被瀏覽器自動取消）
  const [confirmState, setConfirmState] = useState<{ message: string; action: () => Promise<void> } | null>(null);
  const askConfirm = (message: string, action: () => Promise<void>) => setConfirmState({ message, action });

  const refreshDesserts = async () => {
    const list = await fetchDesserts();
    setDesserts(list.filter((d) => !d.deleted).sort((a, b) => a.id - b.id));
  };
  const refreshOrders = async () => setOrders(await fetchAllOrders());

  useEffect(() => {
    refreshDesserts().catch((e) => setError(errMsg(e)));
    refreshOrders().catch((e) => setError(errMsg(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (fn: () => Promise<void>, okText: string) => {
    setBusy(true); setError(""); setNotice("");
    try {
      await fn();
      setNotice(okText);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const resetForm = () => {
    setEditingId(null); setFormName(""); setFormPrice(""); setFormStock("");
    setFormEnabled(true); setFormImage(null); setImageUrlInput(""); setFormDescription("");
  };

  const startEdit = (d: Dessert) => {
    setEditingId(d.id); setFormName(d.name); setFormPrice(String(d.price));
    setFormStock(String(d.stock)); setFormEnabled(d.enabled !== false);
    setFormImage(d.imageUrl ?? null); setImageUrlInput(""); setFormDescription(d.description ?? "");
    setError(""); setNotice("");
  };

  const handlePickImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      setFormImage(await fileToResizedDataUrl(file));
      setImageUrlInput("");
    } catch (e) { setError(errMsg(e)); }
  };

  const submitDessert = () => run(async () => {
    const price = Number(formPrice);
    const stock = Number(formStock);
    if (!formName.trim()) throw new Error("請填寫甜點名稱");
    if (!(price > 0)) throw new Error("價格必須大於 0");
    if (!Number.isInteger(stock) || stock < 0) throw new Error("庫存需為 0 以上的整數");
    const imageUrl = imageUrlInput.trim() ? imageUrlInput.trim() : formImage;
    const payload = { name: formName.trim(), price, stock, enabled: formEnabled, imageUrl, description: formDescription.trim() ? formDescription.trim() : null };
    if (editingId === null) await createDessert(payload);
    else await updateDessert(editingId, payload);
    resetForm();
    await refreshDesserts();
    onDessertsChanged();
  }, editingId === null ? "甜點已新增" : "甜點已更新");

  const afterDessertChange = async () => { await refreshDesserts(); onDessertsChanged(); };

  const tabs: { key: typeof tab; label: string }[] = [
    { key: "desserts", label: "甜點管理" },
    { key: "orders", label: "訂單管理" },
    ...(isAdmin ? [{ key: "staff" as const, label: "員工帳號" }] : []),
  ];

  const inputCls = "h-10 rounded-xl border-[#dedbd2] bg-white text-sm";
  const btnDark = "rounded-full bg-[#293d2f] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#3d5944] disabled:opacity-40";
  const btnLight = "rounded-full border border-[#dedbd2] bg-white px-3 py-1.5 text-xs font-semibold text-[#526057] transition hover:bg-[#eef3ea] disabled:opacity-40";
  const btnDanger = "rounded-full border border-[#e0b8b0] bg-white px-3 py-1.5 text-xs font-semibold text-[#b0564a] transition hover:bg-[#fbf0ee] disabled:opacity-40";

  return (
    <div className="fixed inset-0 z-[65] overflow-y-auto bg-[#f8f5ef]">
      <div className="mx-auto w-full max-w-7xl px-5 py-6 lg:px-10">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9aa49b]">Admin · {role}</p>
            <h2 className="mt-1 font-serif text-3xl text-[#293d2f]">管理者介面</h2>
          </div>
          <button aria-label="關閉管理介面" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e2ded5] text-[#718074] hover:bg-white"><X className="h-4 w-4" /></button>
        </div>

        <div className="mt-5 flex gap-1 rounded-full bg-white/70 p-1 sm:inline-flex">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => { setTab(t.key); setError(""); setNotice(""); }} className={`flex-1 whitespace-nowrap rounded-full px-5 py-2 text-xs font-bold transition sm:flex-none ${tab === t.key ? "bg-[#293d2f] text-white" : "text-[#7d877e] hover:bg-[#edf1ea]"}`}>{t.label}</button>
          ))}
        </div>

        {error && <p className="mt-4 rounded-2xl border border-[#e0b8b0] bg-[#fbf0ee] px-4 py-3 text-sm text-[#b0564a]">{error}</p>}
        {notice && <p className="mt-4 rounded-2xl border border-[#c4d8bf] bg-[#eef5ea] px-4 py-3 text-sm text-[#4c6b4a]">{notice}</p>}

        {tab === "desserts" && (
          <div className="mt-6 grid gap-6 lg:grid-cols-[380px_1fr]">
            <section className="h-fit rounded-3xl border border-[#e2ded5] bg-white/70 p-5">
              <h3 className="font-serif text-xl text-[#293d2f]">{editingId === null ? "新增甜點" : `修改甜點（${formName}）`}</h3>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#7d877e]">名稱{editingId !== null && "（建立後不可修改）"}</label>
                  <Input value={formName} disabled={editingId !== null} onChange={(e) => setFormName(e.target.value)} placeholder="甜點名稱" className={inputCls} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#7d877e]">價格（NT$）</label>
                    <Input value={formPrice} onChange={(e) => setFormPrice(e.target.value)} inputMode="decimal" placeholder="180" className={inputCls} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#7d877e]">庫存</label>
                    <Input value={formStock} onChange={(e) => setFormStock(e.target.value)} inputMode="numeric" placeholder="20" className={inputCls} />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-[#526057]">
                  <input type="checkbox" checked={formEnabled} onChange={(e) => setFormEnabled(e.target.checked)} className="h-4 w-4 accent-[#293d2f]" />上架販售
                </label>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#7d877e]">描述</label>
                  <textarea value={formDescription} onChange={(e) => setFormDescription(e.target.value)} placeholder="甜點描述（顯示於首頁卡片）" maxLength={500} rows={3} className="w-full rounded-xl border border-[#dedbd2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9cad96]" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#7d877e]">甜點圖片</label>
                  {(formImage || imageUrlInput.trim()) && (
                    <div className="mb-2 flex items-start gap-3">
                      <img src={imageUrlInput.trim() || formImage || ""} alt="圖片預覽" className="h-24 w-24 rounded-2xl object-cover" />
                      <button type="button" className={btnLight} onClick={() => { setFormImage(null); setImageUrlInput(""); }}>移除圖片</button>
                    </div>
                  )}
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#c9d4c5] bg-[#f4f8f1] px-4 py-3 text-xs font-semibold text-[#526b52] transition hover:bg-[#e9f2e4]">
                    <ImagePlus className="h-4 w-4" />上傳圖片（自動縮圖）
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { void handlePickImage(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  <Input value={imageUrlInput} onChange={(e) => setImageUrlInput(e.target.value)} placeholder="或貼上圖片網址 https://…" className={`${inputCls} mt-2`} />
                </div>
                <div className="flex gap-2 pt-1">
                  <button disabled={busy} onClick={submitDessert} className={`${btnDark} flex-1 py-2.5`}>{busy ? "處理中…" : editingId === null ? "新增甜點" : "儲存修改"}</button>
                  {editingId !== null && <button disabled={busy} onClick={resetForm} className={btnLight}>取消</button>}
                </div>
              </div>

              {isAdmin && (
                <div className="mt-6 border-t border-[#e2ded5] pt-5">
                  <h4 className="text-sm font-bold text-[#293d2f]">CSV 批次匯入</h4>
                  <p className="mt-1 text-xs leading-5 text-[#7d877e]">欄位：name,price,stock,enabled（第一列標題）</p>
                  <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#c9d4c5] bg-[#f4f8f1] px-4 py-3 text-xs font-semibold text-[#526b52] transition hover:bg-[#e9f2e4]">
                    <Upload className="h-4 w-4" />選擇 CSV 檔案匯入
                    <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      void run(async () => {
                        const result = await importDessertsCsv(file);
                        await afterDessertChange();
                        const detail = result?.message ?? result?.data?.message;
                        if (detail) setNotice(`CSV 匯入完成：${detail}`);
                      }, "CSV 匯入完成");
                    }} />
                  </label>
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-[#e2ded5] bg-white/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-serif text-xl text-[#293d2f]">甜點列表（{desserts.length}）</h3>
                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-[#526057]">
                      <input type="checkbox" checked={resetSequence} onChange={(e) => setResetSequence(e.target.checked)} className="h-3.5 w-3.5 accent-[#293d2f]" />實體刪除後重置編號
                    </label>
                    <button disabled={busy || checkedIds.length === 0} className={btnDanger} onClick={() => {
                      askConfirm(`確定實體刪除勾選的 ${checkedIds.length} 筆甜點？此操作不可復原。`, () => run(async () => {
                        const result = await purgeAllDesserts(checkedIds, resetSequence);
                        setCheckedIds([]);
                        await afterDessertChange();
                        if (result && result.success === false) throw new Error(`部分刪除失敗：成功 ${result.successCount ?? 0} 筆、失敗 ${result.failedCount ?? 0} 筆`);
                      }, "勾選甜點已實體刪除"));
                    }}>實體刪除勾選（{checkedIds.length}）</button>
                    <button disabled={busy || desserts.length === 0} className={btnDanger} onClick={() => {
                      askConfirm("確定軟刪除全部甜點？首頁將無甜點可販售。", () => run(async () => { await deleteAllDesserts(); setCheckedIds([]); await afterDessertChange(); }, "全部甜點已軟刪除"));
                    }}>軟刪除全部</button>
                  </div>
                )}
              </div>
              <div className="mt-4 divide-y divide-[#e8e3d9]">
                {desserts.length === 0 && <p className="py-10 text-center text-sm text-[#7d877e]">目前沒有甜點</p>}
                {desserts.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center gap-3 py-3">
                    {isAdmin && (
                      <input type="checkbox" checked={checkedIds.includes(d.id)} onChange={(e) => setCheckedIds((cur) => e.target.checked ? [...cur, d.id] : cur.filter((id) => id !== d.id))} className="h-4 w-4 accent-[#293d2f]" />
                    )}
                    {d.imageUrl
                      ? <img src={d.imageUrl} alt={d.name} className="h-14 w-14 rounded-xl object-cover" />
                      : <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#e9e2d6] text-[#a0a79f]"><ImagePlus className="h-5 w-5" /></span>}
                    <div className="min-w-0 flex-1">
                      <p className="font-serif text-base text-[#293d2f]">{d.name} <span className="font-sans text-xs text-[#9aa49b]">#{d.id}</span></p>
                      <p className="mt-0.5 text-xs text-[#7d877e]">{formatPrice(Number(d.price))}｜庫存 {d.stock}｜{d.enabled !== false ? "上架中" : "已下架"}</p>
                      {d.description?.trim() && <p className="mt-0.5 text-xs leading-5 text-[#9aa49b]">{d.description}</p>}
                    </div>
                    <div className="flex gap-2">
                      <button disabled={busy} className={btnLight} onClick={() => startEdit(d)}><span className="flex items-center gap-1"><Pencil className="h-3 w-3" />修改</span></button>
                      <button disabled={busy} className={btnLight} onClick={() => {
                        askConfirm(`確定軟刪除「${d.name}」？`, () => run(async () => { await deleteDessert(d.id); await afterDessertChange(); }, `「${d.name}」已軟刪除`));
                      }}>軟刪除</button>
                      {isAdmin && (
                        <button disabled={busy} className={btnDanger} onClick={() => {
                          askConfirm(`確定實體刪除「${d.name}」？此操作不可復原。`, () => run(async () => { await purgeDessert(d.id); await afterDessertChange(); }, `「${d.name}」已實體刪除`));
                        }}>實體刪除</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === "orders" && (
          <section className="mt-6 rounded-3xl border border-[#e2ded5] bg-white/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-serif text-xl text-[#293d2f]">訂單列表（{orders.length}）</h3>
              {isAdmin && (
                <button disabled={busy || orders.length === 0} className={btnDanger} onClick={() => {
                  askConfirm("確定軟刪除全部訂單？", () => run(async () => { await deleteAllOrders(); await refreshOrders(); }, "全部訂單已軟刪除"));
                }}>軟刪除全部訂單</button>
              )}
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {orders.length === 0 && <p className="py-10 text-center text-sm text-[#7d877e] md:col-span-2 xl:col-span-3">目前沒有訂單</p>}
              {orders.map((o) => (
                <article key={o.id} className="rounded-2xl border border-[#e8e3d9] bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-serif text-lg text-[#293d2f]">訂單 #{o.id}</p>
                    <span className="text-sm font-bold text-[#334638]">{o.totalAmount != null ? formatPrice(Number(o.totalAmount)) : "—"}</span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-[#7d877e]">
                    {o.customerName ?? "—"}｜{o.phone ?? "—"}{o.lineId ? `｜LINE：${o.lineId}` : ""}<br />
                    {(o.orderTime ?? o.createdAt) ? new Date(o.orderTime ?? o.createdAt ?? "").toLocaleString("zh-TW") : ""}
                  </p>
                  <ul className="mt-3 space-y-1 border-t border-[#e8e3d9] pt-3 text-xs text-[#526057]">
                    {(o.items ?? []).map((item, i) => (
                      <li key={i} className="flex justify-between gap-2">
                        <span>{item.dessertName ?? item.name ?? `甜點 #${item.dessertId ?? "?"}`} × {item.quantity}</span>
                        <span>{(item.unitPrice ?? item.price) != null ? formatPrice(Number(item.unitPrice ?? item.price)) : ""}</span>
                      </li>
                    ))}
                    {(o.items ?? []).length === 0 && <li className="text-[#9aa49b]">（無明細）</li>}
                  </ul>
                  <div className="mt-4 flex gap-2">
                    <button disabled={busy} className={btnLight} onClick={() => {
                      askConfirm(`確定軟刪除訂單 #${o.id}？`, () => run(async () => { await deleteOrder(o.id); await refreshOrders(); }, `訂單 #${o.id} 已軟刪除`));
                    }}>軟刪除</button>
                    {isAdmin && (
                      <button disabled={busy} className={btnDanger} onClick={() => {
                        askConfirm(`確定實體刪除訂單 #${o.id} 及其明細？此操作不可復原。`, () => run(async () => { await purgeOrder(o.id); await refreshOrders(); }, `訂單 #${o.id} 已實體刪除`));
                      }}>實體刪除</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === "staff" && isAdmin && (
          <section className="mt-6 max-w-md rounded-3xl border border-[#e2ded5] bg-white/70 p-5">
            <h3 className="font-serif text-xl text-[#293d2f]">建立員工帳號（STAFF）</h3>
            <div className="mt-4 space-y-3">
              <Input value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="員工帳號" className={inputCls} />
              <Input value={staffPassword} onChange={(e) => setStaffPassword(e.target.value)} type="password" placeholder="員工密碼" className={inputCls} />
              <button disabled={busy} className={`${btnDark} w-full py-2.5`} onClick={() => {
                if (!staffName.trim() || !staffPassword) { setError("請填寫員工帳號與密碼"); return; }
                void run(async () => {
                  await createStaff(staffName.trim(), staffPassword);
                  setStaffName(""); setStaffPassword("");
                }, "員工帳號已建立");
              }}>{busy ? "建立中…" : "建立員工帳號"}</button>
            </div>
          </section>
        )}
      </div>

      {confirmState && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#162019]/40 px-5 backdrop-blur-sm" onClick={() => !busy && setConfirmState(null)}>
          <div className="w-full max-w-sm rounded-[2rem] bg-[#f8f5ef] p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b0564a]">Confirm</p>
            <h3 className="mt-1 font-serif text-2xl text-[#293d2f]">確定要執行嗎？</h3>
            <p className="mt-3 text-sm leading-6 text-[#526057]">{confirmState.message}</p>
            <div className="mt-6 flex gap-3">
              <button disabled={busy} onClick={() => setConfirmState(null)} className="h-11 flex-1 rounded-full border border-[#dedbd2] bg-white/60 text-sm font-semibold text-[#526057] transition hover:bg-white disabled:opacity-40">取消</button>
              <button disabled={busy} onClick={async () => { const action = confirmState.action; setConfirmState(null); await action(); }} className="h-11 flex-1 rounded-full bg-[#b0564a] text-sm font-semibold text-white transition hover:bg-[#9c4a3f] disabled:opacity-40">{busy ? "處理中…" : "確定"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
