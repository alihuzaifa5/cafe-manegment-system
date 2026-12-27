/* ============================================================
   Brew & Byte Cafe — Thermal receipt
   HTML receipt preview + plain-text download.
   Shared by customer checkout and staff POS.
   ============================================================ */

function buildReceiptText(order) {
  const L = [];
  const pad = (l, r, w = 42) => {
    const gap = Math.max(1, w - l.length - r.length);
    return l + " ".repeat(gap) + r;
  };
  L.push("=======================================");
  L.push("        BREW & BYTE CAFE");
  L.push("        Freshly brewed. Code-driven.");
  L.push("=======================================");
  L.push(pad("Order:", order.order_id));
  L.push(pad("Date:", fmtDateTime(order.timestamp)));
  L.push(pad("Served to:", order.customer_name || "Walk-in Guest"));
  if (order.customer_phone) L.push(pad("Phone:", order.customer_phone));
  L.push("---------------------------------------");
  order.items.forEach(it => {
    L.push(pad(it.quantity + " x " + it.name, ""));
    L.push(pad("   @ " + money(it.unit_price), money(it.line_total)));
  });
  L.push("---------------------------------------");
  L.push(pad("Subtotal", money(order.subtotal)));
  if (order.discount_amount > 0) {
    L.push(pad("Discount (" + order.discount_percent + "%)", "- " + money(order.discount_amount)));
  }
  L.push(pad("Tax (5%)", money(order.tax_amount)));
  L.push("=======================================");
  L.push(pad("TOTAL", money(order.grand_total), 46));
  if (order.loyalty_points_earned > 0) {
    L.push("");
    L.push(pad("Loyalty points earned: " + order.loyalty_points_earned));
  }
  L.push("");
  L.push("      Thank you — see you soon!");
  L.push("");
  L.push("* * * Brew & Byte Cafe * * *");
  L.push("=======================================");
  return L.join("\n");
}

function receiptTextFilename(order) {
  return "receipt_" + order.order_id + ".txt";
}

/* Printable HTML receipt preview */
function buildReceiptHTML(order) {
  const lines = order.items.map(it =>
    `<div class="r-item">
       <div class="ri-name">${esc(it.name)} <span class="ri-qty">${it.quantity} × ${money(it.unit_price)}</span></div>
       <div>${money(it.line_total)}</div>
     </div>`
  ).join("");

  const discountRow = order.discount_amount > 0
    ? `<div class="r-row"><span>Discount (${order.discount_percent}%)</span><span>−${money(order.discount_amount)}</span></div>`
    : "";

  const pointsRow = order.loyalty_points_earned > 0
    ? `<div class="r-points">★ ${order.loyalty_points_earned} loyalty points earned</div>`
    : "";

  return `<div class="receipt">
    <div class="r-title">BREW &amp; BYTE CAFE</div>
    <div class="r-sub">Freshly brewed. Code-driven.</div>
    <div class="r-meta">
      <span>Order ${esc(order.order_id)}</span>
      <span>${fmtDateTime(order.timestamp)}</span>
    </div>
    <div class="r-served">Served to: ${esc(order.customer_name || "Walk-in Guest")}${order.customer_phone ? " · " + esc(order.customer_phone) : ""}</div>
    <hr class="r-sep">
    ${lines}
    <hr class="r-sep">
    <div class="r-row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
    ${discountRow}
    <div class="r-row"><span>Tax (5%)</span><span>${money(order.tax_amount)}</span></div>
    <div class="r-total"><span>Total</span><span>${money(order.grand_total)}</span></div>
    ${pointsRow}
    <div class="r-cuts">✂ — — — — — — — — — — — — — — — — — — — — — — — — — — — —</div>
    <div class="r-thanks">Thank you — see you soon!</div>
  </div>`;
}

function showReceiptModal(order, { printable = true } = {}) {
  const wrap = el("div", { class: "receipt-wrap" },
    el("div", { class: "receipt-card", html: buildReceiptHTML(order) }),
  );

  const actions = el("div", { class: "receipt-actions" });
  const dl = el("button", { class: "btn btn-primary" }, el("span", { html: I.download }), el("span", {}, "Download .txt"));
  dl.addEventListener("click", () => {
    downloadText(receiptTextFilename(order), buildReceiptText(order));
    toast("Receipt " + order.order_id + " downloaded.");
  });
  actions.appendChild(dl);
  if (printable) {
    const printBtn = el("button", { class: "btn btn-soft" }, el("span", { html: I.print }), el("span", {}, "Print"));
    printBtn.addEventListener("click", () => {
      const w = window.open("", "_blank", "width=380,height=640");
      w.document.write(`<html><head><title>${esc(order.order_id)}</title>
        <style>
          body{font-family:'JetBrains Mono',monospace;background:#fff;padding:24px;color:#2C1B12;margin:0}
          .receipt{max-width:300px;margin:0 auto}
          .r-center{text-align:center}
          .r-title{font-size:20px;font-weight:800;text-align:center;letter-spacing:1px}
          .r-sub{font-size:10px;text-align:center;opacity:.6;margin-bottom:8px}
          .r-meta{display:flex;justify-content:space-between;font-size:10px;margin:8px 0}
          .r-served{font-size:11px;margin-bottom:8px}
          hr{border:none;border-top:1px dashed #999;margin:8px 0}
          .r-item{display:flex;justify-content:space-between;gap:10px;font-size:11px;margin:2px 0}
          .ri-name{font-weight:600}
          .ri-qty{opacity:.6;font-weight:400}
          .r-row{display:flex;justify-content:space-between;font-size:11px}
          .r-total{display:flex;justify-content:space-between;font-size:16px;font-weight:800;margin-top:4px}
          .r-points{display:inline-block;margin-top:6px;font-size:11px;font-weight:700}
          .r-cuts{text-align:center;font-size:11px;letter-spacing:2px;margin-top:10px;opacity:.5}
          .r-thanks{text-align:center;font-size:11px;margin-top:6px;opacity:.7}
        </style></head><body>${buildReceiptHTML(order)}</body></html>`);
      w.document.close();
      setTimeout(() => w.print(), 250);
    });
    actions.appendChild(printBtn);
  }

  openModal("Receipt · " + order.order_id,
    el("div", {}, wrap, actions),
    { wide: true });
}
