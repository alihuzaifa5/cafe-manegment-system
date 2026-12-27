/* ============================================================
   Brew & Byte Cafe — Admin / Management Portal
   Login gate (admin/admin123, 3-attempt lockout until reload),
   Dashboard, Menu & Inventory CRUD, Staff POS, Customer
   Database, Sales Reports & Exports.
   ============================================================ */

(function () {
  const ico = s => el("span", { html: s });

  /* ---------- Session auth (in-memory: "until reload") ---------- */
  let authed = false;

  const SECTIONS = {
    dashboard:  { title: "Dashboard",          sub: "Live overview of the cafe",       icon: I.layout,  view: viewDashboard },
    inventory:  { title: "Menu & Inventory",   sub: "Items, prices and stock levels",  icon: I.box,     view: viewInventory },
    pos:        { title: "Staff POS",          sub: "Take an order at the counter",    icon: I.pos,     view: viewPos },
    customers:  { title: "Customer Database",  sub: "Registered guests & their history", icon: I.users, view: viewCustomers },
    reports:    { title: "Sales Reports",      sub: "Metrics, charts & exports",       icon: I.chart,   view: viewReports },
  };

  /* ================================================================
     LOGIN GATE
     ================================================================ */
  function mountAdmin(container) {
    container.innerHTML = "";
    renderGate(container);
  }

  function renderGate(container) {
    let attempts = 0;
    let locked = false;

    const dots = el("div", { class: "login-attempts" });
    const dotEls = [0, 1, 2].map(() => {
      const d = el("span", { class: "dot" });
      dots.appendChild(d);
      return d;
    });
    dots.appendChild(el("span", { class: "la-note", style: "color:#A98F77" }, "3 attempts allowed"));

    const note = el("div", { class: "locked-note" }, ico(I.lock), "Too many failed attempts — locked until page reload.");
    note.style.display = "none";

    const { field: uField, input: uInput } = inputField("Username", {}, el("input", { class: "input", placeholder: "admin", autocomplete: "username" }));
    const { field: pField, input: pInput } = inputField("Password", {}, el("input", { class: "input", type: "password", placeholder: "••••••••", autocomplete: "off" }));

    const submitBtn = el("button", { class: "btn btn-primary", type: "submit" }, ico(I.shield), "Sign in");
    const form = el("form", {
      class: "stack",
      style: "gap:14px",
      onsubmit: e => {
        e.preventDefault();
        if (locked) return;
        const ok = uInput.value.trim() === "admin" && pInput.value === "admin123";
        if (ok) {
          authed = true;
          toast("Welcome back, Admin");
          renderShell(container);
          return;
        }
        attempts += 1;
        dotEls[attempts - 1] && (dotEls[attempts - 1].classList.add("used"));
        toast("Invalid credentials", "error");
        pInput.value = "";
        if (attempts >= 3) {
          locked = true;
          note.style.display = "flex";
          uInput.disabled = true;
          pInput.disabled = true;
          submitBtn.disabled = true;
          dots.lastChild.remove();
        } else {
          dots.lastChild.textContent = "3 − " + attempts + " remaining";
        }
      },
    });
    form.append(uField, pField, dots, note, submitBtn);

    const card = el("div", { class: "login-card" },
      el("div", { class: "lc-logo" }, ico(I.shield)),
      el("h1", {}, "Admin & Staff"),
      el("p", { class: "lc-sub" }, "Brew & Byte Cafe · Management Console"),
      form,
      el("button", {
        class: "login-back", type: "button",
        onclick: () => App.goHome(),
      }, ico(I.back), "Back to landing"),
    );
    container.appendChild(el("div", { class: "login-wrap" }, card));
    uInput.focus();
  }

  /* ================================================================
     ADMIN SHELL (sidebar + topbar + content host)
     ================================================================ */
  function renderShell(container) {
    container.innerHTML = "";

    const sidebar = el("aside", { class: "sidebar" });
    const scrim = el("div", { class: "sidebar-scrim" });

    const navLinks = [];
    const nav = el("div", { class: "sb-nav" });
    for (const key of Object.keys(SECTIONS)) {
      const s = SECTIONS[key];
      const link = el("button", {
        class: "sb-link", type: "button", "data-key": key,
        onclick: () => { select(key); closeDrawer(); },
      }, ico(s.icon), s.title);
      navLinks.push([key, link]);
      nav.appendChild(link);
    }

    sidebar.append(
      el("div", { class: "sb-brand" },
        el("div", { class: "sb-logo" }, ico(I.cup)),
        el("div", {},
          el("strong", {}, "Brew & Byte"),
          el("small", {}, "Admin Console"),
        ),
      ),
      nav,
      el("div", { class: "sb-foot" },
        el("div", { class: "sb-user" },
          el("div", { class: "sb-avatar" }, "A"),
          el("div", {},
            el("strong", {}, "Admin"),
            el("small", {}, "Manager"),
          ),
        ),
        el("button", {
          class: "sb-link", type: "button",
          onclick: () => { authed = false; renderGate(container); toast("Signed out"); },
        }, ico(I.logout), "Sign out"),
      ),
    );

    const topbar = el("header", { class: "topbar" });
    const content = el("main", { class: "content" });

    const main = el("div", { class: "main" }, topbar, content);

    const hamburger = el("button", {
      class: "hamburger", type: "button", "aria-label": "Menu",
      onclick: () => {
        const open = sidebar.classList.toggle("open");
        scrim.style.display = open ? "block" : "none";
      },
    }, ico(I.menu));

    const titleHost = el("div", {},
      el("h2", {}),
      el("div", { class: "tb-sub" }),
    );

    topbar.append(
      hamburger,
      titleHost,
      el("div", { class: "tb-right" },
        el("button", {
          class: "btn btn-ghost btn-sm", type: "button",
          onclick: () => App.goHome(),
        }, ico(I.home), "Landing"),
      ),
    );

    container.append(el("div", { class: "shell" }, sidebar, main), scrim);
    scrim.addEventListener("click", closeDrawer);

    function closeDrawer() {
      sidebar.classList.remove("open");
      scrim.style.display = "none";
    }

    function select(key) {
      navLinks.forEach(([k, link]) => link.classList.toggle("active", k === key));
      const s = SECTIONS[key];
      titleHost.children[0].textContent = s.title;
      titleHost.children[1].textContent = s.sub;
      content.innerHTML = "";
      s.view(content);
      closeDrawer();
    }
    select("dashboard");
  }

  /* ================================================================
     DASHBOARD
     ================================================================ */
  function viewDashboard(host) {
    const revenue = round2(DB.sales.reduce((s, o) => s + o.grand_total, 0));
    const low = lowStockItems();

    const kpi = el("div", { class: "kpi-grid" },
      kpiCard("All-Time Revenue", money(revenue), I.cash, "c-sage"),
      kpiCard("Total Orders", String(DB.sales.length), I.receipt, "c-gold"),
      kpiCard("Registered Customers", String(DB.customers.length), I.users, "c-accent"),
      (function () {
        const card = kpiCard("Low-Stock Alerts", String(low.length), I.alert, "c-alert");
        if (low.length > 0) card.classList.add("alert");
        return card;
      })(),
    );

    let bannerEl = null;
    if (low.length > 0) {
      bannerEl = el("div", { class: "banner" },
        el("div", { class: "b-ico" }, ico(I.alert)),
        el("div", { class: "b-text" },
          el("strong", {}, "Low stock alert"),
          el("span", {}, low.map(m => m.name + " (" + m.stock + " left)").join(" · ")),
        ),
        el("button", { class: "b-dismiss", type: "button", "aria-label": "Dismiss" }, ico(I.x)),
      );
      bannerEl.querySelector(".b-dismiss").addEventListener("click", () => bannerEl.remove());
    } else {
      bannerEl = el("div", { class: "banner calm" },
        el("div", { class: "b-ico" }, ico(I.check)),
        el("div", { class: "b-text" },
          el("strong", {}, "All stock levels are healthy"),
          el("span", {}, "No menu item is at or below the 5-unit threshold."),
        ),
      );
    }

    host.append(kpi, bannerEl, el("p", { class: "note" }, ico(I.info), "Figures update live — complete orders in the Staff POS or the Customer Portal."));
  }

  function kpiCard(label, value, icon, colorClass) {
    return el("div", { class: "kpi" },
      el("div", { class: "kpi-ico " + colorClass }, ico(icon)),
      el("div", {},
        el("div", { class: "kpi-label" }, label),
        el("div", { class: "kpi-value" }, value),
      ),
    );
  }

  /* ================================================================
     MENU & INVENTORY
     ================================================================ */
  function viewInventory(host) {
    const search = el("input", { class: "input", placeholder: "Search by name, ID or category…" });
    const searchWrap = el("div", { class: "search-wrap" });
    searchWrap.append(ico(I.search), search);

    const toolbar = el("div", { class: "toolbar" },
      searchWrap,
      el("button", { class: "btn btn-primary", type: "button", onclick: () => openAddItem() }, ico(I.plus), "Add New Item"),
    );

    const tableWrap = el("div", { class: "table-wrap" });
    host.append(toolbar, tableWrap);

    const q = () => search.value.trim().toLowerCase();

    function renderTable() {
      const needle = q();
      const items = DB.menu.filter(m =>
        !needle ||
        m.name.toLowerCase().includes(needle) ||
        m.item_id.toLowerCase().includes(needle) ||
        m.category.toLowerCase().includes(needle));

      tableWrap.innerHTML = "";
      if (!items.length) {
        tableWrap.appendChild(emptyState("No items found", "Try a different search term.", I.box));
        return;
      }
      tableWrap.appendChild(inventoryTable(items));
    }

    function inventoryTable(items) {
      const t = el("table", { class: "data" },
        el("thead", {}, el("tr", {},
          el("th", {}, "ID"), el("th", {}, "Name"), el("th", {}, "Category"),
          el("th", { class: "num" }, "Price"), el("th", { class: "num" }, "Stock"),
          el("th", {}, "Status"), el("th", {}, "Actions"))),
        el("tbody", {}, items.map(m => el("tr", {},
          el("td", { class: "mono" }, m.item_id),
          el("td", {}, m.name),
          el("td", {}, el("span", { class: "badge badge-cat" }, m.category)),
          el("td", { class: "num" }, money(m.price)),
          el("td", { class: "num" }, String(m.stock)),
          el("td", {}, m.stock <= LOW_STOCK_THRESHOLD
            ? el("span", { class: "badge badge-low" }, "LOW STOCK")
            : el("span", { class: "badge badge-ok" }, "OK")),
          el("td", {}, el("div", { class: "row-actions" },
            el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => openEditPrice(m) }, ico(I.pencil), "Edit Price"),
            el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => openRestock(m) }, ico(I.refill), "Restock"),
            el("button", { class: "btn btn-ghost btn-sm btn-danger", type: "button", onclick: () => openRemove(m) }, ico(I.trash), "Remove"),
          )),
        ))));
      return t;
    }

    function openAddItem() {
      const { field: fName, input: inName } = inputField("Item name");
      const catSel = el("select", { class: "input" }, ["Coffee", "Tea", "Bakery", "Snacks", "Dessert"].map(c => el("option", { value: c }, c)));
      const { field: fCat } = inputField("Category", {}, catSel);
      const { field: fPrice, input: inPrice } = inputField("Price", {}, el("input", { class: "input", type: "number", min: "0", step: "0.01", placeholder: "0.00" }));
      const { field: fStock, input: inStock } = inputField("Initial stock", {}, el("input", { class: "input", type: "number", min: "0", step: "1", value: "0" }));

      const form = el("form", {
        class: "form-grid",
        onsubmit: async e => {
          e.preventDefault();
          const name = inName.value.trim();
          const price = parseFloat(inPrice.value);
          const stock = parseInt(inStock.value, 10) || 0;
          if (!name || isNaN(price) || price < 0) { toast("Please provide a name and a valid price.", "error"); return; }
          const item = await addMenuItem({ name, category: catSel.value, price: round2(price), stock });
          toast(name + " (" + item.item_id + ") added to the menu");
          m.close(); renderTable();
        },
      }, fName, fCat, fPrice, fStock,
        el("div", { class: "full" }, el("div", { class: "modal-actions", style: "margin-top:0" },
          el("button", { class: "btn btn-primary", type: "submit" }, ico(I.plus), "Add Item"))));

      const m = openModal("Add New Menu Item", form);
      inName.focus();
    }

    function openEditPrice(mItem) {
      const { field: fPrice, input: inPrice } = inputField("Price (" + money(mItem.price) + " currently)", {}, el("input", { class: "input", type: "number", min: "0", step: "0.01", value: String(mItem.price) }));
      const body = el("div", { class: "stack" }, fPrice,
        el("button", {
          class: "btn btn-primary", type: "button",
          onclick: async () => {
            const p = parseFloat(inPrice.value);
            if (isNaN(p) || p < 0) { toast("Enter a valid price.", "error"); return; }
            await editMenuItemPrice(mItem.item_id, round2(p));
            toast(mItem.name + " is now " + money(p));
            m.close(); renderTable();
          },
        }, ico(I.check), "Save Price"));
      const m = openModal("Edit Price — " + mItem.name, body);
      inPrice.focus();
    }

    function openRestock(mItem) {
      const { field: fUnits, input: inUnits } = inputField("Custom units", {}, el("input", { class: "input", type: "number", min: "1", step: "1", placeholder: "Enter units" }));
      const quick10 = el("button", {
        class: "btn btn-soft", type: "button",
        onclick: () => doRestock(10),
      }, ico(I.refill), "+10 Units");
      const customBtn = el("button", {
        class: "btn btn-primary", type: "button",
        onclick: () => {
          const n = parseInt(inUnits.value, 10);
          if (!n || n < 1) { toast("Enter how many units to restock.", "error"); return; }
          doRestock(n);
        },
      }, "Restock Custom");

      async function doRestock(n) {
        await restockItem(mItem.item_id, n);
        toast(mItem.name + " restocked by " + n + " units — now " + menuById(mItem.item_id).stock + " in stock");
        m.close(); renderTable();
      }

      const m = openModal("Quick Restock — " + mItem.name,
        el("div", { class: "stack" },
          el("div", {}, quick10),
          fUnits, customBtn,
        ));
      inUnits.focus();
    }

    async function openRemove(mItem) {
      const ok = await confirmDialog("Remove <strong>" + esc(mItem.name) + "</strong> (" + mItem.item_id + ") from the menu? This cannot be undone.", { danger: true });
      if (!ok) return;
      await removeMenuItem(mItem.item_id);
      toast(mItem.name + " removed from the menu");
      renderTable();
    }

    search.addEventListener("input", renderTable);
    renderTable();
  }

  /* ================================================================
     STAFF POS
     ================================================================ */
  function viewPos(host) {
    const pos = {
      cart: [],        // [{ item_id, quantity }]
      customerId: "",  // "" = walk-in
      discount: 0,
    };

    const search = el("input", { class: "input", placeholder: "Search menu…" });
    const searchWrap = el("div", { class: "search-wrap" }, ico(I.search), search);
    const pills = el("div", { class: "pill-row" });
    const pillsHost = el("div", { class: "stack" }, searchWrap, pills);

    const grid = el("div", { class: "menu-grid" });

    /* ----- right: order panel ----- */
    const custSel = el("select", { class: "input" });
    custSel.appendChild(el("option", { value: "" }, "Walk-in Guest"));
    DB.customers.forEach(c => custSel.appendChild(el("option", { value: c.customer_id }, c.name + " (" + c.phone + ")")));
    const { field: custField } = inputField("Customer", {}, custSel);

    const discInput = el("input", { class: "input", type: "number", min: "0", max: "100", step: "1", value: "0" });
    const { field: discField } = inputField("Staff Discount % (0–100)", {}, discInput);

    const billHost = el("div", { class: "cart-bill" });
    const checkoutBtn = el("button", { class: "btn btn-primary cart-cta", type: "button" }, ico(I.receipt), "Complete Order");
    const clearBtn = el("button", { class: "btn btn-ghost btn-sm", type: "button" }, "Clear Cart");

    const panel = el("div", { class: "cart-panel" },
      el("div", { class: "cart-head" },
        ico(I.pos), el("h3", {}, "Order Ticket"),
      ),
      el("div", { class: "cart-body", style: "max-height:none" },
        custField, discField,
        el("div", { class: "stack", style: "gap:10px" },
          el("div", { style: "display:flex;justify-content:space-between;align-items:center" },
            el("strong", { style: "font-size:14px" }, "Cart"),
            clearBtn,
          ),
          el("div", { class: "stack", id: "pos-items" }),
          billHost,
          el("div", { style: "display:flex;flex-direction:column;gap:10px" }, checkoutBtn),
        ),
      ),
    );

    host.append(
      el("div", { class: "customer-layout" },
        el("div", { class: "menu-list stack" }, el("h3", { style: "font-size:17px" }, "Menu — real-time stock"), pillsHost, grid),
        panel,
      ),
    );

    const CATS = ["All", "Coffee", "Tea", "Bakery", "Snacks", "Dessert"];
    let activeCat = "All";
    CATS.forEach(cat => {
      const p = el("button", { class: "pill" + (cat === "All" ? " active" : ""), type: "button", onclick: () => { activeCat = cat; syncPills(); renderMenu(); } }, cat);
      pills.appendChild(p);
    });
    function syncPills() { [...pills.children].forEach(p => p.classList.toggle("active", p.textContent === activeCat)); }

    function cartQty(id) { const c = pos.cart.find(x => x.item_id === id); return c ? c.quantity : 0; }

    function renderMenu() {
      const needle = search.value.trim().toLowerCase();
      const items = DB.menu.filter(m =>
        (activeCat === "All" || m.category === activeCat) &&
        (!needle || m.name.toLowerCase().includes(needle) || m.item_id.toLowerCase().includes(needle)));

      grid.innerHTML = "";
      if (!items.length) { grid.appendChild(emptyState("No menu items", "Try a different search or category.", I.cup)); return; }
      items.forEach(m => {
        const qty = cartQty(m.item_id);
        const out = m.stock === 0;
        const max = maxAddable(m, qty);
        const card = el("div", { class: "menu-card" + (out ? " out" : "") },
          el("div", { class: "mc-art " + catClass(m.category) }, ico(catIcon(m.category))),
          el("div", { class: "mc-body" },
            el("div", { class: "mc-name" }, m.name),
            el("div", { style: "display:flex;gap:8px;flex-wrap:wrap" },
              el("span", { class: "badge badge-cat" }, m.category),
              el("span", { class: "badge " + (out ? "badge-low" : m.stock <= LOW_STOCK_THRESHOLD ? "badge-gold" : "badge-ok") },
                out ? "Out of stock" : m.stock + " in stock"),
            ),
            el("div", { class: "mc-row" },
              el("span", { class: "mc-price" }, money(m.price)),
              stepper(m, qty, max, out),
            ),
          ),
        );
        grid.appendChild(card);
      });
    }

    function stepper(m, qty, max, out) {
      const minus = el("button", { type: "button", "aria-label": "Decrease" }, ico(I.minus));
      const plus = el("button", { type: "button", "aria-label": "Increase" }, ico(I.plus));
      minus.disabled = qty === 0;
      plus.disabled = out || max === 0;
      minus.addEventListener("click", () => setQty(m.item_id, qty - 1));
      plus.addEventListener("click", () => {
        if (qty >= max) { toast("Only " + m.stock + " × " + m.name + " available", "error"); return; }
        setQty(m.item_id, qty + 1);
      });
      return el("div", { class: "stepper" },
        minus,
        el("span", { class: "qty" + (qty ? " in-cart" : "") }, String(qty)),
        plus,
      );
    }

    function setQty(id, qty) {
      const i = pos.cart.findIndex(x => x.item_id === id);
      if (qty <= 0) { if (i > -1) pos.cart.splice(i, 1); return; }
      if (i > -1) pos.cart[i].quantity = qty; else pos.cart.push({ item_id: id, quantity: qty });
      renderMenu(); renderBill();
    }

    function renderBill() {
      const itemsHost = panel.querySelector("#pos-items");
      itemsHost.innerHTML = "";
      if (!pos.cart.length) {
        itemsHost.appendChild(el("div", { class: "cart-empty" }, ico(I.cart), el("p", {}, "No items yet — tap + on a menu card.")));
      } else {
        pos.cart.forEach(ci => {
          const m = menuById(ci.item_id);
          if (!m) return;
          const row = el("div", { class: "cart-item" },
            el("div", { class: "ci-info" },
              el("div", { class: "ci-name" }, m.name),
              el("div", { class: "ci-price" }, money(m.price) + " each"),
            ),
            stepper(m, ci.quantity, maxAddable(m, ci.quantity), m.stock === 0),
            el("div", { class: "ci-total" }, money(round2(m.price * ci.quantity))),
            el("button", { class: "ci-remove", type: "button", "aria-label": "Remove", onclick: () => setQty(ci.item_id, 0) }, ico(I.x)),
          );
          itemsHost.appendChild(row);
        });
      }

      const billLines = pos.cart.map(ci => {
        const m = menuById(ci.item_id);
        return m ? { unit_price: m.price, quantity: ci.quantity } : null;
      }).filter(Boolean);
      const bill = computeBill(billLines, clampDisc());
      billHost.innerHTML = "";
      const lines = el("div", { class: "bill-lines" });
      lines.appendChild(billLine("Subtotal", money(bill.subtotal)));
      if (bill.discount_percent > 0) lines.appendChild(billLine("Staff Discount (" + bill.discount_percent + "%)", "−" + money(bill.discount_amount), true));
      lines.appendChild(billLine("Tax (5%)", money(bill.tax_amount)));
      billHost.appendChild(lines);
      billHost.appendChild(el("div", { class: "bill-line grand" },
        el("span", {}, "Grand Total"),
        el("span", {}, money(bill.grand_total))));
      checkoutBtn.disabled = !pos.cart.length;
    }

    function clampDisc() {
      const v = parseInt(discInput.value, 10);
      const d = isNaN(v) ? 0 : Math.max(0, Math.min(100, v));
      if (String(d) !== discInput.value) discInput.value = String(d);
      return d;
    }

    function billLine(label, val, accent) {
      return el("div", { class: "bill-line" + (accent ? " discount" : "") },
        el("span", {}, label), el("span", {}, val));
    }

    async function completeOrder() {
      const d = clampDisc();
      const customer = pos.customerId ? customerById(pos.customerId) : null;
      try {
        const order = await checkoutOrder(pos.cart, d, customer);
        toast("Order " + order.order_id + " completed — " + money(order.grand_total));
        pos.cart = [];
        pos.customerId = "";
        custSel.value = "";
        pos.discount = 0;
        discInput.value = "0";
        renderMenu(); renderBill();
        showReceiptModal(order, { printable: true });
      } catch (e) {
        toast(e.message, "error");
        renderMenu();
      }
    }

    clearBtn.addEventListener("click", () => {
      pos.cart = [];
      renderMenu(); renderBill();
      toast("Cart cleared");
    });
    discInput.addEventListener("input", () => { clampDisc(); renderBill(); });
    custSel.addEventListener("change", () => { pos.customerId = custSel.value; });
    checkoutBtn.addEventListener("click", completeOrder);
    search.addEventListener("input", renderMenu);

    renderMenu();
    renderBill();
  }

  /* ================================================================
     CUSTOMER DATABASE
     ================================================================ */
  function viewCustomers(host) {
    const search = el("input", { class: "input", placeholder: "Search by name, phone or ID…" });
    const toolbar = el("div", { class: "toolbar" },
      el("div", { class: "search-wrap" }, ico(I.search), search),
      el("button", { class: "btn btn-primary", type: "button", onclick: openRegister }, ico(I.plus), "Register New Customer"),
    );
    const tableWrap = el("div", { class: "table-wrap" });
    host.append(toolbar, tableWrap);

    function renderTable() {
      const needle = search.value.trim().toLowerCase();
      const rows = DB.customers.filter(c =>
        !needle ||
        c.name.toLowerCase().includes(needle) ||
        c.phone.toLowerCase().includes(needle) ||
        c.customer_id.toLowerCase().includes(needle));

      tableWrap.innerHTML = "";
      if (!rows.length) {
        tableWrap.appendChild(emptyState("No customers found", "Try a different search term.", I.users));
        return;
      }

      const t = el("table", { class: "data" },
        el("thead", {}, el("tr", {},
          el("th", {}, "ID"), el("th", {}, "Name"), el("th", {}, "Phone"), el("th", {}, "Email"),
          el("th", {}, "Joined"), el("th", { class: "num" }, "Orders"),
          el("th", { class: "num" }, "Total Spent"), el("th", { class: "num" }, "Loyalty"),
        )));
      const tbody = el("tbody");
      rows.forEach(c => {
        const tr = el("tr", { class: "expandable" },
          el("td", { class: "mono" }, c.customer_id),
          el("td", {}, c.name),
          el("td", { class: "mono" }, c.phone),
          el("td", {}, c.email || "—"),
          el("td", {}, fmtDate(c.joined_on)),
          el("td", { class: "num" }, String(c.total_orders)),
          el("td", { class: "num" }, money(c.total_spent)),
          el("td", { class: "num" }, String(c.loyalty_points)),
        );
        const panelTr = el("tr", { class: "exp-panel" }, el("td", { colspan: "8" }, custHistoryPanel(c)));
        tr.addEventListener("click", () => {
          const open = panelTr.style.display === "";
          panelTr.style.display = open ? "none" : "";
          tr.classList.toggle("open", !open);
        });
        tbody.append(tr, panelTr);
      });
      t.appendChild(tbody);
      tableWrap.appendChild(t);
      tableWrap.appendChild(el("p", { class: "note" }, ico(I.info), "Click a row to expand the customer's full order history."));
    }

    function custHistoryPanel(c) {
      const orders = DB.sales
        .filter(s => s.customer_id === c.customer_id)
        .slice()
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      const wrap = el("div", { class: "stack" },
        el("strong", {}, "Order history (" + orders.length + ")"));
      if (!orders.length) wrap.appendChild(el("p", { class: "note" }, ico(I.info), "No orders yet."));
      orders.forEach(s => {
        const card = el("div", { class: "history-card" },
          el("div", { class: "hc-date" },
            el("div", { class: "d" }, new Date(s.timestamp).getDate()),
            el("div", { class: "m" }, new Date(s.timestamp).toLocaleDateString(undefined, { month: "short" })),
            el("div", { class: "y" }, new Date(s.timestamp).getFullYear()),
          ),
          el("div", { class: "hc-body" },
            el("div", { style: "display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap" },
              el("span", { class: "hc-id" }, s.order_id + " · " + fmtDateTime(s.timestamp)),
              el("span", { class: "mono", style: "font-weight:700" }, money(s.grand_total)),
            ),
            el("ul", {}, s.items.map(it => el("li", {},
              el("span", {}, it.quantity + " × " + it.name),
              el("span", {}, money(it.line_total)),
            ))),
            s.loyalty_points_earned ? el("div", { class: "note" }, ico(I.star), "+" + s.loyalty_points_earned + " loyalty points") : null,
          ),
        );
        wrap.appendChild(card);
      });
      return wrap;
    }

    function openRegister() {
      const { field: fName, input: inName } = inputField("Full name");
      const { field: fPhone, input: inPhone } = inputField("Phone number", { required: true });
      const { field: fEmail, input: inEmail } = inputField("Email (optional)", {}, el("input", { class: "input", type: "email", placeholder: "guest@example.com" }));

      const form = el("form", {
        class: "form-grid",
        onsubmit: async e => {
          e.preventDefault();
          if (!inPhone.value.trim()) { toast("Phone number is required.", "error"); return; }
          try {
            const cust = await registerCustomer({ name: inName.value, phone: inPhone.value, email: inEmail.value });
            toast(cust.name + " registered as " + cust.customer_id);
            m.close();
            renderTable();
          } catch (err) {
            toast(err.message, "error");
          }
        },
      }, fPhone, fName, fEmail,
        el("div", { class: "full" }, el("div", { class: "modal-actions", style: "margin-top:0" },
          el("button", { class: "btn btn-primary", type: "submit" }, ico(I.user), "Register Customer"))));

      const m = openModal("Register New Customer", form);
      inName.focus();
    }

    search.addEventListener("input", renderTable);
    renderTable();
  }

  /* ================================================================
     SALES REPORTS & EXPORTS
     ================================================================ */
  function viewReports(host) {
    let scope = "all"; // "today" | "all"

    const pillRow = el("div", { class: "pill-row" });

    const hostAll = el("div", { class: "stack" });
    host.append(pillRow, hostAll);

    function scopeSales() {
      return scope === "today" ? DB.sales.filter(s => isToday(s.timestamp)) : DB.sales;
    }

    function renderPills() {
      pillRow.innerHTML = "";
      const defs = [["all", "All Time"], ["today", "Today"]];
      defs.forEach(([k, label]) => {
        const p = el("button", {
          class: "pill" + (scope === k ? " active" : ""), type: "button",
          onclick: () => { scope = k; renderPills(); renderReports(); },
        }, label);
        pillRow.appendChild(p);
      });
    }

    function renderReports() {
      const sales = scopeSales();
      hostAll.innerHTML = "";

      /* KPIs */
      const revenue = round2(sales.reduce((s, o) => s + o.grand_total, 0));
      const tax = round2(sales.reduce((s, o) => s + o.tax_amount, 0));
      const disc = round2(sales.reduce((s, o) => s + o.discount_amount, 0));
      const avg = sales.length ? round2(revenue / sales.length) : 0;

      hostAll.appendChild(el("div", { class: "kpi-grid" },
        kpiCard("Orders", String(sales.length), I.receipt, "c-gold"),
        kpiCard("Net Revenue", money(revenue), I.cash, "c-sage"),
        kpiCard("Tax Collected", money(tax), I.tag, "c-accent"),
        kpiCard("Discounts Given", money(disc), I.tag, "c-alert"),
        kpiCard("Avg Order Value", money(avg), I.chart, "c-gold"),
      ));

      /* Top-selling items */
      const qtyBy = {};
      const revBy = {};
      sales.forEach(s => s.items.forEach(it => {
        qtyBy[it.item_id] = (qtyBy[it.item_id] || 0) + it.quantity;
        revBy[it.item_id] = round2((revBy[it.item_id] || 0) + it.line_total);
      }));
      const top = Object.keys(qtyBy)
        .map(id => ({ id, qty: qtyBy[id], rev: revBy[id] }))
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 6);

      const chartHost = el("div", { class: "chart" });
      const maxQty = top.length ? top[0].qty : 0;
      top.forEach(t => {
        const m = menuById(t.id);
        const row = el("div", { class: "bar-row" },
          el("div", { class: "bar-label" }, m ? m.name : t.id),
          el("div", { class: "bar-track" }, el("div", { class: "bar-fill" })),
          el("div", { class: "bar-val" }, String(t.qty)),
        );
        chartHost.appendChild(row);
        const fill = row.querySelector(".bar-fill");
        requestAnimationFrame(() => requestAnimationFrame(() => {
          fill.style.width = (maxQty ? Math.round((t.qty / maxQty) * 100) : 0) + "%";
        }));
      });
      hostAll.appendChild(el("div", { class: "card card-pad" },
        el("div", { class: "section-title", style: "margin-top:0" }, ico(I.chart), "Top-Selling Items (by quantity)"),
        top.length ? chartHost : el("div", { class: "empty" }, ico(I.cup), el("h4", {}, "No sales " + (scope === "today" ? "today" : "on record")), el("p", {}, "Completed orders will appear here.")),
        el("p", { class: "legend-note" }, "Bar length shows quantity share · value = units sold"),
      ));

      /* Revenue breakdown table */
      const revHost = el("div", { class: "card card-pad" });
      const revTitle = el("div", { class: "section-title", style: "margin-top:0" }, ico(I.cash), "Revenue Breakdown");
      revHost.appendChild(revTitle);
      if (!top.length) {
        revHost.appendChild(el("p", { class: "note" }, ico(I.info), "Nothing to break down yet."));
      } else {
        const t = el("table", { class: "data" },
          el("thead", {}, el("tr", {},
            el("th", {}, "Item"), el("th", { class: "num" }, "Units"), el("th", { class: "num" }, "Revenue"), el("th", { class: "num" }, "Share"),
          )),
          el("tbody", {}, top.map(x => {
            const m = menuById(x.id);
            const share = revenue ? Math.round((x.rev / revenue) * 100) : 0;
            return el("tr", {},
              el("td", {}, m ? m.name : x.id),
              el("td", { class: "num" }, String(x.qty)),
              el("td", { class: "num" }, money(x.rev)),
              el("td", { class: "num" }, share + "%"),
            );
          })),
        );
        const wrap = el("div", { class: "table-wrap" });
        wrap.appendChild(t);
        revHost.appendChild(wrap);
      }
      hostAll.appendChild(revHost);

      /* Text summary export */
      const summary = buildSalesSummary(sales, scope === "today" ? "Today" : "All-Time");
      const txtCard = el("div", { class: "card card-pad stack" },
        el("div", { class: "section-title", style: "margin-top:0" }, ico(I.file), "Sales Summary Export"),
        el("pre", { class: "receipt-card", style: "max-height:200px" }, summary),
        el("div", { class: "receipt-actions" },
          el("button", {
            class: "btn btn-primary", type: "button",
            onclick: () => {
              downloadText("brewandbyte_sales_" + (scope === "today" ? "today" : "alltime") + ".txt", summary);
              toast("Sales summary downloaded");
            },
          }, ico(I.download), "Download .txt"),
        ),
      );
      hostAll.appendChild(txtCard);

      /* Excel export */
      const exCard = el("div", { class: "card card-pad" },
        el("div", { class: "export-card" },
          el("div", { class: "ex-ico" }, ico(I.file)),
          el("div", {},
            el("h4", {}, "Excel Export"),
            el("p", {}, "Four sheets: overview & KPIs, full sales records, customer records and live menu & inventory."),
            el("div", { class: "ex-sheets" },
              el("span", {}, "Overview"), el("span", {}, "Sales Records"), el("span", {}, "Customer Records"), el("span", {}, "Menu & Inventory"),
            ),
          ),
          el("div", { style: "margin-left:auto" },
            el("button", {
              class: "btn btn-soft", type: "button",
              onclick: exportExcel,
            }, ico(I.download), "Download Excel (.xlsx)"),
          ),
        ),
      );
      hostAll.appendChild(exCard);
    }

    function buildSalesSummary(sales, scopeLabel) {
      const revenue = round2(sales.reduce((s, o) => s + o.grand_total, 0));
      const tax = round2(sales.reduce((s, o) => s + o.tax_amount, 0));
      const disc = round2(sales.reduce((s, o) => s + o.discount_amount, 0));
      const lines = [
        "==========================================================",
        "  BREW & BYTE CAFE — SALES SUMMARY (" + scopeLabel.toUpperCase() + ")",
        "  Generated " + new Date().toLocaleString(),
        "==========================================================",
        "",
        "Orders          : " + String(sales.length).padStart(4),
        "Net Revenue     : " + money(revenue).padStart(10),
        "Tax Collected : " + money(tax).padStart(10),
        "Discounts Given: " + money(disc).padStart(10),
        "Avg Order Value: " + money(sales.length ? round2(revenue / sales.length) : 0).padStart(10),
        "",
        "----------------------------------------------------------",
        "ORDER DETAILS",
        "----------------------------------------------------------",
      ];
      sales.slice().sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)).forEach(s => {
        lines.push(s.order_id + "  " + fmtDateTime(s.timestamp) + "  " + s.customer_name + "  " + money(s.grand_total).padStart(8));
        s.items.forEach(it => lines.push("    " + it.quantity + " × " + it.name.padEnd(20) + " " + money(it.line_total).padStart(8)));
      });
      lines.push("", "----------------------------------------------------------", "END OF REPORT");
      return lines.join("\n");
    }

    function exportExcel() {
      if (typeof XLSX === "undefined") {
        toast("Excel export unavailable — SheetJS library failed to load.", "error");
        return;
      }
      try {
        const wb = XLSX.utils.book_new();

        const totalRevenue = round2(DB.sales.reduce((s, o) => s + o.grand_total, 0));
        const totalTax = round2(DB.sales.reduce((s, o) => s + o.tax_amount, 0));
        const totalDiscounts = round2(DB.sales.reduce((s, o) => s + o.discount_amount, 0));
        const totalItems = DB.sales.reduce((s, o) => s + o.items.reduce((n, it) => n + it.quantity, 0), 0);
        const overviewRows = [
          { field: "Brew & Byte Cafe — Overview", value: "" },
          { field: "Report generated", value: new Date().toLocaleString() },
          { field: "", value: "" },
          { field: "Metric", value: "Value" },
          { field: "Total orders", value: DB.sales.length },
          { field: "Net revenue", value: totalRevenue },
          { field: "Tax collected", value: totalTax },
          { field: "Discounts given", value: totalDiscounts },
          { field: "Items sold", value: totalItems },
          { field: "Avg order value", value: DB.sales.length ? round2(totalRevenue / DB.sales.length) : 0 },
          { field: "Registered customers", value: DB.customers.length },
          { field: "Low-stock items", value: DB.menu.filter(m => m.stock <= LOW_STOCK_THRESHOLD).length },
          { field: "", value: "" },
          { field: "TOP SELLERS", value: "" },
        ];
        const soldPerItem = {};
        DB.sales.forEach(o => o.items.forEach(it => {
          soldPerItem[it.name] = (soldPerItem[it.name] || 0) + it.quantity;
        }));
        Object.keys(soldPerItem).sort((a, b) => soldPerItem[b] - soldPerItem[a])
          .slice(0, 5)
          .forEach((name, i) => overviewRows.push({ field: (i + 1) + ". " + name, value: soldPerItem[name] + " sold" }));

        const ovSheet = XLSX.utils.json_to_sheet(overviewRows);
        ovSheet["!cols"] = [{ wch: 28 }, { wch: 22 }];
        XLSX.utils.book_append_sheet(wb, ovSheet, "Overview");

        const salesRows = DB.sales.map(s => ({
          order_id: s.order_id,
          customer_id: s.customer_id || "",
          customer_name: s.customer_name,
          customer_phone: s.customer_phone || "",
          timestamp: new Date(s.timestamp).toLocaleString(),
          subtotal: s.subtotal,
          discount_percent: s.discount_percent,
          discount_amount: s.discount_amount,
          tax_amount: s.tax_amount,
          grand_total: s.grand_total,
          items: s.items.map(it => it.quantity + "x " + it.name).join("; "),
        }));
        const custRows = DB.customers.map(c => ({
          customer_id: c.customer_id, name: c.name, phone: c.phone, email: c.email || "",
          joined_on: fmtDate(c.joined_on), total_orders: c.total_orders,
          total_spent: c.total_spent, loyalty_points: c.loyalty_points,
        }));
        const menuRows = DB.menu.map(m => ({
          item_id: m.item_id, name: m.name, category: m.category,
          price: m.price, stock: m.stock,
          status: m.stock <= LOW_STOCK_THRESHOLD ? "LOW STOCK" : "OK",
        }));

        const salesSheet = XLSX.utils.json_to_sheet(salesRows);
        salesSheet["!cols"] = [
          { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 16 }, { wch: 22 },
          { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 50 },
        ];
        const custSheet = XLSX.utils.json_to_sheet(custRows);
        custSheet["!cols"] = [
          { wch: 12 }, { wch: 16 }, { wch: 16 }, { wch: 24 },
          { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 },
        ];
        const menuSheet = XLSX.utils.json_to_sheet(menuRows);
        menuSheet["!cols"] = [{ wch: 10 }, { wch: 22 }, { wch: 12 }, { wch: 8 }, { wch: 8 }, { wch: 12 }];

        XLSX.utils.book_append_sheet(wb, salesSheet, "Sales Records");
        XLSX.utils.book_append_sheet(wb, custSheet, "Customer Records");
        XLSX.utils.book_append_sheet(wb, menuSheet, "Menu & Inventory");

        const d = new Date();
        const stamp = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
        XLSX.writeFile(wb, "BrewByte_Report_" + stamp + ".xlsx");
        toast("Excel workbook exported (4 sheets)");
      } catch (err) {
        console.error(err);
        toast("Excel export failed: " + err.message, "error");
      }
    }

    renderPills();
    renderReports();
  }

  /* ---------- shared small helpers (customer.js defines these too, but
     this file stays self-contained) ---------- */
  function emptyState(title, sub, svg) {
    return el("div", { class: "empty" }, ico(svg),
      el("h4", {}, title),
      el("p", {}, sub));
  }

  window.mountAdmin = mountAdmin;
})();
