"use strict";
/* Nosso Pequeno Universo — Igor & Yasmin
   Camada de storage separada: hoje localStorage, amanhã pode virar Supabase
   sem mexer no resto do código (mesma interface getAll/create/update/delete/updatePosition). */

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
  };
})();

const Prefs = (() => {
  const KEY = "npu-prefs-v1";
  const defaults = { bg: "#f5f0e9", accent: "#c99a9c", cardSize: 240, particles: true };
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

/* ---------- Partículas discretas ---------- */
const canvas = document.getElementById("particles");
const ctx = canvas.getContext("2d");
let particles = [], particlesOn = true, rafId = null;
function resizeCanvas() { canvas.width = innerWidth; canvas.height = innerHeight; }
function seedParticles() {
  const n = Math.min(46, Math.floor(innerWidth / 28));
  particles = Array.from({ length: n }, () => ({
    x: Math.random() * canvas.width, y: Math.random() * canvas.height,
    r: 1 + Math.random() * 2.2, vy: -(.12 + Math.random() * .3),
    vx: (Math.random() - .5) * .18, a: .14 + Math.random() * .3,
    rose: Math.random() > .45,
  }));
}
function drawParticles() {
  if (!particlesOn) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const p of particles) {
    p.y += p.vy; p.x += p.vx + Math.sin(p.y / 60) * .12;
    if (p.y < -6) { p.y = canvas.height + 6; p.x = Math.random() * canvas.width; }
    if (p.x < -6) p.x = canvas.width + 6; if (p.x > canvas.width + 6) p.x = -6;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.rose ? `rgba(201,154,156,${p.a})` : `rgba(185,162,124,${p.a})`;
    ctx.fill();
  }
  rafId = requestAnimationFrame(drawParticles);
}
function setParticles(on) {
  particlesOn = on && !reducedMotion;
  canvas.style.display = particlesOn ? "" : "none";
  if (particlesOn && !rafId) drawParticles();
  if (!particlesOn && rafId) { cancelAnimationFrame(rafId); rafId = null; }
}
resizeCanvas(); seedParticles();
addEventListener("resize", () => { resizeCanvas(); seedParticles(); clampAllCards(); });

/* ---------- Cartas / mural ---------- */
const board = document.getElementById("board");
const emptyState = document.getElementById("emptyState");
const SKINS = ["skin-creme", "skin-branco", "skin-rosado", "skin-bege"];
let topZ = 1;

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
  const sign = document.createElement("p"); sign.className = "card-sign"; sign.textContent = `Com carinho, ${letter.author}`; el.appendChild(sign);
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
    if (x !== l.x || y !== l.y) { LetterStore.updatePosition(l.id, x, y, l.z); el.style.left = x + "px"; el.style.top = y + "px"; }
  });
}

/* arrastar com Pointer Events (mouse + toque) */
function makeDraggable(el, letter) {
  let startX, startY, origX, origY, dragging = false, moved = false, lastTap = 0;
  el.addEventListener("pointerdown", e => {
    if (e.target.closest(".card-menu-btn,.card-menu")) return;
    dragging = true; moved = false;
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
    dragging = false;
    el.classList.remove("dragging");
    el.style.transform = `rotate(${letter.rotation}deg)`;
    const x = parseFloat(el.style.left), y = parseFloat(el.style.top);
    Object.assign(letter, { x, y, z: topZ });
    LetterStore.updatePosition(letter.id, x, y, topZ);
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
      LetterStore.update(l.id, { skin: next }); refreshBoard();
    }],
    ["Trazer pra frente", () => {
      LetterStore.update(letter.id, { z: ++topZ }); refreshBoard();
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
  document.getElementById("modalTitle").textContent = letter.title || "Uma carta pra você";
  document.getElementById("modalText").textContent = letter.text;
  document.getElementById("modalSign").textContent = `Com carinho, ${letter.author}`;
  document.getElementById("modalDate").textContent = fmtDate(letter.createdAt);
  const card = document.getElementById("modalCard");
  card.className = "modal-card " + letter.skin;
  openModal("letterModal");
}

let pendingDeleteId = null;
function askDelete(id) { pendingDeleteId = id; openModal("deleteModal"); }
document.getElementById("confirmDelete").addEventListener("click", () => {
  if (pendingDeleteId) { LetterStore.delete(pendingDeleteId); pendingDeleteId = null; refreshBoard(); }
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
    formError.textContent = "Escreve alguma coisinha primeiro, nem que seja uma linha.";
    formError.hidden = false; textInput.focus(); return;
  }
  formError.hidden = true;
  const author = form.querySelector("input[name=author]:checked").value;
  const title = titleInput.value.trim();

  if (editingId) {
    LetterStore.update(editingId, { author, title, text });
    editingId = null; submitBtn.textContent = "Guardar carta";
    refreshBoard();
  } else {
    const cardW = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--card-w")) || 240;
    const spot = randomSpot(Math.min(cardW, board.clientWidth * .82));
    const letter = {
      id: (crypto.randomUUID ? crypto.randomUUID() : "c" + Date.now() + Math.random().toString(16).slice(2)),
      author, title, text,
      createdAt: Date.now(), updatedAt: Date.now(),
      skin: SKINS[Math.floor(Math.random() * SKINS.length)],
      rotation: spot.rotation, x: spot.x, y: spot.y, z: ++topZ,
    };
    LetterStore.create(letter);
    renderLetter(letter, true);
    board.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
  }
  form.reset();
  form.querySelector("input[name=author][value=Igor]").checked = true;
  charCount.textContent = "0 / 2000";
});

/* ---------- Personalização ---------- */
let prefs = Prefs.load();
const prefBg = document.getElementById("prefBg");
const prefAccent = document.getElementById("prefAccent");
const prefCardSize = document.getElementById("prefCardSize");
const prefParticles = document.getElementById("prefParticles");

function applyPrefs() {
  document.documentElement.style.setProperty("--bg", prefs.bg);
  document.documentElement.style.setProperty("--rose", prefs.accent);
  document.documentElement.style.setProperty("--card-w", prefs.cardSize + "px");
  prefBg.value = prefs.bg; prefAccent.value = prefs.accent;
  prefCardSize.value = prefs.cardSize; prefParticles.checked = prefs.particles;
  setParticles(prefs.particles);
}
function savePrefs() { Prefs.save(prefs); applyPrefs(); }

document.getElementById("settingsBtn").addEventListener("click", () => openModal("settingsPanel"));
prefBg.addEventListener("input", () => { prefs.bg = prefBg.value; savePrefs(); });
prefAccent.addEventListener("input", () => { prefs.accent = prefAccent.value; savePrefs(); });
prefCardSize.addEventListener("input", () => { prefs.cardSize = +prefCardSize.value; savePrefs(); });
prefParticles.addEventListener("change", () => { prefs.particles = prefParticles.checked; savePrefs(); });
document.getElementById("resetPrefsBtn").addEventListener("click", () => { prefs = { ...Prefs.defaults }; savePrefs(); });
document.getElementById("reorganizeBtn").addEventListener("click", () => {
  const cardW = Math.min(prefs.cardSize, board.clientWidth * .82);
  LetterStore.getAll().forEach(l => {
    const s = randomSpot(cardW);
    LetterStore.update(l.id, { x: s.x, y: s.y, rotation: s.rotation });
  });
  refreshBoard();
  closeModal(document.getElementById("settingsPanel"));
  board.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
});

/* ---------- início ---------- */
applyPrefs();
refreshBoard();
