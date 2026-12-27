/* ============================================================
   Brew & Byte Cafe — UI helpers
   Toasts, modals, escape, misc.
   ============================================================ */

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
    else if (k === "value") n.value = v;
    else if (k === "dataset") Object.assign(n.dataset, v);
    else if (v !== false) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.appendChild(typeof kid === "string" || typeof kid === "number" ? document.createTextNode(String(kid)) : kid);
  }
  return n;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- Toasts ---------- */
function toast(msg, type = "success") {
  const root = document.getElementById("toasts");
  const t = el("div", { class: "toast " + type, role: "status" });
  t.innerHTML = (type === "success" ? I.check : I.alert) + "<span>" + esc(msg) + "</span>";
  root.appendChild(t);
  setTimeout(() => {
    t.classList.add("out");
    setTimeout(() => t.remove(), 300);
  }, 3200);
}

/* ---------- Modals ---------- */
function openModal(title, bodyNode, { wide = false, onClose = null } = {}) {
  const root = document.getElementById("modal-root");
  const closeBtn = el("button", { class: "modal-close", "aria-label": "Close", onclick: close }, el("span", { html: I.x }));

  const head = el("div", { class: "modal-head" },
    el("h3", { class: "modal-title" }, title),
    closeBtn,
  );
  const modal = el("div", { class: "modal" + (wide ? " modal-wide" : ""), role: "dialog", "aria-modal": "true" },
    head,
    el("div", { class: "modal-body" }, bodyNode),
  );
  const backdrop = el("div", { class: "modal-backdrop" }, modal);
  backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
  document.addEventListener("keydown", onKey);
  function onKey(e) { if (e.key === "Escape") close(); }
  root.appendChild(backdrop);

  function close() {
    backdrop.style.transition = "opacity .18s ease";
    backdrop.style.opacity = "0";
    setTimeout(() => {
      backdrop.remove();
      document.removeEventListener("keydown", onKey);
      if (onClose) onClose();
    }, 180);
  }
  return { close, backdrop, modal };
}

/* ---------- Confirm dialog ---------- */
function confirmDialog(message, { danger = true } = {}) {
  return new Promise(resolve => {
    const body = el("div", { class: "confirm-body" },
      el("p", {}, message),
    );
    const btns = el("div", { class: "modal-actions" });
    const cancel = el("button", { class: "btn btn-ghost", onclick: () => { m.close(); resolve(false); } }, "Cancel");
    const ok = el("button", { class: "btn " + (danger ? "btn-danger" : "btn-primary"), onclick: () => { m.close(); resolve(true); } }, "Confirm");
    btns.append(cancel, ok);
    body.appendChild(btns);
    const m = openModal("Please confirm", body, { onClose: () => resolve(false) });
    ok.focus();
  });
}

/* ---------- Downloads ---------- */
function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Number/date helpers ---------- */
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
function fmtDateTime(iso) { return fmtDate(iso) + ", " + fmtTime(iso); }

function isToday(iso) {
  const d = new Date(iso), now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

/* ---------- Form fields (used across portals) ---------- */
function inputField(label, opts = {}, node) {
  const f = el("div", { class: "field" });
  if (label) f.appendChild(el("label", {}, label));
  const input = node || el("input", { class: "input", type: "text" });
  for (const [k, v] of Object.entries(opts)) if (k !== "node") input[k] = v;
  f.appendChild(input);
  return { field: f, input };
}
