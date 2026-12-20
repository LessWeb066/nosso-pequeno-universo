"use strict";
/* Nosso Pequeno Universo — Igor & Yasmin
   Cartas sincronizadas via Supabase (REST, sem biblioteca): o que um escreve
   aparece no celular do outro. O localStorage vira espelho/fallback offline. */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Storage (localStorage) ---------- */
const LetterStore = (() => {
  const KEY = "npu-cartas-v1";
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const write = (list) => localStorage.setItem(KEY, JSON.stringify(list));
  return {
    getAll: () => read(),
    create(letter) { const l = read(); l.push(letter); write(l); return letter; },
    update(id, patch) { const l = read().map(x => x.id === id ? { ...x, ...patch, updatedAt: Date.now() } : x); write(l); return l.find(x => x.id === id); },
    delete(id) { write(read().filter(x => x.id !== id)); },
    updatePosition(id, x, y, z) { return this.update(id, { x, y, z }); },
    replaceAll(list) { write(list); },
  };
})();

/* ---------- Supabase (cartas na nuvem) ---------- */
const Supabase = (() => {
  const URL = "https://fnimyzvwhmexgdkcskft.supabase.co";
  const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZuaW15enZ3aG1leGdka2Nza2Z0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc4MDYzMDYsImV4cCI6MjExMzM4MjMwNn0.U-k7UyntPEkHwmU0B93eryryGF6dxKVYM87VyKHv4QY"; // chave pública (anon), protegida pelas policies RLS
  async function req(path, opts = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(URL + "/rest/v1/" + path, {
        ...opts,
        signal: ctrl.signal,
        headers: {
          apikey: ANON_KEY,
          Authorization: "Bearer " + ANON_KEY,
          "Content-Type": "application/json",
          ...(opts.headers || {}),
        },
      });
      if (!res.ok) throw new Error("Supabase HTTP " + res.status);
      return res.status === 204 ? null : res.json();
    } finally { clearTimeout(timer); }
  }
  const rep = { Prefer: "return=representation" };
  return {
    list: () => req("letters?select=*&order=created_at.asc"),
    create: row => req("letters", { method: "POST", headers: rep, body: JSON.stringify(row) }).then(r => r[0]),
    update: (id, row) => req("letters?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: rep, body: JSON.stringify(row) }).then(r => r[0]),
    remove: id => req("letters?id=eq." + encodeURIComponent(id), { method: "DELETE" }),
  };
})();

const rowToLetter = r => ({
  id: r.id, author: r.author, title: r.title || "", text: r.body || "",
  skin: r.color || "skin-branco",
  rotation: +r.rotation || 0, x: +r.x || 16, y: +r.y || 16, z: +r.z || 1,
  createdAt: Date.parse(r.created_at) || Date.now(),
  updatedAt: Date.parse(r.updated_at) || Date.now(),
});
const letterToRow = (l, withId = false) => ({
  ...(withId ? { id: l.id, created_at: new Date(l.createdAt).toISOString() } : {}),
  author: l.author, title: l.title || null, body: l.text, color: l.skin,
  rotation: l.rotation, x: l.x, y: l.y, z: l.z,
  updated_at: new Date().toISOString(),
});

/* fila de operações pendentes (offline): tenta de novo no polling */
const Pending = (() => {
  const KEY = "npu-pendentes-v1";
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const write = l => localStorage.setItem(KEY, JSON.stringify(l));
  return {
    all: read,
    add(op) { const l = read(); l.push(op); write(l); },
    clear() { write([]); },
  };
})();

let online = true;
function setOnline(v) {
  online = v;
  const el = document.getElementById("syncStatus");
  if (el) { el.hidden = v; el.textContent = v ? "" : "sem conexão agora — a carta ficou salva neste celular e sincroniza quando a internet voltar"; }
}
async function runOp(op) {
  if (op.op === "create") await Supabase.create(op.row);
  else if (op.op === "update") await Supabase.update(op.id, op.row);
  else if (op.op === "delete") await Supabase.remove(op.id);
}
async function syncOp(op) {
  try { await runOp(op); setOnline(true); }
  catch { Pending.add(op); setOnline(false); }
}
async function flushPending() {
  const ops = Pending.all();
  if (!ops.length) return true;
  try {
    for (const op of ops) await runOp(op);
    Pending.clear(); setOnline(true); return true;
  } catch { setOnline(false); return false; }
}
const syncCreate = letter => syncOp({ op: "create", row: letterToRow(letter, true) });
const syncUpdate = letter => letter && syncOp({ op: "update", id: letter.id, row: letterToRow(letter) });
const syncDelete = id => syncOp({ op: "delete", id });

/* posição do arrastar: PATCH com debounce por carta */
const posTimers = new Map();
const dirtyIds = new Set();
function syncPosition(letter) {
  dirtyIds.add(letter.id);
  clearTimeout(posTimers.get(letter.id));
  posTimers.set(letter.id, setTimeout(async () => {
    await syncOp({ op: "update", id: letter.id, row: { x: letter.x, y: letter.y, z: letter.z, updated_at: new Date().toISOString() } });
    dirtyIds.delete(letter.id);
  }, 600));
}

const Prefs = (() => {
  const KEY = "npu-prefs-v1";
  const defaults = { bg: "#fff7f8", accent: "#d97b9c", cardSize: 200 };
  return {
    defaults,
    load() { try { return { ...defaults, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { return { ...defaults }; } },
    save(p) { localStorage.setItem(KEY, JSON.stringify(p)); },
  };
})();

/* ---------- Contadores ---------- */
function tickCounters() {
  const now = Date.now();
  document.querySelectorAll("[data-counter]").forEach(grid => {
    const start = new Date(grid.dataset.counter).getTime();
    let diff = Math.max(0, now - start);
    const days = Math.floor(diff / 86400000); diff -= days * 86400000;
    const hours = Math.floor(diff / 3600000); diff -= hours * 3600000;
    const minutes = Math.floor(diff / 60000); diff -= minutes * 60000;
    const seconds = Math.floor(diff / 1000);
    const values = { days, hours, minutes, seconds };
    grid.querySelectorAll(".num").forEach(el => {
      const v = String(values[el.dataset.unit]).padStart(2, "0");
      if (el.textContent !== v) {
        el.textContent = v;
        if (!reducedMotion) { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }
      }
    });
  });
}
tickCounters();
setInterval(tickCounters, 1000);

/* ---------- Reveal on scroll ---------- */
const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); } });
}, { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

/* ---------- Cartas espalhadas ---------- */
const board = document.getElementById("board");
const emptyState = document.getElementById("emptyState");
const SKINS = ["skin-branco", "skin-rosado", "skin-rosa", "skin-branco"];
let topZ = 1;
let draggingId = null;

const fmtDate = ts => new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(ts);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function randomSpot(cardW) {
  const bw = board.clientWidth, bh = board.clientHeight;
  return {
    x: clamp(Math.random() * (bw - cardW - 24) + 12, 8, Math.max(8, bw - cardW - 8)),
    y: clamp(Math.random() * (bh - 300) + 24, 16, Math.max(16, bh - 260)),
    rotation: Math.round((Math.random() * 8 - 4) * 10) / 10,
  };
}

function renderLetter(letter, appearing = false) {
  board.querySelector(`[data-id="${letter.id}"]`)?.remove();
  const el = document.createElement("article");
  el.className = `card ${letter.skin}` + (appearing && !reducedMotion ? " appearing" : "");
  el.dataset.id = letter.id;
  el.style.left = letter.x + "px"; el.style.top = letter.y + "px";
  el.style.zIndex = letter.z;
  el.style.transform = `rotate(${letter.rotation}deg)`;
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-label", `Carta de ${letter.author}${letter.title ? ": " + letter.title : ""}. Pressione Enter para abrir.`);

  const tape = document.createElement("span"); tape.className = "tape"; tape.setAttribute("aria-hidden", "true");
  el.appendChild(tape);

  if (letter.title) { const h = document.createElement("h4"); h.textContent = letter.title; el.appendChild(h); }
  const text = document.createElement("p"); text.className = "card-text"; text.textContent = letter.text; el.appendChild(text);
  const sign = document.createElement("p"); sign.className = "card-sign"; sign.textContent = letter.author; el.appendChild(sign);
  const date = document.createElement("p"); date.className = "card-date"; date.textContent = fmtDate(letter.createdAt); el.appendChild(date);

  const menuBtn = document.createElement("button");
  menuBtn.type = "button"; menuBtn.className = "card-menu-btn"; menuBtn.textContent = "⋯";
  menuBtn.setAttribute("aria-label", "Opções da carta"); menuBtn.setAttribute("aria-haspopup", "menu");
  el.appendChild(menuBtn);

  menuBtn.addEventListener("pointerdown", e => e.stopPropagation());
  menuBtn.addEventListener("click", e => { e.stopPropagation(); toggleMenu(el, letter); });
  el.addEventListener("dblclick", () => openLetter(letter));
  el.addEventListener("keydown", e => { if (e.key === "Enter") openLetter(letter); });

  makeDraggable(el, letter);
  board.appendChild(el);
  updateEmpty();
  return el;
}

function updateEmpty() {
  emptyState.style.display = LetterStore.getAll().length ? "none" : "";
}

function refreshBoard() {
  board.querySelectorAll(".card").forEach(c => c.remove());
  const letters = LetterStore.getAll();
  topZ = letters.reduce((m, l) => Math.max(m, l.z || 1), 1);
  letters.forEach(l => renderLetter(l));
  updateEmpty();
}

function clampAllCards() {
  LetterStore.getAll().forEach(l => {
    const el = board.querySelector(`[data-id="${l.id}"]`);
    if (!el) return;
    const x = clamp(l.x, 4, Math.max(4, board.clientWidth - el.offsetWidth - 4));
    const y = clamp(l.y, 12, Math.max(12, board.clientHeight - 90));
    if (x !== l.x || y !== l.y) { LetterStore.updatePosition(l.id, x, y, l.z); el.style.left = x + "px"; el.style.top = y + "px"; syncPosition({ ...l, x, y }); }
  });
}

/* arrastar com Pointer Events (mouse + toque) */
function makeDraggable(el, letter) {
  let startX, startY, origX, origY, dragging = false, moved = false, lastTap = 0;
  el.addEventListener("pointerdown", e => {
    if (e.target.closest(".card-menu-btn,.card-menu")) return;
    dragging = true; moved = false; draggingId = letter.id;
    startX = e.clientX; startY = e.clientY;
    origX = parseFloat(el.style.left); origY = parseFloat(el.style.top);
    el.setPointerCapture(e.pointerId);
    el.style.zIndex = ++topZ;
    el.classList.add("dragging");
    el.style.transform = `rotate(${letter.rotation / 2}deg) scale(1.03)`;
  });
  el.addEventListener("pointermove", e => {
    if (!dragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
    el.style.left = clamp(origX + dx, -el.offsetWidth * .35, board.clientWidth - el.offsetWidth * .65) + "px";
    el.style.top = clamp(origY + dy, 8, board.clientHeight - 70) + "px";
  });
  const end = () => {
    if (!dragging) return;
    dragging = false; draggingId = null;
    el.classList.remove("dragging");
    el.style.transform = `rotate(${letter.rotation}deg)`;
    const x = parseFloat(el.style.left), y = parseFloat(el.style.top);
    Object.assign(letter, { x, y, z: topZ });
    LetterStore.updatePosition(letter.id, x, y, topZ);
    syncPosition(letter);
    if (!moved) { // toque duplo no celular abre a carta
      const now = Date.now();
      if (now - lastTap < 350) openLetter(LetterStore.getAll().find(l => l.id === letter.id) || letter);
      lastTap = now;
    }
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}

/* menu da carta */
function closeMenus() { board.querySelectorAll(".card-menu").forEach(m => m.remove()); }
document.addEventListener("click", e => { if (!e.target.closest(".card-menu,.card-menu-btn")) closeMenus(); });

function toggleMenu(el, letter) {
  const existing = el.querySelector(".card-menu");
  closeMenus();
  if (existing) return;
  const menu = document.createElement("div");
  menu.className = "card-menu"; menu.setAttribute("role", "menu");
  const items = [
    ["Abrir carta", () => openLetter(current(letter.id))],
    ["Editar", () => startEdit(current(letter.id))],
    ["Trocar aparência", () => {
      const l = current(letter.id);
      const next = SKINS[(SKINS.indexOf(l.skin) + 1) % SKINS.length];
      syncUpdate(LetterStore.update(l.id, { skin: next })); refreshBoard();
    }],
    ["Trazer pra frente", () => {
      syncUpdate(LetterStore.update(letter.id, { z: ++topZ })); refreshBoard();
    }],
    ["Excluir", () => askDelete(letter.id), "danger"],
  ];
  items.forEach(([label, fn, cls]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; if (cls) b.className = cls;
    b.addEventListener("click", e => { e.stopPropagation(); closeMenus(); fn(); });
    menu.appendChild(b);
  });
  el.appendChild(menu);
}
const current = id => LetterStore.getAll().find(l => l.id === id);

/* ---------- Modais ---------- */
function openModal(id) {
  const m = document.getElementById(id);
  m.hidden = false;
  m.querySelector("button:not([hidden])")?.focus();
}
function closeModal(m) { m.hidden = true; }
document.querySelectorAll(".modal").forEach(m => {
  m.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeModal(m)));
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") document.querySelectorAll(".modal:not([hidden])").forEach(closeModal);
});

function openLetter(letter) {
  if (!letter) return;
  document.getElementById("modalTitle").textContent = letter.title || "Carta";
  document.getElementById("modalText").textContent = letter.text;
  document.getElementById("modalSign").textContent = letter.author;
  document.getElementById("modalDate").textContent = fmtDate(letter.createdAt);
  const card = document.getElementById("modalCard");
  card.className = "modal-card " + letter.skin;
  openModal("letterModal");
}

let pendingDeleteId = null;
function askDelete(id) { pendingDeleteId = id; openModal("deleteModal"); }
document.getElementById("confirmDelete").addEventListener("click", () => {
  if (pendingDeleteId) { LetterStore.delete(pendingDeleteId); syncDelete(pendingDeleteId); pendingDeleteId = null; refreshBoard(); }
  closeModal(document.getElementById("deleteModal"));
});

/* ---------- Editor ---------- */
const form = document.getElementById("letterForm");
const titleInput = document.getElementById("letterTitle");
const textInput = document.getElementById("letterText");
const charCount = document.getElementById("charCount");
const formError = document.getElementById("formError");
const submitBtn = form.querySelector("button[type=submit]");
let editingId = null;

textInput.addEventListener("input", () => { charCount.textContent = `${textInput.value.length} / 2000`; });

function startEdit(letter) {
  if (!letter) return;
  editingId = letter.id;
  form.querySelector(`input[name=author][value="${letter.author}"]`).checked = true;
  titleInput.value = letter.title || "";
  textInput.value = letter.text;
  charCount.textContent = `${letter.text.length} / 2000`;
  submitBtn.textContent = "Salvar alterações";
  document.getElementById("cartas").scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  textInput.focus();
}

form.addEventListener("submit", e => {
  e.preventDefault();
  const text = textInput.value.trim();
  if (!text) {
    formError.textContent = "Escreve algo primeiro.";
    formError.hidden = false; textInput.focus(); return;
  }
  formError.hidden = true;
  const author = form.querySelector("input[name=author]:checked").value;
  const title = titleInput.value.trim();

  if (editingId) {
    syncUpdate(LetterStore.update(editingId, { author, title, text }));
    editingId = null; submitBtn.textContent = "Enviar";
    refreshBoard();
  } else {
    const cardW = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--card-w")) || 200;
    const spot = randomSpot(Math.min(cardW, board.clientWidth * .82));
    const letter = {
      id: (crypto.randomUUID ? crypto.randomUUID() : "c" + Date.now() + Math.random().toString(16).slice(2)),
      author, title, text,
      createdAt: Date.now(), updatedAt: Date.now(),
      skin: SKINS[Math.floor(Math.random() * SKINS.length)],
      rotation: spot.rotation, x: spot.x, y: spot.y, z: ++topZ,
    };
    LetterStore.create(letter);
    syncCreate(letter);
    renderLetter(letter, true);
    board.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
  }
  form.reset();
  form.querySelector("input[name=author][value=Igor]").checked = true;
  charCount.textContent = "0 / 2000";
});

/* ---------- Personalização ---------- */
let prefs = Prefs.load();
/* Fundo sempre claro rosê: ignora/migra qualquer pref salva escura
   (ex.: marrom/vinho de versão antiga ou dark forçado) e limita a
   personalização a cores claras, clareando o que for escuro demais. */
function lightBg(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return Prefs.defaults.bg;
  let [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  const lum = () => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum() < 0.55 || ["f5f0e9", "c99a9c"].includes(m[1].toLowerCase())) return Prefs.defaults.bg; // escuro/antigo salvo: volta pro rosê
  while (lum() < 0.86) { r += (255 - r) * .35; g += (255 - g) * .35; b += (255 - b) * .35; }
  return "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
}
prefs.bg = lightBg(prefs.bg);
if (prefs.cardSize > 260) prefs.cardSize = Prefs.defaults.cardSize;
Prefs.save(prefs);
const prefBg = document.getElementById("prefBg");
const prefAccent = document.getElementById("prefAccent");
const prefCardSize = document.getElementById("prefCardSize");

function applyPrefs() {
  document.documentElement.style.setProperty("--bg", prefs.bg);
  document.documentElement.style.setProperty("--rose", prefs.accent);
  document.documentElement.style.setProperty("--card-w", prefs.cardSize + "px");
  prefBg.value = prefs.bg; prefAccent.value = prefs.accent;
  prefCardSize.value = prefs.cardSize;
}
function savePrefs() { Prefs.save(prefs); applyPrefs(); }

document.getElementById("settingsBtn").addEventListener("click", () => openModal("settingsPanel"));
prefBg.addEventListener("input", () => { prefs.bg = lightBg(prefBg.value); savePrefs(); });
prefAccent.addEventListener("input", () => { prefs.accent = prefAccent.value; savePrefs(); });
prefCardSize.addEventListener("input", () => { prefs.cardSize = +prefCardSize.value; savePrefs(); });
document.getElementById("resetPrefsBtn").addEventListener("click", () => { prefs = { ...Prefs.defaults }; savePrefs(); });
document.getElementById("reorganizeBtn").addEventListener("click", () => {
  const cardW = Math.min(prefs.cardSize, board.clientWidth * .82);
  LetterStore.getAll().forEach(l => {
    const s = randomSpot(cardW);
    syncUpdate(LetterStore.update(l.id, { x: s.x, y: s.y, rotation: s.rotation }));
  });
  refreshBoard();
  closeModal(document.getElementById("settingsPanel"));
  board.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
});

addEventListener("resize", clampAllCards);

/* ---------- sincronização com a nuvem ---------- */
const MIGRATED_KEY = "npu-migrado-v1";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function initSync() {
  try {
    await flushPending();
    const remote = (await Supabase.list()).map(rowToLetter);
    if (!localStorage.getItem(MIGRATED_KEY)) {
      // primeira vez neste celular: sobe as cartas locais que ainda não estão na nuvem
      const remoteIds = new Set(remote.map(l => l.id));
      for (const l of LetterStore.getAll()) {
        if (remoteIds.has(l.id)) continue;
        if (!UUID_RE.test(l.id)) l.id = crypto.randomUUID();
        remote.push(rowToLetter(await Supabase.create(letterToRow(l, true))));
      }
      localStorage.setItem(MIGRATED_KEY, "1");
    }
    LetterStore.replaceAll(remote);
    setOnline(true);
    refreshBoard();
  } catch { setOnline(false); /* fica com o espelho local */ }
}

async function pollSync() {
  if (document.hidden || draggingId || editingId) return;
  if (board.querySelector(".card-menu") || document.querySelector(".modal:not([hidden])")) return;
  if (!(await flushPending())) return; // offline: não sobrescreve o local
  try {
    const remote = (await Supabase.list()).map(rowToLetter);
    const local = LetterStore.getAll();
    // carta sendo arrastada ou com posição pendente: mantém a versão local dela
    const merged = remote.map(r => (r.id === draggingId || dirtyIds.has(r.id))
      ? (local.find(l => l.id === r.id) || r) : r);
    if (JSON.stringify(merged) !== JSON.stringify(local)) {
      LetterStore.replaceAll(merged);
      refreshBoard();
    }
    setOnline(true);
  } catch { setOnline(false); }
}

/* ---------- início ---------- */
applyPrefs();
refreshBoard(); // mostra o espelho local na hora
initSync();     // depois busca/migra na nuvem
setInterval(pollSync, 15000);
