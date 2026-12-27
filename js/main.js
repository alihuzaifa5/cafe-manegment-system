/* ============================================================
   Brew & Byte Cafe — App entry point
   Landing / portal switcher + routing between the two portals.
   ============================================================ */
(function () {
  const ico = s => el("span", { html: s });
  const app = document.getElementById("app");

  const ARROW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;

  window.App = {
    goHome() { mountLanding(app); window.scrollTo(0, 0); },
    goCustomer() { mountCustomer(app); window.scrollTo(0, 0); },
    goAdmin() { mountAdmin(app); window.scrollTo(0, 0); },
  };

  /* ---------- Landing / portal switcher ---------- */
  function mountLanding(container) {
    container.innerHTML = "";

    const root = el("div", { class: "landing" });

    const brand = el("div", { class: "landing-brand" },
      el("div", { class: "logo-cup" }, ico(I.cup)),
      el("h1", { html: "Brew &amp; <em>Byte</em> Cafe" }),
      el("p", {}, "Artisan coffee, warm bakes and a fast, friendly counter. Order for pickup or manage the day behind the scenes."));

    const cards = el("div", { class: "portal-cards" },
      portalCard("customer", I.cart, "Customer Portal",
        "Browse the menu, build your order, redeem a promo code and pick it up at the counter. Your order history and loyalty points live here.",
        "Order Now", () => App.goCustomer()),
      portalCard("admin", I.shield, "Admin &amp; Staff",
        "Sign in to track the dashboard, manage menu and inventory, take counter orders at the POS and export sales reports.",
        "Staff Login", () => App.goAdmin()));

    const foot = el("div", { class: "landing-foot" }, ico(I.lock),
      el("span", { id: "conn-note" }, "Connecting to cafe backend…"));

    root.append(brand, cards, foot);
    container.appendChild(root);
  }

  function portalCard(kind, icon, title, desc, cta, onClick) {
    const card = el("div", { class: "portal-card " + kind, role: "button", tabindex: "0" });
    card.appendChild(el("div", { class: "pc-icon" }, ico(icon)));
    card.appendChild(el("h2", { html: title }));
    card.appendChild(el("p", {}, desc));
    const go = el("span", { class: "pc-go" }, cta, ico(ARROW));
    card.appendChild(go);
    card.addEventListener("click", onClick);
    card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } });
    return card;
  }

  document.addEventListener("DOMContentLoaded", async () => {
    try { await dataReady; } catch (e) { /* offline fallback already active */ }
    App.goHome();
    const note = document.getElementById("conn-note");
    if (note) {
      const on = typeof API_OK !== "undefined" && API_OK;
      note.textContent = on
        ? "Connected — orders sync with the cafe backend."
        : "Backend offline — using saved demo data in your browser.";
    }
  });
})();
