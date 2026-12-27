/* ============================================================
   Brew & Byte Cafe — Customer Ordering Portal (public)
   Privacy rules enforced here: NEVER show numeric stock, other
   customers' data, sales totals, or custom discount inputs.
   ============================================================ */

const Cust = {
  tab: "order",
  search: "",
  cat: "All",
  cart: {},          // item_id -> qty
  phone: "",
  name: "",
  email: "",
  promo: null,       // { code, pct }
  historyPhone: "",
  content: null,
  cartHost: null,
  mobileBar: null,
};

const CATEGORIES = ["All", "Coffee", "Tea", "Bakery", "Snacks", "Dessert"];

// wrap an icon string so el() parses it as HTML, not text
const ico = s => el("span", { html: s });
function emptyState(title, sub, svg) {
  return el("div", { class: "empty" }, ico(svg), el("h4", {}, title), el("p", {}, sub));
}

/* ---------------- Mount the whole portal ---------------- */
function mountCustomer(container) {
  const homeBtn = el("button", { class: "btn btn-ghost btn-sm", onclick: () => App.goHome() },
    ico(I.back), el("span", {}, "Home"));

  const topbar = el("div", { class: "topbar" },
    el("div", { class: "tb-brand" },
      el("div", { class: "cup-mark", html: I.cup }),
      el("div", { class: "tb-titles" },
        el("h2", {}, "Brew & Byte Cafe"),
        el("div", { class: "tb-sub" }, "Order a fresh cup, any time."),
      ),
    ),
    el("div", { class: "tb-right" }, homeBtn),
  );

  const tabs = el("div", { class: "tabs", id: "cust-tabs" });
  [
    { key: "order", label: "Menu & Ordering", ico: I.cup },
    { key: "history", label: "My Order History", ico: I.history },
  ].forEach(t => {
    const b = el("button", { class: "tab", "data-tab": t.key, onclick: () => switchCustTab(t.key) },
      ico(t.ico), el("span", {}, t.label));
    tabs.appendChild(b);
  });

  const content = el("div", { id: "cust-content" });

  const shell = el("div", { class: "main" },
    topbar,
    el("div", { class: "content" },
      el("h1", { class: "cust-hero" }, "Customer Ordering Portal"),
      tabs,
      content,
    ),
  );

  container.innerHTML = "";
  container.appendChild(shell);
  Cust.content = content;

  // mobile cart bar
  const bar = el("div", { class: "mobile-cart-bar", id: "mobile-cart-bar" },
    el("div", { class: "mcb-left" }, ico(I.cart),
      el("span", {}, el("span", { class: "mcb-count" }, "0"), el("span", {}, " items"))),
    el("div", { class: "mcb-total" }, money(0)),
  );
  bar.querySelector(".mcb-total").addEventListener("click", doCheckout);
  container.appendChild(bar);
  Cust.mobileBar = bar;

  switchCustTab("order");
}

function switchCustTab(key) {
  Cust.tab = key;
  document.querySelectorAll("#cust-tabs .tab").forEach(b =>
    b.classList.toggle("active", b.dataset.tab === key));
  if (Cust.mobileBar) Cust.mobileBar.style.display = (key === "order") ? "" : "none";
  renderCustContent();
}

function renderCustContent() {
  if (Cust.tab === "order") renderOrderTab();
  else renderHistoryTab();
}

/* ================= MENU & ORDERING ================= */
function renderOrderTab() {
  const layout = el("div", { class: "customer-layout" });

  // --- Left: menu list ---
  const left = el("div", { class: "menu-list" });

  const searchWrap = el("div", { class: "search-wrap" },
    ico(I.search),
    el("input", { class: "input", type: "text", placeholder: "Search the menu…", value: Cust.search,
      oninput: e => { Cust.search = e.target.value; renderOrderTab(); refocusSearch(); } }),
  );

  const pills = el("div", { class: "pill-row" });
  CATEGORIES.forEach(c => {
    const p = el("button", { class: "pill" + (Cust.cat === c ? " active" : ""),
      onclick: () => { Cust.cat = c; renderOrderTab(); } },
      ico(c === "All" ? I.cup : catIcon(c)), el("span", {}, c));
    pills.appendChild(p);
  });

  const toolbar = el("div", { class: "toolbar" }, searchWrap, pills);
  left.appendChild(toolbar);

  const items = filteredMenu();
  if (!items.length) {
    left.appendChild(emptyState("No items match your search.", "Try a different keyword or category.", I.search));
  } else {
    const grid = el("div", { class: "menu-grid" });
    items.forEach(m => grid.appendChild(menuCard(m)));
    left.appendChild(grid);
  }

  // --- Right: sticky cart ---
  const cart = el("div", { class: "cart-panel", id: "cart-panel" });
  layout.append(left, cart);

  Cust.content.innerHTML = "";
  Cust.content.appendChild(layout);
  Cust.cartHost = cart;
  renderCart();
}

function refocusSearch() {
  const s = document.querySelector("#cust-content .search-wrap input");
  if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
}

function filteredMenu() {
  const q = Cust.search.trim().toLowerCase();
  return DB.menu.filter(m =>
    (Cust.cat === "All" || m.category === Cust.cat) &&
    (!q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)));
}

function stockBadge(m) {
  return m.stock > 0
    ? el("span", { class: "badge badge-ok" }, ico(I.check), "Available")
    : el("span", { class: "badge badge-low" }, ico(I.x), "Out of Stock");
}

function menuCard(m) {
  const qty = Cust.cart[m.item_id] || 0;
  const out = m.stock === 0;
  const row = el("div", { class: "mc-row" },
    el("div", { class: "mc-price" }, money(m.price)),
    out ? el("span", {}, "") : stepper(m, qty),
  );
  return el("div", { class: "menu-card" + (out ? " out" : "") },
    el("div", { class: "mc-art " + catClass(m.category), html: catIcon(m.category) }),
    el("div", { class: "mc-body" },
      el("div", { class: "mc-name" }, m.name),
      el("div", {}, el("span", { class: "badge badge-cat" }, m.category), stockBadge(m)),
      row,
    ),
  );
}

function stepper(m, qty) {
  const max = maxAddable(m, qty);
  const minus = el("button", { class: "stepper-btn", "aria-label": "Decrease",
    disabled: qty === 0,
    onclick: () => {
      if (qty <= 1) delete Cust.cart[m.item_id];
      else Cust.cart[m.item_id] = qty - 1;
      renderOrderTab();
    } }, ico(I.minus));
  const plus = el("button", { class: "stepper-btn", "aria-label": "Increase",
    disabled: max === 0,
    onclick: () => { if (qty < m.stock) { Cust.cart[m.item_id] = qty + 1; renderOrderTab(); } } }, ico(I.plus));
  const s = el("div", { class: "stepper" },
    minus,
    el("div", { class: "qty" }, qty > 0 ? el("span", { class: "in-cart" }, qty) : "—"),
    plus,
  );
  if (max === 0 && qty === 0) s.title = "No more available";
  return s;
}

/* ---------------- Sticky cart panel ---------------- */
function cartItems() {
  return Object.entries(Cust.cart).map(([id, qty]) => {
    const m = menuById(id);
    return m ? { m, qty } : null;
  }).filter(Boolean);
}

function renderCart() {
  if (!Cust.cartHost) return;
  const host = Cust.cartHost;
  host.innerHTML = "";

  const entries = cartItems();
  const count = entries.reduce((s, e) => s + e.qty, 0);

  const head = el("div", { class: "cart-head" },
    el("h3", {}, ico(I.cart), " Your Order"),
    el("div", { class: "cart-count" }, count ? count + " item" + (count > 1 ? "s" : "") : ""),
  );
  host.appendChild(head);

  const body = el("div", { class: "cart-body" });

  if (!entries.length) {
    body.appendChild(el("div", { class: "cart-empty", html: I.cart + "<p>Your cart is empty.<br>Add something delicious from the menu.</p>" }));
  } else {
    entries.forEach(({ m, qty }) => {
      const row = el("div", { class: "cart-item" },
        el("div", { class: "ci-info" },
          el("div", { class: "ci-name" }, m.name),
          el("div", { class: "ci-price" }, money(m.price) + " each"),
        ),
        cartStepper(m, qty),
        el("div", { class: "ci-total" }, money(m.price * qty)),
        el("button", { class: "ci-remove", "aria-label": "Remove",
          onclick: () => { delete Cust.cart[m.item_id]; renderOrderTab(); } }, ico(I.x)),
      );
      body.appendChild(row);
    });
  }

  body.appendChild(cartIdentity());
  body.appendChild(cartPromo());
  body.appendChild(cartBill());

  host.appendChild(body);

  const bar = document.getElementById("mobile-cart-bar");
  if (bar) {
    bar.querySelector(".mcb-count").textContent = count;
    const mcbTotal = bar.querySelector(".mcb-total");
    mcbTotal.textContent = money(currentBill().grand_total);
    mcbTotal.classList.toggle("mcb-cta", entries.length > 0);
  }
}

function cartStepper(m, qty) {
  const max = maxAddable(m, qty);
  const minus = el("button", { "aria-label": "Decrease", disabled: qty === 0,
    onclick: () => { if (qty <= 1) delete Cust.cart[m.item_id]; else Cust.cart[m.item_id] = qty - 1; renderOrderTab(); } }, ico(I.minus));
  const plus = el("button", { "aria-label": "Increase", disabled: max === 0,
    onclick: () => { if (qty < m.stock) { Cust.cart[m.item_id] = qty + 1; renderOrderTab(); } } }, ico(I.plus));
  return el("div", { class: "stepper" }, minus, el("div", { class: "qty" }, qty), plus);
}

function knownCustomer() {
  return Cust.phone.trim() ? customerByPhone(Cust.phone) : null;
}

function cartIdentity() {
  const wrap = el("div", { class: "cart-section" },
    el("div", { class: "cart-section-label" }, "Your details (optional)"),
  );

  const phoneF = el("div", { class: "field" },
    el("label", {}, "Phone number", el("span", { class: "opt-tag" }, "optional")),
    el("input", { class: "input", type: "tel",
      placeholder: "03xx-xxxxxxx · leave blank for walk-in",
      value: Cust.phone, oninput: e => {
        const phoneVal = e.target.value;
        Cust.phone = phoneVal;
        renderCart();
        // Refocus the phone input after DOM re-render so typing isn't interrupted
        const newPhone = document.querySelector("#cust-content .cart-section input[type='tel']");
        if (newPhone) {
          newPhone.focus();
          newPhone.setSelectionRange(phoneVal.length, phoneVal.length);
        }
      } }),
  );
  wrap.appendChild(phoneF);

  const cust = knownCustomer();
  if (cust) {
    Cust.name = cust.name; Cust.email = cust.email || "";
    wrap.appendChild(el("div", { class: "cust-welcome" }, ico(I.star),
      el("div", {},
        el("div", {}, el("strong", {}, "Welcome back, " + (cust.name || "there") + "!")),
        el("div", { class: "cw-sub" }, cust.total_orders + " past order" + (cust.total_orders !== 1 ? "s" : "") + " · " + cust.loyalty_points + " loyalty points"),
      ),
    ));
  } else if (Cust.phone.trim()) {
    const nameF = inputField("Full name", { placeholder: "e.g. Samara Khan", value: Cust.name });
    nameF.input.addEventListener("input", e => { Cust.name = e.target.value; });
    const emailF = inputField("Email (optional)", { placeholder: "you@mail.com", value: Cust.email });
    emailF.input.addEventListener("input", e => { Cust.email = e.target.value; });
    const row = el("div", { class: "row2" }, nameF.field, emailF.field);
    wrap.appendChild(el("div", { class: "new-cust-fields" },
      el("div", { class: "ncf-head" }, ico(I.user), el("span", {}, "New account — we'll register you at checkout.")),
      row,
    ));
  }
  return wrap;
}

function cartPromo() {
  const wrap = el("div", { class: "cart-section" },
    el("div", { class: "cart-section-label" }, "Promo code"),
  );
  if (Cust.promo) {
    wrap.appendChild(el("div", { class: "promo-applied" }, ico(I.check),
      el("span", {}, "Code " + Cust.promo.code + " applied (" + Cust.promo.pct + "% off)"),
      el("button", { "aria-label": "Remove code", onclick: () => { Cust.promo = null; renderCart(); } }, ico(I.x)),
    ));
    return wrap;
  }
  const codeInput = el("input", { class: "input", type: "text", placeholder: "e.g. CAFE10 or WELCOME15" });
  const applyBtn = el("button", { class: "btn btn-soft btn-sm" }, ico(I.tag), el("span", {}, "Apply"));
  function apply() {
    const code = codeInput.value.trim().toUpperCase();
    if (PROMO_CODES[code]) { Cust.promo = { code, pct: PROMO_CODES[code] }; renderCart(); }
    else { codeInput.value = ""; codeInput.focus(); toast("Invalid promo code.", "error"); }
  }
  applyBtn.addEventListener("click", apply);
  codeInput.addEventListener("keydown", e => { if (e.key === "Enter") apply(); });
  const row = el("div", { class: "promo-row" }, codeInput, applyBtn);
  wrap.appendChild(row);
  return wrap;
}

function currentBill() {
  const entries = cartItems();
  const items = entries.map(({ m, qty }) => ({
    item_id: m.item_id, unit_price: m.price, quantity: qty,
    line_total: m.price * qty,
  }));
  const pct = Cust.promo ? Cust.promo.pct : 0;
  const bill = computeBill(items, pct);
  bill.items = items;
  return bill;
}

function cartBill() {
  const bill = currentBill();
  const wrap = el("div", { class: "cart-bill" });
  const subtotal = bill.items.reduce((s, it) => s + it.line_total, 0);

  const lines = el("div", { class: "bill-lines" });
  lines.appendChild(billLine("Subtotal", money(subtotal || 0)));
  if (Cust.promo) lines.appendChild(billLine("Discount (" + Cust.promo.pct + "%)", "−" + money(bill.discount_amount), true));
  lines.appendChild(billLine("Tax (5%)", money(bill.tax_amount)));
  wrap.appendChild(lines);

  wrap.appendChild(el("div", { class: "bill-line grand" },
    el("span", {}, "Grand Total"), el("span", {}, money(bill.grand_total))));

  const cta = el("button", { class: "btn btn-primary cart-cta", disabled: bill.items.length === 0,
    onclick: doCheckout }, ico(I.receipt), el("span", {}, "Checkout & View Receipt"));
  wrap.appendChild(cta);
  return wrap;
}

function billLine(label, val, accent = false) {
  return el("div", { class: "bill-line" + (accent ? " discount" : "") },
    el("span", {}, label), el("span", {}, val));
}

/* ---------------- Checkout ---------------- */
async function doCheckout() {
  const bill = currentBill();
  if (!bill.items.length) return;

  let customer = null;
  if (Cust.phone.trim()) {
    const known = knownCustomer();
    if (known) {
      customer = { customer_id: known.customer_id, name: known.name, phone: known.phone };
    } else {
      if (!Cust.name.trim()) { toast("Please enter your name to create an account.", "error"); return; }
      try {
        customer = await registerCustomer({ name: Cust.name, phone: Cust.phone, email: Cust.email });
        toast("Account created. Welcome, " + customer.name + "!", "success");
      } catch (e) { toast(e.message, "error"); return; }
    }
  }

  try {
    const order = await checkoutOrder(
      bill.items.map(it => ({ item_id: it.item_id, quantity: it.quantity })),
      Cust.promo ? Cust.promo.pct : 0, customer);
    Cust.cart = {}; Cust.promo = null;
    renderCart();
    showReceiptModal(order);
    toast("Order " + order.order_id + " confirmed. Thank you!", "success");
  } catch (e) {
    toast(e.message, "error");
    renderOrderTab();
  }
}

/* ================= MY ORDER HISTORY ================= */
function renderHistoryTab() {
  Cust.content.innerHTML = "";
  const box = el("div", { class: "history-lookup" });

  box.appendChild(el("div", { class: "hl-head" }, ico(I.history),
    el("div", {},
      el("h4", {}, "Look up your orders"),
      el("p", {}, "For your privacy, we only show history to the owner of a registered phone number. Enter your exact registered number below."))));

  const phoneF = el("input", { class: "input", type: "tel",
    placeholder: "Registered phone number (e.g. 0300-1234567)", value: Cust.historyPhone });
  const lookBtn = el("button", { class: "btn btn-primary" }, ico(I.search), el("span", {}, "Find my orders"));
  box.appendChild(el("div", { class: "promo-row" }, phoneF, lookBtn));

  const result = el("div", { id: "history-result", style: "margin-top:20px" });
  box.appendChild(result);

  function lookup() {
    Cust.historyPhone = phoneF.value;
    const cust = customerByPhone(phoneF.value);
    result.innerHTML = "";
    if (!cust) {
      result.appendChild(el("div", { class: "note" }, ico(I.info), "No account found for that number. It may not be registered yet."));
      return;
    }
    result.appendChild(renderCustomerProfile(cust));
  }
  lookBtn.addEventListener("click", lookup);
  phoneF.addEventListener("keydown", e => { if (e.key === "Enter") lookup(); });
  if (Cust.historyPhone.trim()) lookup();

  Cust.content.appendChild(box);
}

function renderCustomerProfile(cust) {
  const orders = DB.sales
    .filter(s => s.customer_id === cust.customer_id)
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  const wrap = el("div", { class: "cust-profile" });

  wrap.appendChild(el("div", { class: "cp-banner" },
    el("div", { class: "cp-name" }, ico(I.user), el("span", {}, cust.name || "Guest")),
    el("div", { class: "cp-id mono" }, cust.customer_id + "  ·  " + (cust.phone || "")),
  ));

  wrap.appendChild(el("div", { class: "profile-metrics" },
    pmCard("Member Since", fmtDate(cust.joined_on)),
    pmCard("Total Orders", String(cust.total_orders)),
    pmCard("Total Spent", money(cust.total_spent)),
    pmCard("Loyalty Points", String(cust.loyalty_points)),
  ));

  wrap.appendChild(el("div", { class: "section-title" }, ico(I.receipt),
    el("span", {}, "Order History (" + orders.length + ")")));

  if (!orders.length) {
    wrap.appendChild(emptyState("No orders yet", "This customer hasn't placed an order through the system.", I.receipt));
  } else {
    const list = el("div", { class: "history-list card" });
    [...orders].reverse().forEach(o => list.appendChild(historyCard(o)));
    wrap.appendChild(list);
  }
  return wrap;
}

function pmCard(label, val) {
  return el("div", { class: "pm" }, el("small", {}, label), el("div", { class: "v" }, val));
}

function historyCard(o) {
  const d = new Date(o.timestamp);
  const top = el("div", { class: "hc-top" },
    el("span", { class: "hc-id" }, o.order_id),
    el("span", { class: "badge badge-gold" }, ico(I.cash), money(o.grand_total)),
  );
  if (o.loyalty_points_earned > 0) top.appendChild(el("span", { class: "badge badge-gold" }, ico(I.star), o.loyalty_points_earned + " pts"));
  const card = el("div", { class: "history-card" },
    el("div", { class: "hc-date" },
      el("div", { class: "d" }, d.getDate()),
      el("div", { class: "m" }, d.toLocaleString(undefined, { month: "short" })),
      el("div", { class: "y" }, d.getFullYear()),
    ),
    el("div", { class: "hc-body" },
      top,
      el("ul", {}, o.items.map(it =>
        el("li", {}, el("span", {}, it.quantity + " × " + it.name), el("span", {}, money(it.line_total)))),
      ),
    ),
  );
  return card;
}
