import { useState, useEffect, useCallback } from "react";
import {
  ShoppingCart, Plus, Minus, ArrowLeft, Check, Clock,
  Banknote, QrCode, X, Loader2, CheckCircle2, Trash2, Bell
} from "lucide-react";
import { supabase } from "./supabaseClient";

// ---------------------------------------------------------------------------
// Bàn (giữ cố định trong code) — menu giờ được quản lý bởi chủ tiệm qua
// Supabase, không còn hardcode ở đây nữa.
// ---------------------------------------------------------------------------
const TABLES = [
  { id: "ban-1", label: "Bàn 1" },
  { id: "ban-2", label: "Bàn 2" },
];

// ---------------------------------------------------------------------------
// Bộ giao diện (theme) — chủ tiệm chọn trong app Chủ tiệm, áp dụng qua biến CSS
// ---------------------------------------------------------------------------
const THEMES = {
  diu_nhe: { label: "Dịu nhẹ", soft: "#F3EEDF", card: "#FFFDF7", ink: "#1F1B16", muted: "#8A7F68", accent: "#E3A438", border: "#EAE2CC", glow1: "rgba(227,164,56,0.25)", glow2: "rgba(63,125,92,0.15)" },
  co_dien: { label: "Cổ điển", soft: "#EDE1C9", card: "#FBF4E6", ink: "#3B2A1A", muted: "#8C6F4E", accent: "#9C3B2E", border: "#DCC9A3", glow1: "rgba(156,59,46,0.18)", glow2: "rgba(140,111,78,0.15)" },
  sang_trong: { label: "Sang trọng", soft: "#EDEAE2", card: "#FAF9F5", ink: "#201D18", muted: "#746B5C", accent: "#B8902E", border: "#DAD3C2", glow1: "rgba(184,144,46,0.18)", glow2: "rgba(32,29,24,0.06)" },
  tuoi_moi: { label: "Tươi mới", soft: "#EAF1EC", card: "#F8FBF9", ink: "#1E2A22", muted: "#6E8377", accent: "#3F7D5C", border: "#D6E3DA", glow1: "rgba(63,125,92,0.18)", glow2: "rgba(110,131,119,0.12)" },
  den_trang: { label: "Đen trắng", soft: "#F2F2F2", card: "#FFFFFF", ink: "#111111", muted: "#6B6B6B", accent: "#7A7A7A", border: "#DADADA", glow1: "rgba(0,0,0,0.05)", glow2: "rgba(0,0,0,0.03)" },
};
function themeVars(key) {
  const t = THEMES[key] || THEMES.diu_nhe;
  return { "--qr-soft": t.soft, "--qr-card": t.card, "--qr-ink": t.ink, "--qr-muted": t.muted, "--qr-accent": t.accent, "--qr-border": t.border, "--qr-glow1": t.glow1, "--qr-glow2": t.glow2 };
}

const money = (n) => n.toLocaleString("vi-VN") + "đ";

const STATUS_META = {
  moi: { label: "Mới nhận", color: "#B33A3A", bg: "#FBEAE8" },
  dang_lam: { label: "Đang chế biến", color: "#B7791F", bg: "#FCF1DC" },
  hoan_thanh: { label: "Sẵn sàng phục vụ", color: "#3F7D5C", bg: "#E7F1EB" },
  da_phuc_vu: { label: "Đã phục vụ", color: "#4A6FA5", bg: "#E9EFF7" },
};

// ---------------------------------------------------------------------------
// Supabase helpers
// ---------------------------------------------------------------------------
function rowToMenuItem(r) {
  return { id: r.id, cat: r.category, name: r.name, price: r.price, image: r.image_url };
}
async function loadMenu() {
  const { data, error } = await supabase.from("menu_items").select("*").eq("active", true).order("sort_order", { ascending: true });
  if (error) { console.error(error.message); return []; }
  return (data || []).map(rowToMenuItem);
}
function rowToOrder(r) {
  return { id: r.id, tableId: r.table_id, table: r.table_label, items: r.items, total: r.total, status: r.status, createdAt: Number(r.created_at) };
}
function orderToRow(o) {
  return { id: o.id, table_id: o.tableId, table_label: o.table, items: o.items, total: o.total, status: o.status, created_at: o.createdAt };
}
function rowToCheckout(r) {
  return { id: r.id, tableId: r.table_id, table: r.table_label, amount: r.amount, method: r.method, status: r.status, createdAt: Number(r.created_at) };
}
function checkoutToRow(c) {
  return { id: c.id, table_id: c.tableId, table_label: c.table, amount: c.amount, method: c.method, status: c.status, created_at: c.createdAt };
}
async function loadOrdersByTable(tableId) {
  const { data, error } = await supabase.from("orders").select("*").eq("table_id", tableId).order("created_at", { ascending: true });
  if (error) { console.error(error.message); return []; }
  return (data || []).map(rowToOrder);
}
async function loadLatestCheckout(tableId) {
  const { data, error } = await supabase.from("checkouts").select("*").eq("table_id", tableId).order("created_at", { ascending: false }).limit(1);
  if (error) { console.error(error.message); return null; }
  return data && data[0] ? rowToCheckout(data[0]) : null;
}
async function insertOrder(order) {
  const { error } = await supabase.from("orders").insert(orderToRow(order));
  if (error) console.error(error.message);
}
async function insertCheckout(co) {
  const { error } = await supabase.from("checkouts").insert(checkoutToRow(co));
  if (error) console.error(error.message);
}

async function loadPaymentSettings() {
  const { data, error } = await supabase.from("settings").select("*");
  if (error) { console.error(error.message); return {}; }
  const obj = {};
  (data || []).forEach((r) => { obj[r.key] = r.value; });
  return obj;
}
async function insertCallRequest(call) {
  const { error } = await supabase.from("calls").insert(call);
  if (error) { console.error(error.message); return false; }
  return true;
}

function vietQrUrl(bankSettings, amount, note, size = 300) {
  if (!bankSettings.bank_id || !bankSettings.account_no) return null;
  const base = `https://img.vietqr.io/image/${bankSettings.bank_id}-${bankSettings.account_no}-compact2.png`;
  const params = new URLSearchParams({ amount: String(amount), addInfo: note });
  if (bankSettings.account_name) params.set("accountName", bankSettings.account_name);
  return `${base}?${params.toString()}`;
}
function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=Fraunces:opsz,wght@9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap');
      .qr-app { font-family: 'Be Vietnam Pro', sans-serif; color: var(--qr-ink); background: var(--qr-card); }
      .qr-mono { font-family: 'IBM Plex Mono', monospace; }
      .qr-serif { font-family: 'Fraunces', serif; font-optical-sizing: auto; }
      .qr-texture {
        background-image: radial-gradient(circle at 1px 1px, rgba(31,27,22,0.05) 1px, transparent 0);
        background-size: 16px 16px;
      }
      .qr-torn {
        clip-path: polygon(0% 0%,100% 0%,100% 96%,95% 100%,90% 96%,85% 100%,80% 96%,75% 100%,
          70% 96%,65% 100%,60% 96%,55% 100%,50% 96%,45% 100%,40% 96%,35% 100%,
          30% 96%,25% 100%,20% 96%,15% 100%,10% 96%,5% 100%,0% 96%);
        padding-bottom: 18px;
      }
      .qr-fake-qr { display: grid; grid-template-columns: repeat(7,1fr); gap: 3px; width: 120px; height: 120px; padding: 8px; background: var(--qr-ink); border-radius: 8px; }
      .qr-fake-qr div { background: var(--qr-card); }
      .qr-scroll::-webkit-scrollbar { display: none; }
      .qr-scroll { -ms-overflow-style: none; scrollbar-width: none; }
      .qr-press { transition: transform .12s ease, box-shadow .12s ease; }
      .qr-press:active { transform: scale(0.97); }
      .qr-blur-bg { backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
      .qr-item-card { transition: transform .15s ease, box-shadow .15s ease, border-color .15s ease; }
      .qr-item-card:active { transform: scale(0.985); }
      @keyframes qr-pop { from { transform: scale(.9); opacity: 0 } to { transform: scale(1); opacity: 1 } }
      .qr-pop { animation: qr-pop .25s ease-out; }
      @keyframes qr-fadeup { from { transform: translateY(8px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
      .qr-fadeup { animation: qr-fadeup .35s ease-out; }
      @keyframes qr-slideup { from { transform: translateY(100%) } to { transform: translateY(0) } }
      .qr-slideup { animation: qr-slideup .28s cubic-bezier(.32,.72,0,1); }
      @keyframes qr-spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
      .qr-spin { animation: qr-spin .8s linear infinite; }
      @keyframes qr-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }
      .qr-float { animation: qr-float 4s ease-in-out infinite; }
    `}</style>
  );
}

function FakeQr({ seed = 1 }) {
  const cells = Array.from({ length: 49 }, (_, i) => ((i * 928371 + seed * 137) % 100) > 45);
  return (
    <div className="qr-fake-qr">
      {cells.map((on, i) => <div key={i} style={{ opacity: on ? 1 : 0 }} />)}
    </div>
  );
}

function StatusPill({ status }) {
  const m = STATUS_META[status];
  return (
    <span className="qr-mono" style={{ background: m.bg, color: m.color, fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, letterSpacing: 0.3, textTransform: "uppercase", whiteSpace: "nowrap" }}>
      {m.label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------
function CallStaffButton({ table }) {
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const call = async () => {
    if (state !== "idle") return;
    setState("sending");
    const ok = await insertCallRequest({ id: `${table.id}-${Date.now()}`, table_id: table.id, table_label: table.label, status: "moi", created_at: Date.now() });
    if (ok) {
      setState("sent");
      setTimeout(() => setState("idle"), 60000);
    } else {
      setState("error");
      setTimeout(() => setState("idle"), 4000);
    }
  };
  return (
    <button
      onClick={call}
      disabled={state === "sending" || state === "sent"}
      style={{
        position: "fixed", right: 16, bottom: 88, zIndex: 8,
        display: "flex", alignItems: "center", gap: 7,
        background: state === "sent" ? "#3F7D5C" : state === "error" ? "#B33A3A" : "var(--qr-card)",
        color: state === "sent" || state === "error" ? "#FFF" : "var(--qr-ink)",
        border: "1px solid " + (state === "sent" ? "#3F7D5C" : state === "error" ? "#B33A3A" : "var(--qr-border)"),
        borderRadius: 999, padding: "10px 16px", fontWeight: 700, fontSize: 13,
        boxShadow: "0 4px 14px rgba(31,27,22,0.15)", cursor: state === "idle" || state === "error" ? "pointer" : "default",
      }}
    >
      {state === "sending" ? <Loader2 size={16} className="qr-spin" /> : <Bell size={16} />}
      {state === "sent" ? "Đã gọi nhân viên" : state === "sending" ? "Đang gọi..." : state === "error" ? "Gọi lỗi, bấm thử lại" : "Gọi nhân viên"}
    </button>
  );
}

function TableSelect({ onPick, shopName, logoUrl }) {
  return (
    <div className="qr-app qr-texture" style={{ minHeight: 560, padding: "36px 24px 28px", position: "relative", overflow: "hidden" }}>
      <div style={{
        position: "absolute", top: -60, right: -60, width: 200, height: 200, borderRadius: "50%",
        background: "radial-gradient(circle, var(--qr-glow1), transparent 70%)",
      }} />
      <div style={{
        position: "absolute", top: 120, left: -70, width: 180, height: 180, borderRadius: "50%",
        background: "radial-gradient(circle, var(--qr-glow2), transparent 70%)",
      }} />

      <div className="qr-fadeup" style={{ textAlign: "center", marginBottom: 34, position: "relative" }}>
        {logoUrl ? (
          <img src={logoUrl} alt={shopName || "Logo"} className="qr-float" style={{ width: 64, height: 64, borderRadius: 16, objectFit: "cover", margin: "0 auto 10px", boxShadow: "0 4px 14px rgba(31,27,22,0.15)" }} />
        ) : (
          <div className="qr-float" style={{ fontSize: 38, marginBottom: 6 }}>🍽️</div>
        )}
        {shopName && (
          <h1 className="qr-serif" style={{ fontSize: 28, fontWeight: 600, margin: "0 0 6px", color: "var(--qr-ink)" }}>{shopName}</h1>
        )}
        <div style={{ fontSize: 12.5, letterSpacing: 1.5, textTransform: "uppercase", color: "#B7791F", fontWeight: 700, marginBottom: 4 }}>Thực đơn điện tử</div>
        <p style={{ color: "var(--qr-muted)", fontSize: 13.5, maxWidth: 280, margin: "0 auto" }}>Chọn bàn của bạn để bắt đầu xem thực đơn và gọi món</p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 380, margin: "0 auto", position: "relative" }}>
        {TABLES.map((t, i) => (
          <button
            key={t.id}
            onClick={() => onPick(t)}
            className="qr-press"
            style={{
              display: "flex", alignItems: "center", gap: 16, background: "#FFFFFF", border: "1px solid var(--qr-border)",
              borderRadius: 18, padding: "16px 18px", textAlign: "left", cursor: "pointer",
              boxShadow: "0 3px 14px rgba(31,27,22,0.07)",
            }}
          >
            <div style={{
              width: 52, height: 52, borderRadius: 14, background: "var(--qr-ink)",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}>
              <span className="qr-mono" style={{ color: "var(--qr-accent)", fontSize: 20, fontWeight: 700 }}>{i + 1}</span>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>{t.label}</div>
              <div style={{ fontSize: 12.5, color: "var(--qr-muted)", marginTop: 2 }}>Chạm để xem thực đơn</div>
            </div>
            <ArrowLeft size={16} color="#C2B896" style={{ transform: "rotate(180deg)", flexShrink: 0 }} />
          </button>
        ))}
      </div>

      <div style={{ textAlign: "center", marginTop: 30, fontSize: 11.5, color: "#C2B896" }}>
        Mô phỏng quét QR trên bàn — thực tế mỗi bàn có mã QR riêng dẫn thẳng vào đây
      </div>
    </div>
  );
}

function MenuScreen({ table, menu, cats, cart, setCart, onOpenCart, onBack, shopName, logoUrl }) {
  const [cat, setCat] = useState(cats[0]);
  const [toast, setToast] = useState(null);
  const items = menu.filter((m) => m.cat === cat);
  const totalQty = Object.values(cart).reduce((a, b) => a + b.qty, 0);
  const totalPrice = Object.entries(cart).reduce((sum, [id, line]) => sum + line.qty * menu.find((m) => m.id === id).price, 0);

  const setQty = (id, qty) =>
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[id];
      else next[id] = { qty, note: next[id]?.note || "" };
      return next;
    });

  const addItem = (item) => {
    setQty(item.id, (cart[item.id]?.qty || 0) + 1);
    setToast(item.name);
    clearTimeout(addItem._t);
    addItem._t = setTimeout(() => setToast(null), 1400);
  };

  return (
    <div className="qr-app" style={{ minHeight: 500, paddingBottom: totalQty ? 92 : 20, position: "relative" }}>
      <div style={{ position: "sticky", top: 0, background: "rgba(255,253,247,0.94)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", zIndex: 5, boxShadow: "0 1px 0 var(--qr-border)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 16px 8px" }}>
          <button onClick={onBack} className="qr-press" style={{ background: "var(--qr-soft)", border: "none", borderRadius: 10, cursor: "pointer", padding: 8, display: "flex" }}><ArrowLeft size={18} color="var(--qr-ink)" /></button>
          <div>
            <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: 1.2, color: "#B7791F", fontWeight: 700 }}>Thực đơn</div>
            <div className="qr-serif" style={{ fontWeight: 600, fontSize: 19 }}>{table.label}</div>
          </div>
        </div>
        <div className="qr-scroll" style={{ display: "flex", gap: 8, padding: "8px 16px 12px", overflowX: "auto" }}>
          {cats.map((c) => {
            const count = menu.filter((m) => m.cat === c).length;
            const active = cat === c;
            return (
              <button key={c} onClick={() => setCat(c)} className="qr-mono qr-press" style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 600, border: active ? "1px solid var(--qr-ink)" : "1px solid var(--qr-border)", background: active ? "var(--qr-ink)" : "var(--qr-card)", color: active ? "var(--qr-card)" : "var(--qr-ink)", cursor: "pointer", flexShrink: 0 }}>
                {c}
                <span style={{ opacity: 0.6, fontSize: 11 }}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
        {items.length === 0 && (
          <div style={{ color: "var(--qr-muted)", padding: "40px 0", textAlign: "center", fontSize: 14 }}>
            <div style={{ fontSize: 30, marginBottom: 8 }}>🍽️</div>
            Chưa có món trong danh mục này.
          </div>
        )}
        {items.map((item, idx) => {
          const qty = cart[item.id]?.qty || 0;
          return (
            <div key={item.id} className="qr-item-card qr-fadeup" style={{ animationDelay: `${idx * 25}ms`, display: "flex", alignItems: "center", gap: 12, background: "var(--qr-card)", border: qty > 0 ? "1.5px solid var(--qr-accent)" : "1px solid var(--qr-border)", borderRadius: 16, padding: 12, boxShadow: qty > 0 ? "0 3px 12px var(--qr-glow1)" : "0 1px 4px rgba(31,27,22,0.04)" }}>
              {item.image ? (
                <img src={item.image} alt={item.name} style={{ width: 50, height: 50, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
              ) : (
                <div style={{ fontSize: 26, width: 50, height: 50, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--qr-soft)", borderRadius: 12, flexShrink: 0 }}>🍽️</div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{item.name}</div>
                <div className="qr-mono" style={{ color: "var(--qr-accent)", fontSize: 14.5, fontWeight: 800, marginTop: 3 }}>{money(item.price)}</div>
              </div>
              {qty === 0 ? (
                <button onClick={() => addItem(item)} className="qr-press" style={{ background: "var(--qr-accent)", color: "var(--qr-ink)", border: "none", borderRadius: 11, padding: "9px 15px", fontWeight: 700, fontSize: 13, cursor: "pointer", flexShrink: 0 }}>Thêm</button>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--qr-ink)", borderRadius: 11, padding: "6px 7px", flexShrink: 0 }}>
                  <button onClick={() => setQty(item.id, qty - 1)} className="qr-press" style={{ background: "none", border: "none", cursor: "pointer", padding: 4, color: "var(--qr-card)", display: "flex" }}><Minus size={15} /></button>
                  <span className="qr-mono" style={{ fontWeight: 700, width: 16, textAlign: "center", color: "var(--qr-card)" }}>{qty}</span>
                  <button onClick={() => setQty(item.id, qty + 1)} className="qr-press" style={{ background: "none", border: "none", cursor: "pointer", padding: 4, color: "var(--qr-card)", display: "flex" }}><Plus size={15} /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(shopName || logoUrl) && (
        <div style={{ textAlign: "center", padding: "26px 20px 8px", opacity: 0.85 }}>
          {logoUrl && (
            <img src={logoUrl} alt={shopName || "Logo"} style={{ width: 40, height: 40, borderRadius: 10, objectFit: "cover", margin: "0 auto 8px" }} />
          )}
          {shopName && (
            <div className="qr-serif" style={{ fontSize: 17, fontWeight: 600, color: "var(--qr-ink)" }}>{shopName}</div>
          )}
          <div className="qr-mono" style={{ fontSize: 10, color: "var(--qr-muted)", marginTop: 4, letterSpacing: 0.5 }}>
            © {new Date().getFullYear()} · Menu điện tử
          </div>
        </div>
      )}

      {toast && (
        <div className="qr-pop" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: totalQty ? 92 : 18, background: "var(--qr-ink)", color: "var(--qr-card)", padding: "9px 16px", borderRadius: 999, fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8, boxShadow: "0 6px 18px rgba(31,27,22,0.3)", zIndex: 6, whiteSpace: "nowrap" }}>
          <Check size={14} /> Đã thêm {toast}
        </div>
      )}

      {totalQty > 0 && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, maxWidth: 480, margin: "0 auto", padding: 12 }}>
          <button onClick={onOpenCart} className="qr-press" style={{ width: "100%", background: "linear-gradient(135deg, var(--qr-ink), #2E2820)", color: "var(--qr-card)", border: "none", borderRadius: 16, padding: "15px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer", boxShadow: "0 8px 22px rgba(31,27,22,0.3)" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
              <span style={{ position: "relative", display: "flex" }}>
                <ShoppingCart size={18} />
                <span className="qr-mono" style={{ position: "absolute", top: -8, right: -9, background: "var(--qr-accent)", color: "var(--qr-ink)", fontSize: 10, fontWeight: 800, borderRadius: 999, minWidth: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 3px" }}>{totalQty}</span>
              </span>
              Xem giỏ hàng
            </span>
            <span className="qr-mono" style={{ fontWeight: 700 }}>{money(totalPrice)}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function CartDrawer({ table, menu, cart, setCart, onClose, onConfirm, sending, justSent }) {
  const [noteOpenFor, setNoteOpenFor] = useState(null);
  const rows = Object.entries(cart).map(([id, line]) => ({ ...menu.find((m) => m.id === id), qty: line.qty, note: line.note || "" }));
  const total = rows.reduce((s, r) => s + r.qty * r.price, 0);

  const setQty = (id, qty) =>
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[id];
      else next[id] = { qty, note: next[id]?.note || "" };
      return next;
    });
  const setNote = (id, note) => setCart((c) => ({ ...c, [id]: { ...c[id], note } }));
  const removeItem = (id) => setCart((c) => { const next = { ...c }; delete next[id]; return next; });
  const clearAll = () => setCart({});

  if (justSent) {
    return (
      <div className="qr-blur-bg" style={{ position: "fixed", inset: 0, background: "rgba(31,27,22,0.45)", zIndex: 20, display: "flex", alignItems: "flex-end" }}>
        <div className="qr-app qr-slideup" style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "var(--qr-card)", borderRadius: "20px 20px 0 0", padding: "50px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div className="qr-pop" style={{ width: 56, height: 56, borderRadius: "50%", background: "#3F7D5C", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Check size={30} color="#FFF" />
          </div>
          <div style={{ fontWeight: 800, fontSize: 17 }}>Đã gửi bếp!</div>
          <div style={{ fontSize: 13, color: "var(--qr-muted)" }}>Nhà bếp sẽ bắt đầu chuẩn bị món ngay</div>
        </div>
      </div>
    );
  }

  return (
    <div className="qr-blur-bg" style={{ position: "fixed", inset: 0, background: "rgba(31,27,22,0.45)", zIndex: 20, display: "flex", alignItems: "flex-end" }}>
      <div className="qr-app qr-slideup" style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "var(--qr-card)", borderRadius: "20px 20px 0 0", maxHeight: "88vh", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 18px", borderBottom: "1px solid var(--qr-border)" }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>Giỏ món — {table.label}</div>
            <div style={{ fontSize: 12, color: "var(--qr-muted)" }}>{rows.length > 0 ? `${rows.reduce((s, r) => s + r.qty, 0)} món · kiểm tra trước khi gửi bếp` : "Kiểm tra trước khi gửi bếp"}</div>
          </div>
          <button onClick={onClose} style={{ background: "var(--qr-soft)", border: "none", borderRadius: 10, padding: 8, cursor: "pointer" }}><X size={18} /></button>
        </div>

        <div style={{ overflowY: "auto", padding: "6px 18px", flex: 1 }}>
          {rows.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "44px 0 30px", color: "var(--qr-muted)", gap: 8 }}>
              <div style={{ fontSize: 40 }}>🛒</div>
              <div style={{ fontWeight: 600 }}>Giỏ hàng đang trống</div>
              <div style={{ fontSize: 13 }}>Quay lại thực đơn để chọn món nhé</div>
            </div>
          ) : (
            rows.map((r) => (
              <div key={r.id} style={{ padding: "12px 0", borderBottom: "1px solid #F0EBDC" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  {r.image ? (
                    <img src={r.image} alt={r.name} style={{ width: 40, height: 40, borderRadius: 9, objectFit: "cover", flexShrink: 0 }} />
                  ) : (
                    <div style={{ fontSize: 20, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--qr-soft)", borderRadius: 9, flexShrink: 0 }}>🍽️</div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{r.name}</div>
                    <div className="qr-mono" style={{ fontSize: 12, color: "var(--qr-muted)" }}>{money(r.price)} × {r.qty} = <b style={{ color: "var(--qr-ink)" }}>{money(r.price * r.qty)}</b></div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--qr-soft)", borderRadius: 10, padding: "4px 5px" }}>
                    <button onClick={() => setQty(r.id, r.qty - 1)} style={{ background: "none", border: "none", cursor: "pointer" }}><Minus size={14} /></button>
                    <span className="qr-mono" style={{ fontWeight: 700, width: 14, textAlign: "center" }}>{r.qty}</span>
                    <button onClick={() => setQty(r.id, r.qty + 1)} style={{ background: "none", border: "none", cursor: "pointer" }}><Plus size={14} /></button>
                  </div>
                  <button onClick={() => removeItem(r.id)} title="Xoá món" style={{ background: "none", border: "none", cursor: "pointer", padding: 4, color: "#B33A3A", flexShrink: 0 }}><Trash2 size={16} /></button>
                </div>

                {r.note ? (
                  <div onClick={() => setNoteOpenFor(r.id)} style={{ marginTop: 8, marginLeft: 52, fontSize: 12, color: "#B7791F", background: "#FCF1DC", borderRadius: 8, padding: "6px 10px", cursor: "pointer" }}>
                    📝 {r.note}
                  </div>
                ) : noteOpenFor === r.id ? (
                  <input
                    autoFocus
                    placeholder="Ví dụ: ít cay, không hành..."
                    onBlur={(e) => { setNote(r.id, e.target.value.trim()); setNoteOpenFor(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
                    style={{ marginTop: 8, marginLeft: 52, width: "calc(100% - 52px)", fontSize: 12, border: "1px solid var(--qr-border)", borderRadius: 8, padding: "7px 10px" }}
                  />
                ) : (
                  <button onClick={() => setNoteOpenFor(r.id)} style={{ marginTop: 8, marginLeft: 52, background: "none", border: "none", color: "var(--qr-muted)", fontSize: 12, cursor: "pointer", padding: 0 }}>
                    + Thêm ghi chú
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div style={{ padding: 18, borderTop: "1px solid var(--qr-border)" }}>
          {rows.length > 0 && (
            <button onClick={clearAll} style={{ display: "block", margin: "0 0 12px auto", background: "none", border: "none", color: "#B33A3A", fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0 }}>
              Xoá toàn bộ giỏ hàng
            </button>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12, fontWeight: 700 }}>
            <span>Tổng cộng</span><span className="qr-mono">{money(total)}</span>
          </div>
          <button disabled={rows.length === 0 || sending} onClick={onConfirm} style={{ width: "100%", background: rows.length ? "var(--qr-ink)" : "#D8D0BB", color: "var(--qr-card)", border: "none", borderRadius: 14, padding: "14px", fontWeight: 700, fontSize: 15, cursor: rows.length ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            {sending ? <><Loader2 size={18} className="qr-spin" /> Đang gửi...</> : <>Xác nhận gọi món <Check size={18} /></>}
          </button>
        </div>
      </div>
    </div>
  );
}

function OrderTicket({ order }) {
  return (
    <div className="qr-torn qr-pop" style={{ background: "var(--qr-card)", border: "1px solid var(--qr-border)", borderRadius: "10px 10px 0 0", padding: "14px 16px 10px", boxShadow: "0 3px 10px rgba(31,27,22,0.06)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div>
          <div className="qr-mono" style={{ fontSize: 11, color: "var(--qr-muted)" }}>PHIẾU #{String(order.createdAt).slice(-5)}</div>
          <div style={{ fontWeight: 800, fontSize: 15 }}>{order.table}</div>
        </div>
        <StatusPill status={order.status} />
      </div>
      <div style={{ borderTop: "1px dashed #DED5BE", paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
        {order.items.map((it, i) => (
          <div key={i}>
            <div className="qr-mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span>{it.qty}× {it.name}</span><span>{money(it.qty * it.price)}</span>
            </div>
            {it.note && <div style={{ fontSize: 11, color: "#B7791F", marginTop: 1 }}>📝 {it.note}</div>}
          </div>
        ))}
      </div>
      <div style={{ borderTop: "1px dashed #DED5BE", marginTop: 8, paddingTop: 8, display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
        <span>Tổng</span><span className="qr-mono">{money(order.total)}</span>
      </div>
    </div>
  );
}

function TicketScreen({ table, orders, checkout, lastPaidAt, onOrderMore, onPay }) {
  const unpaidOrders = orders.filter((o) => o.createdAt > lastPaidAt);
  const total = unpaidOrders.reduce((s, o) => s + o.total, 0);
  const newestOrderAt = orders.reduce((max, o) => Math.max(max, o.createdAt), 0);
  const checkoutIsCurrent = checkout && checkout.createdAt >= newestOrderAt;
  return (
    <div className="qr-app" style={{ minHeight: 500, padding: "18px 16px 100px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 1, color: "var(--qr-muted)", fontWeight: 700 }}>{table.label}</div>
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: "4px 0" }}>Đơn của bạn</h1>
        <p style={{ fontSize: 13, color: "#6B6152" }}>Trạng thái cập nhật trực tiếp từ bếp.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {unpaidOrders.length === 0 && <div style={{ color: "var(--qr-muted)" }}>Chưa có đơn đang hoạt động.</div>}
        {[...unpaidOrders].reverse().map((o) => <OrderTicket key={o.id} order={o} />)}
      </div>

      {checkoutIsCurrent && (
        <div style={{ marginTop: 20, background: checkout.status === "da_thanh_toan" ? "#E7F1EB" : "#FCF1DC", border: "1px solid var(--qr-border)", borderRadius: 14, padding: 16 }}>
          {checkout.status === "da_thanh_toan" ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#3F7D5C", fontWeight: 700 }}><CheckCircle2 size={20} /> Đã thanh toán — cảm ơn quý khách!</div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#B7791F", fontWeight: 700 }}><Clock size={18} /> Đang chờ nhân viên xác nhận thanh toán ({checkout.method === "qr" ? "chuyển khoản QR" : "tiền mặt"})…</div>
          )}
        </div>
      )}

      <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, maxWidth: 480, margin: "0 auto", padding: 12, display: "flex", gap: 10 }}>
        <button onClick={onOrderMore} style={{ flex: 1, background: "var(--qr-card)", border: "1px solid var(--qr-ink)", color: "var(--qr-ink)", borderRadius: 14, padding: "13px", fontWeight: 700, cursor: "pointer" }}>Gọi thêm món</button>
        {!checkoutIsCurrent || checkout.status === "da_thanh_toan" ? (
          <button disabled={total <= 0} onClick={() => onPay(total)} style={{ flex: 1, background: total > 0 ? "var(--qr-ink)" : "#D8D0BB", color: "var(--qr-card)", border: "none", borderRadius: 14, padding: "13px", fontWeight: 700, cursor: total > 0 ? "pointer" : "not-allowed" }}>
            Thanh toán {total > 0 ? money(total) : ""}
          </button>
        ) : (
          <button disabled style={{ flex: 1, background: "#D8D0BB", color: "var(--qr-muted)", border: "none", borderRadius: 14, padding: "13px", fontWeight: 700 }}>Đang chờ xác nhận</button>
        )}
      </div>
    </div>
  );
}

function PayModal({ total, table, onClose, onChoose }) {
  const [picked, setPicked] = useState(null);
  const [bankSettings, setBankSettings] = useState(null);

  useEffect(() => {
    if (picked === "qr" && bankSettings === null) {
      loadPaymentSettings().then(setBankSettings);
    }
  }, [picked, bankSettings]);

  const note = `Thanh toan ${table?.label || ""}`.trim();
  const qrUrl = bankSettings ? vietQrUrl(bankSettings, total, note) : null;

  return (
    <div className="qr-blur-bg" style={{ position: "fixed", inset: 0, background: "rgba(31,27,22,0.45)", zIndex: 20, display: "flex", alignItems: "flex-end" }}>
      <div className="qr-app qr-slideup" style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "var(--qr-card)", borderRadius: "20px 20px 0 0", padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 17 }}>Chọn hình thức thanh toán</div>
          <button onClick={onClose} style={{ background: "var(--qr-soft)", border: "none", borderRadius: 10, padding: 8, cursor: "pointer" }}><X size={18} /></button>
        </div>
        <div style={{ textAlign: "center", marginBottom: 16 }}>
          <div style={{ color: "var(--qr-muted)", fontSize: 13 }}>Tổng cần thanh toán</div>
          <div className="qr-mono" style={{ fontSize: 26, fontWeight: 800 }}>{money(total)}</div>
        </div>
        {!picked ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <button onClick={() => setPicked("qr")} style={{ display: "flex", alignItems: "center", gap: 12, padding: 16, border: "1px solid var(--qr-border)", borderRadius: 14, background: "var(--qr-card)", cursor: "pointer" }}>
              <QrCode size={26} /> <div style={{ textAlign: "left" }}><div style={{ fontWeight: 700 }}>Chuyển khoản QR</div><div style={{ fontSize: 12, color: "var(--qr-muted)" }}>Quét mã bằng app ngân hàng</div></div>
            </button>
            <button onClick={() => setPicked("cash")} style={{ display: "flex", alignItems: "center", gap: 12, padding: 16, border: "1px solid var(--qr-border)", borderRadius: 14, background: "var(--qr-card)", cursor: "pointer" }}>
              <Banknote size={26} /> <div style={{ textAlign: "left" }}><div style={{ fontWeight: 700 }}>Tiền mặt</div><div style={{ fontSize: 12, color: "var(--qr-muted)" }}>Thanh toán trực tiếp cho nhân viên</div></div>
            </button>
          </div>
        ) : picked === "qr" ? (
          <div style={{ textAlign: "center" }}>
            {bankSettings === null ? (
              <div style={{ display: "flex", justifyContent: "center", padding: "30px 0" }}><Loader2 size={22} className="qr-spin" /></div>
            ) : qrUrl ? (
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
                <img src={qrUrl} alt="Mã QR chuyển khoản" style={{ width: "100%", maxWidth: 260, borderRadius: 12, border: "1px solid var(--qr-border)" }} />
              </div>
            ) : (
              <div style={{ color: "#B33A3A", fontSize: 13, background: "#FBEAE8", borderRadius: 10, padding: 14, marginBottom: 12 }}>
                Quán chưa cấu hình tài khoản nhận tiền. Vui lòng chọn tiền mặt hoặc báo nhân viên.
              </div>
            )}
            <p style={{ fontSize: 13, color: "#6B6152", marginBottom: 16 }}>Quét mã để chuyển khoản {money(total)}. Sau khi chuyển khoản, nhân viên quầy sẽ xác nhận.</p>
            <button onClick={() => onChoose("qr")} style={{ width: "100%", background: "var(--qr-ink)", color: "var(--qr-card)", border: "none", borderRadius: 14, padding: 14, fontWeight: 700, cursor: "pointer" }}>Tôi đã chuyển khoản</button>
          </div>
        ) : (
          <div style={{ textAlign: "center" }}>
            <Banknote size={40} style={{ margin: "0 auto 10px" }} />
            <p style={{ fontSize: 13, color: "#6B6152", marginBottom: 16 }}>Vui lòng chuẩn bị {money(total)} tiền mặt. Nhân viên sẽ đến thu tiền tại bàn.</p>
            <button onClick={() => onChoose("cash")} style={{ width: "100%", background: "var(--qr-ink)", color: "var(--qr-card)", border: "none", borderRadius: 14, padding: 14, fontWeight: 700, cursor: "pointer" }}>Gọi nhân viên thu tiền</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ROOT — app độc lập dành cho khách hàng (deploy riêng, gắn QR riêng mỗi bàn)
// ---------------------------------------------------------------------------
export default function App() {
  const [menu, setMenu] = useState(null); // null = đang tải
  const [appSettings, setAppSettings] = useState({});
  const [table, setTable] = useState(null);
  const [screen, setScreen] = useState("menu");
  const [cart, setCart] = useState({});
  const [showCart, setShowCart] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [sending, setSending] = useState(false);
  const [orders, setOrders] = useState([]);
  const [checkout, setCheckout] = useState(null);
  const [justSent, setJustSent] = useState(false);

  useEffect(() => {
    loadMenu().then(setMenu);
    loadPaymentSettings().then(setAppSettings);
    const params = new URLSearchParams(window.location.search);
    const tid = params.get("table");
    if (tid) {
      const known = TABLES.find((t) => t.id === tid);
      const m = tid.match(/^ban-(\d+)$/);
      if (known) setTable(known);
      else if (m) setTable({ id: tid, label: `Bàn ${m[1]}` });
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!table) return;
    setOrders(await loadOrdersByTable(table.id));
    setCheckout(await loadLatestCheckout(table.id));
  }, [table]);

  useEffect(() => {
    const shop = appSettings.shop_name;
    if (table) document.title = shop ? `${table.label} · ${shop}` : `${table.label} · Thực đơn`;
    else document.title = shop ? `${shop} · Thực đơn` : "Thực đơn điện tử";
  }, [table, appSettings.shop_name]);

  useEffect(() => {
    if (!table) return;
    refresh();
    const t = setInterval(refresh, 3500);
    return () => clearInterval(t);
  }, [table, refresh]);

  if (menu === null) {
    return (
      <div style={{ ...themeVars(appSettings.theme), background: "var(--qr-soft)", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <GlobalStyle />
        <div className="qr-app" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--qr-muted)", fontWeight: 600 }}>
          <Loader2 size={18} className="qr-spin" /> Đang tải thực đơn...
        </div>
      </div>
    );
  }

  const cats = [...new Set(menu.map((m) => m.cat))];

  if (!table) {
    return (
      <div style={{ ...themeVars(appSettings.theme), background: "var(--qr-soft)", minHeight: "100vh", padding: "16px 0 30px" }}>
        <GlobalStyle />
        <div style={{ maxWidth: 480, margin: "0 auto", background: "var(--qr-card)", borderRadius: 20, overflow: "hidden", boxShadow: "0 10px 40px rgba(31,27,22,0.08)" }}>
          <TableSelect onPick={setTable} shopName={appSettings.shop_name} logoUrl={appSettings.logo_url} />
        </div>
      </div>
    );
  }

  const lastPaidAt = checkout && checkout.status === "da_thanh_toan" ? checkout.createdAt : 0;
  const unpaidTotal = orders.filter((o) => o.createdAt > lastPaidAt).reduce((s, o) => s + o.total, 0);

  const confirmOrder = async () => {
    setSending(true);
    const items = Object.entries(cart).map(([id, line]) => {
      const m = menu.find((x) => x.id === id);
      return { name: m.name, qty: line.qty, price: m.price, note: line.note || "" };
    });
    if (appSettings.free_tea === "true" && orders.length === 0) {
      items.push({ name: "Trà đá (miễn phí)", qty: 1, price: 0, note: "" });
    }
    const total = items.reduce((s, i) => s + i.qty * i.price, 0);
    const order = { id: `${table.id}-${Date.now()}`, tableId: table.id, table: table.label, items, total, status: "moi", createdAt: Date.now() };
    await insertOrder(order);
    await refresh();
    setCart({});
    setSending(false);
    setJustSent(true);
    setTimeout(() => {
      setJustSent(false);
      setShowCart(false);
      setScreen("ticket");
    }, 900);
  };

  const choosePay = async (method) => {
    const co = { id: `${table.id}-${Date.now()}`, tableId: table.id, table: table.label, amount: unpaidTotal, method, status: "cho_xac_nhan", createdAt: Date.now() };
    await insertCheckout(co);
    setShowPay(false);
    refresh();
  };

  return (
    <div style={{ ...themeVars(appSettings.theme), background: "var(--qr-soft)", minHeight: "100vh", padding: "16px 0 30px" }}>
      <GlobalStyle />
      <div style={{ maxWidth: 480, margin: "0 auto", background: "var(--qr-card)", borderRadius: 20, overflow: "hidden", boxShadow: "0 10px 40px rgba(31,27,22,0.08)", position: "relative" }}>
        {screen === "menu" && (
          <MenuScreen table={table} menu={menu} cats={cats} cart={cart} setCart={setCart} onOpenCart={() => setShowCart(true)} onBack={() => (orders.some((o) => o.createdAt > lastPaidAt) ? setScreen("ticket") : setTable(null))} shopName={appSettings.shop_name} logoUrl={appSettings.logo_url} />
        )}
        {screen === "ticket" && (
          <TicketScreen table={table} orders={orders} checkout={checkout} lastPaidAt={lastPaidAt} onOrderMore={() => setScreen("menu")} onPay={() => setShowPay(true)} />
        )}
        {appSettings.call_staff_enabled === "true" && <CallStaffButton table={table} />}
        {showCart && <CartDrawer table={table} menu={menu} cart={cart} setCart={setCart} onClose={() => setShowCart(false)} onConfirm={confirmOrder} sending={sending} justSent={justSent} />}
        {showPay && <PayModal total={unpaidTotal} table={table} onClose={() => setShowPay(false)} onChoose={choosePay} />}
      </div>
    </div>
  );
}
