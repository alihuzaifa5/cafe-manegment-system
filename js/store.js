/* ============================================================
   Brew & Byte Cafe — Data Layer (connected)
   Reads from + writes to the backend API (api_server.py) over
   the three shared JSON files: menu_inventory / customers / sales.
   If the API is unreachable, the app transparently falls back to
   localStorage so it still works standalone.

   The global read API below is unchanged; the mutating functions
   (registerCustomer / checkoutOrder / menu CRUD / commit) are now
   async and should be awaited at their call sites.
   ============================================================ */

/* ---------- Currency (easy to switch to "PKR ") ---------- */
const CURRENCY = "$";
function money(v) { return CURRENCY + Number(v).toFixed(2); }

const TAX_RATE = 0.05;
const LOW_STOCK_THRESHOLD = 5;

/* ---------- Backend API bridge (api_server.py) ----------
   Edit these two to match how you run things.
   - API_BASE: full origin of the API server (default: port 8100)
   - API_OK:   set true after the first successful load so writes
               are pushed to the backend. When false, writes stay local. */
const API_BASE = "http://localhost:8100";
let API_OK = false;

/* ---------- Sample seed data (used only if the API is DOWN and the
   browser has no cached copy — a fully-offline demo) ---------- */
const SEED_MENU = [
  { item_id: "M101", name: "Espresso",         category: "Coffee",  price: 3.00, stock: 25 },
  { item_id: "M102", name: "Cappuccino",       category: "Coffee",  price: 4.50, stock: 20 },
  { item_id: "M103", name: "Iced Latte",       category: "Coffee",  price: 4.75, stock: 18 },
  { item_id: "M104", name: "Masala Chai",       category: "Tea",     price: 2.50, stock: 30 },
  { item_id: "M105", name: "Butter Croissant", category: "Bakery",  price: 3.25, stock: 12 },
  { item_id: "M106", name: "Club Sandwich",     category: "Snacks",  price: 6.50, stock: 10 },
  { item_id: "M107", name: "Chocolate Brownie",category: "Dessert", price: 3.75, stock: 4 },
];
const SEED_CUSTOMERS = [
  { customer_id: "C101", name: "Amina Yousaf", phone: "0300-1234567", email: "amina.yousaf@mail.com", total_orders: 0, total_spent: 0, loyalty_points: 0, joined_on: nowStamp() },
];
const SEED_SALES = [];

function round2(v) { return Math.round(v * 100) / 100; }

/* Recompute customer aggregates from sales so the UI always reflects
   real transactions (keeps totals consistent across both apps). */
function aggregateFromSales(customers, sales) {
  customers.forEach(c => { c.total_orders = 0; c.total_spent = 0; c.loyalty_points = 0; });
  sales.forEach(s => {
    const c = customers.find(x => x.customer_id === s.customer_id);
    if (!c) return;
    c.total_orders += 1;
    c.total_spent = round2(c.total_spent + s.grand_total);
    c.loyalty_points += Math.floor(s.grand_total);
  });
}

/* ---------- Persistence (localStorage is the offline fallback cache) ---------- */
const LS_KEY = "brewandbyte_db_v1";

function loadLocalDB() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* fall through to seed */ }
  const db = {
    menu: JSON.parse(JSON.stringify(SEED_MENU)),
    customers: JSON.parse(JSON.stringify(SEED_CUSTOMERS)),
    sales: JSON.parse(JSON.stringify(SEED_SALES)),
  };
  aggregateFromSales(db.customers, db.sales);
  saveDB(db);
  return db;
}

function saveDB(db) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(db)); } catch (e) {}
}

/* The three canonical collections (kept in memory; reads are synchronous) */
let DB = loadLocalDB();

/* ---------- Tolerant reader: the backend stores space-separated
   local timestamps ("2026-12-26 17:20:40"); normalize to ISO so every
   new Date() call is safe, and format new values the same way so the
   backend's own string-based "today" filters keep matching. ------- */
function normTime(t) {
  if (typeof t === "string" && t.indexOf(" ") !== -1 && t.indexOf("T") === -1) {
    return t.replace(" ", "T");
  }
  return t;
}
function nowStamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
    " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
}

/* Normalize whatever the API returns into the shapes the UI expects. */
function normalizeData(d) {
  const menu = Array.isArray(d.menu) ? d.menu.map(m => ({
    item_id: String(m.item_id), name: m.name, category: m.category,
    price: Number(m.price) || 0, stock: Number(m.stock) || 0,
  })) : [];
  const customers = Array.isArray(d.customers) ? d.customers.map(c => ({
    customer_id: String(c.customer_id), name: c.name || "Guest",
    phone: String(c.phone || ""), email: c.email || "",
    total_orders: 0, total_spent: 0, loyalty_points: 0,
    joined_on: normTime(c.joined_on) || nowStamp(),
  })) : [];
  const sales = Array.isArray(d.sales) ? d.sales.map(s => ({
    order_id: String(s.order_id),
    customer_id: (s.customer_id && s.customer_id !== "WALK-IN") ? String(s.customer_id) : null,
    customer_name: s.customer_name || "Walk-in Guest",
    customer_phone: (s.customer_phone && s.customer_phone !== "N/A") ? String(s.customer_phone) : null,
    timestamp: normTime(s.timestamp),
    items: Array.isArray(s.items) ? s.items : [],
    subtotal: Number(s.subtotal) || 0,
    discount_percent: Number(s.discount_percent) || 0,
    discount_amount: Number(s.discount_amount) || 0,
    tax_amount: Number(s.tax_amount) || 0,
    grand_total: Number(s.grand_total) || 0,
    loyalty_points_earned: Number(s.loyalty_points_earned) || 0,
  })) : [];
  aggregateFromSales(customers, sales);
  return { menu, customers, sales };
}

/* ---------- Init: load from the API, fall back to localStorage.
   `dataReady` resolves whenever the DB is usable. ---------------- */
async function initData() {
  try {
    const r = await fetch(API_BASE + "/api/data", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const payload = await r.json();
    DB = normalizeData(payload);
    API_OK = true;
    saveDB(DB); // cache the fresh data so we can work offline later
  } catch (e) {
    API_OK = false; // keep the localStorage copy already loaded into DB
  }
  return DB;
}
const dataReady = initData();

async function pushAll() {
  const body = { menu: DB.menu, customers: DB.customers, sales: DB.sales };
  const r = await fetch(API_BASE + "/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

function markOffline() {
  if (API_OK) {
    API_OK = false;
    if (typeof toast === "function") toast("Backend offline — changes saved locally only", "error");
  }
}

async function commit() {
  aggregateFromSales(DB.customers, DB.sales);
  saveDB(DB); // keep the local cache in sync even when online
  if (API_OK) {
    try { await pushAll(); } catch (e) { markOffline(); }
  }
}

async function resetDemoData() {
  try {
    API_OK = false;
    const r = await fetch(API_BASE + "/api/data", { cache: "no-store" });
    if (r.ok) {
      DB = normalizeData(await r.json());
      API_OK = true;
      saveDB(DB);
    }
  } catch (e) { /* stay local */ }
  await commit();
}

/* ---------- Billing (exact rules) ----------
   subtotal = Σ unit_price × qty
   discount_amount = subtotal × (pct/100)
   tax_amount = (subtotal − discount_amount) × 0.05
   grand_total = (subtotal − discount_amount) + tax_amount
   loyalty = floor(grand_total) for registered customers            */
function computeBill(items, discountPercent) {
  const subtotal = round2(items.reduce((s, it) => s + it.unit_price * it.quantity, 0));
  const discount_amount = round2(subtotal * (discountPercent / 100));
  const tax_amount = round2((subtotal - discount_amount) * TAX_RATE);
  const grand_total = round2((subtotal - discount_amount) + tax_amount);
  return {
    subtotal,
    discount_percent: discountPercent,
    discount_amount,
    tax_amount,
    grand_total,
    loyalty_points: Math.floor(grand_total),
  };
}

/* ---------- Promo codes (customer portal) ---------- */
const PROMO_CODES = { "CAFE10": 10, "WELCOME15": 15 };

/* ---------- IDs (max-based, so they never collide) ---------- */
function nextOrderId() {
  const n = DB.sales.reduce((m, s) => Math.max(m, parseInt(s.order_id.slice(4), 10)), 0);
  return "ORD-" + String(n + 1).padStart(4, "0");
}
function nextCustomerId() {
  const n = DB.customers.reduce((m, c) => Math.max(m, parseInt(c.customer_id.slice(1), 10)), 0);
  return "C" + String(n + 1).padStart(3, "0");
}
function nextMenuId() {
  const n = DB.menu.reduce((m, it) => Math.max(m, parseInt(it.item_id.slice(1), 10)), 0);
  return "M" + String(n + 1).padStart(3, "0");
}

/* ---------- Lookups (synchronous, against the in-memory DB) ---------- */
const menuById = id => DB.menu.find(m => m.item_id === id);
const customerByPhone = phone => DB.customers.find(c => c.phone === String(phone).trim());
const customerById = id => DB.customers.find(c => c.customer_id === id);
const lowStockItems = () => DB.menu.filter(m => m.stock <= LOW_STOCK_THRESHOLD);

/* ---------- Customer registration (from a new phone at checkout) ---------- */
async function registerCustomer({ name, phone, email }) {
  const phoneTrim = String(phone).trim();
  if (DB.customers.some(c => c.phone === phoneTrim)) {
    throw new Error("That phone number is already registered.");
  }
  const cust = {
    customer_id: nextCustomerId(),
    name: name.trim() || "New Guest",
    phone: phoneTrim,
    email: (email || "").trim(),
    total_orders: 0, total_spent: 0, loyalty_points: 0,
    joined_on: nowStamp(),
  };
  DB.customers.push(cust);
  await commit();
  return cust;
}

/* ---------- Checkout (shared by customer + staff POS) ----------
   cart: [{ item_id, quantity }], discountPercent: number 0-100
   customer: { customer_id, name, phone } or null for walk-in.
   Resolves with the recorded sale. Rejects on stock oversell.    */
async function checkoutOrder(cart, discountPercent, customer) {
  if (!cart.length) throw new Error("Your order is empty.");

  const items = cart.map(ci => {
    const m = menuById(ci.item_id);
    if (!m) throw new Error("Item no longer on the menu.");
    if (m.stock < ci.quantity) throw new Error(`Only ${m.stock} × ${m.name} left in stock.`);
    return {
      item_id: m.item_id, name: m.name,
      unit_price: m.price, quantity: ci.quantity,
      line_total: round2(m.price * ci.quantity),
    };
  });

  const bill = computeBill(items, discountPercent);
  const pointsEarned = customer && customer.customer_id ? bill.loyalty_points : 0;

  const order = {
    order_id: nextOrderId(),
    customer_id: customer ? customer.customer_id : null,
    customer_name: customer ? (customer.name || "Walk-in Guest") : "Walk-in Guest",
    customer_phone: customer ? customer.phone : null,
    timestamp: nowStamp(),
    items,
    ...bill,
    loyalty_points_earned: pointsEarned,
  };

  // deduct stock
  items.forEach(it => { const m = menuById(it.item_id); m.stock -= it.quantity; });

  DB.sales.push(order);
  if (customer && customer.customer_id) {
    const c = customerById(customer.customer_id);
    if (c) c.loyalty_points += pointsEarned;
  }
  await commit();
  return order;
}

/* ---------- Menu CRUD ---------- */
async function addMenuItem({ name, category, price, stock }) {
  const item = { item_id: nextMenuId(), name, category, price, stock };
  DB.menu.push(item);
  await commit();
  return item;
}
async function editMenuItemPrice(item_id, price) {
  const m = menuById(item_id); if (!m) return null;
  m.price = price; await commit(); return m;
}
async function restockItem(item_id, units) {
  const m = menuById(item_id); if (!m) return null;
  m.stock += units; await commit(); return m;
}
async function removeMenuItem(item_id) {
  const i = DB.menu.findIndex(m => m.item_id === item_id);
  if (i === -1) return false;
  DB.menu.splice(i, 1);
  await commit();
  return true;
}

/* ---------- Cart stock availability helper ----------
   maxAddable = stock − already in cart (for this session)      */
function maxAddable(item, cartQty) {
  return Math.max(0, item.stock - (cartQty || 0));
}
