import {
  ORDER, TEAM_OF, DEFAULT_KINGDOMS, latin, digits, typedSign, blankForm, formHasInput,
  kingdomFromForm, kingdomFromRow, rowHasInput, formFromKingdom, playerTotals, teamPair, kTeam, teamTotals, winnerOf, cumulative, awards, inMonth, monthsOf,
  makeGame, aggregate,
} from "./engine.js";

const KEY = "trexnaha:v1";
const OLD_KEY = "trex-calc-v3";
const VERSION = "1.0.0";
const WIN = "العرابين";
const LOSE = "الطبرات";

/* ---------- storage ---------- */
let storageOK = true;
try {
  localStorage.setItem("trexnaha:t", "1");
  localStorage.removeItem("trexnaha:t");
} catch {
  storageOK = false;
}
const newCurrent = (n) => ({ target: n, owners: Array.from({ length: n }, (_, i) => i % 4), slots: Array(n).fill(null) });
/** كل مملكة لها خانة وصاحب، وتسجيل خانة ما يمس الباقي. يحوّل الألعاب القديمة (ks) للشكل الجديد. */
function fixCurrent(c) {
  if (!Array.isArray(c.slots)) c.slots = Array.isArray(c.ks) ? [...c.ks] : [];
  const n = Math.max(c.target || 0, c.slots.length, 1);
  while (c.slots.length < n) c.slots.push(null);
  c.target = n;
  if (!Array.isArray(c.owners)) c.owners = [];
  while (c.owners.length < n) c.owners.push(c.owners.length % 4);
  delete c.ks;
  return c;
}
const defaults = () => ({
  teams: ["الفريق الأول", "الفريق الثاني"],
  players: ["لاعب ١", "لاعب ٢", "لاعب ٣", "لاعب ٤"],
  settings: { kingdoms: DEFAULT_KINGDOMS },
  current: newCurrent(DEFAULT_KINGDOMS),
  history: [],
});
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && Array.isArray(o.history) && o.current) return { ...defaults(), ...o };
    }
    const old = localStorage.getItem(OLD_KEY); // carry over a game started in the previous version
    if (old) {
      const o = JSON.parse(old);
      const s = defaults();
      if (o.players) s.players = o.players;
      if (o.teams) s.teams = o.teams;
      if (Array.isArray(o.ks)) s.current = fixCurrent({ ks: o.ks, target: DEFAULT_KINGDOMS });
      return s;
    }
  } catch {
    /* fall through to a fresh state */
  }
  return defaults();
}
let S = load();
S.current = fixCurrent(S.current);
const clone = (x) => JSON.parse(JSON.stringify(x));
function snap(label, extra = {}) {
  S.undo = [...(S.undo || []), { label, current: clone(S.current), ...extra }].slice(-10);
}
function undo() {
  const u = (S.undo || []).pop();
  if (!u) return;
  if (u.archivedId) S.history = S.history.filter((x) => x.id !== u.archivedId);
  S.current = fixCurrent(u.current);
  F = blankForm();
  flash = "";
  save();
  render();
  toast("تم التراجع: " + u.label);
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    localStorage.setItem(KEY + ":draft", JSON.stringify(F));
  } catch {
    banner("المتصفح ما يسمح بحفظ النتائج. لا تقفل الصفحة، وانسخ النتيجة بعد كل لعبة.");
  }
}

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (n) => {
  const cls = n > 0 ? "pos" : n < 0 ? "neg" : "";
  return `<span class="num ${cls}" dir="ltr">${n < 0 ? "−" : n > 0 ? "+" : ""}${Math.abs(n)}</span>`;
};
const plain = (n) => (n < 0 ? "-" : n > 0 ? "+" : "") + Math.abs(n);
const dateFmt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { dateStyle: "medium", timeStyle: "short" });
const when = (iso) => dateFmt.format(new Date(iso));
const plural = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);
const gamesText = (n) => plural(n, "لعبة واحدة", "لعبتان", "ألعاب", "لعبة");
const kingdomsText = (n) => plural(n, "مملكة واحدة", "مملكتان", "ممالك", "مملكة");
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const icons = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  game: '<rect x="4" y="5" width="11" height="15" rx="2"/><path d="M9 3.5h9a2 2 0 0 1 2 2V16"/>',
  history: '<path d="M4 5h16v14H4zM4 10h16M9 5v14"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  tools: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2-2z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
};
const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[n]}</svg>`;

function banner(msg) {
  const b = $("#banner");
  b.textContent = msg;
  b.hidden = false;
}
window.addEventListener("error", (e) => banner(`صار خطأ في الصفحة: ${e.message || ""}. صوّر الشاشة وارسلها لي.`));
if (!storageOK) banner("المتصفح ما يسمح بحفظ النتائج. لا تقفل الصفحة، وانسخ النتيجة بعد كل لعبة.");

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
}
function ask({ title, body = "", ok = "تأكيد", danger = false }) {
  return new Promise((resolve) => {
    const m = $("#modal");
    m.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dt"><h2 id="dt">${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ""}
      <div class="actions"><button class="btn ${danger ? "danger" : "primary"}" data-r="1">${esc(ok)}</button><button class="btn" data-r="0">رجوع</button></div></div>`;
    m.hidden = false;
    const done = (v) => {
      m.hidden = true;
      m.innerHTML = "";
      m.onclick = null;
      document.removeEventListener("keydown", key);
      resolve(v);
    };
    const key = (e) => e.key === "Escape" && done(false);
    document.addEventListener("keydown", key);
    m.onclick = (e) => {
      const b = e.target.closest("[data-r]");
      if (b) done(b.dataset.r === "1");
      else if (e.target === m) done(false);
    };
    m.querySelector("[data-r='0']").focus();
  });
}

/* ---------- صوت الطبرات (يتولد بالمتصفح، بدون ملفات) ---------- */
// الأصوات تتولد داخل المتصفح كملفات WAV وتشتغل بعنصر audio (يشتغل على الجوال)
const SOUNDS = {
  trombone: { label: "ترومبون حزين", seg: [{ f0: 523, d: 0.45 }, { f0: 494, d: 0.45 }, { f0: 466, d: 0.45 }, { f0: 440, f1: 378, d: 1.4, vib: 1 }] },
  slide: { label: "صافرة هابطة", seg: [{ f0: 1300, f1: 220, d: 1.3, wave: "sine" }] },
  laugh: { label: "ضحكة", seg: [0, 1, 2, 3, 4, 5, 6].map((n) => ({ f0: 430 - n * 22, f1: 330 - n * 22, d: n === 6 ? 0.4 : 0.13, gap: 0.09, wave: "saw", vib: n === 6 ? 1 : 0 })) },
  buzzer: { label: "جرس خطأ", seg: [{ f0: 150, d: 0.4, wave: "square", gap: 0.1 }, { f0: 150, d: 0.7, wave: "square" }] },
};
const wavCache = {};
function makeWav(seg) {
  const sr = 22050;
  const total = seg.reduce((n, x) => n + x.d + (x.gap || 0), 0) + 0.25;
  const data = new Int16Array(Math.floor(sr * total));
  let t0 = 0.05;
  for (const x of seg) {
    let phase = 0;
    const f1 = x.f1 ?? x.f0;
    const wave = x.wave || "saw";
    for (let i = 0; i < x.d * sr; i++) {
      const t = i / sr;
      let fr = x.f0 + (f1 - x.f0) * (t / x.d);
      if (x.vib && t > 0.25) fr *= 1 + 0.012 * Math.sin(2 * Math.PI * 6 * t);
      phase += (2 * Math.PI * fr) / sr;
      let v = 0;
      if (wave === "sine") v = Math.sin(phase) * 1.6;
      else if (wave === "square") for (let h = 1; h <= 9; h += 2) v += Math.sin(phase * h) / h;
      else for (let h = 1; h <= 7; h++) v += Math.sin(phase * h) / h;
      const env = Math.min(1, t / 0.03) * Math.min(1, (x.d - t) / 0.08);
      const k = Math.floor((t0 + t) * sr);
      if (k < data.length) data[k] = Math.max(-32767, Math.min(32767, data[k] + v * env * 9000));
    }
    t0 += x.d + (x.gap || 0);
  }
  const buf = new ArrayBuffer(44 + data.length * 2);
  const dv = new DataView(buf);
  const w = (o, str) => [...str].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); dv.setUint32(4, 36 + data.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, "data"); dv.setUint32(40, data.length * 2, true);
  data.forEach((x, i) => dv.setInt16(44 + i * 2, x, true));
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
let curAudio = null;
function playSound(kind = S.settings.soundKind || "trombone") {
  try {
    let src;
    if (kind === "custom" && S.settings.customSound) src = S.settings.customSound;
    else {
      const k = SOUNDS[kind] ? kind : "trombone";
      src = wavCache[k] = wavCache[k] || makeWav(SOUNDS[k].seg);
    }
    if (curAudio) curAudio.pause();
    curAudio = new Audio(src);
    curAudio.volume = 1;
    const pr = curAudio.play();
    if (pr && pr.catch) pr.catch(() => toast("الصوت مكتوم. تأكد أن الجوال مو على الصامت ورفع الصوت."));
  } catch {
    toast("المتصفح ما يشغّل الصوت هنا.");
  }
}
const sadTrombone = () => playSound();

/* ---------- احتفال بالألوان للعرابين ---------- */
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas");
  c.className = "confetti";
  c.width = innerWidth;
  c.height = innerHeight;
  document.body.append(c);
  const g = c.getContext("2d");
  const cols = ["#c9a24b", "#1f7a5c", "#b83e29", "#2c5f8a", "#f2e6c9"];
  const ps = Array.from({ length: 140 }, () => ({
    x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4,
    s: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, col: cols[Math.floor(Math.random() * cols.length)],
  }));
  const t0 = performance.now();
  (function frame(now) {
    const el = now - t0;
    g.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.col; g.globalAlpha = Math.max(0, 1 - el / 3800);
      g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    if (el < 3800) requestAnimationFrame(frame);
    else c.remove();
  })(t0);
}
const soundOn = () => S.settings.sound !== false;
const playLosers = () => {
  if (winnerOf(curTotals()) === null) return;
  confetti();
  if (soundOn()) playSound();
};

/* ---------- game state ---------- */
let F = (() => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY + ":draft") || "null");
    if (d && Array.isArray(d.t) && d.t.length === 4 && Array.isArray(d.c) && d.c.length === 4 && Array.isArray(d.neg)) return { ...blankForm(), ...d };
  } catch {}
  return blankForm();
})();
let flash = "";
let board = "teams"; // leaderboard tab
let monthSel = "";
const slots = () => S.current.slots;
const ks = () => slots().filter(Boolean); // الممالك المسجلة بترتيب الخانات
const nextEmpty = () => slots().findIndex((x) => !x);
const curSlot = () => (F.slot != null && F.slot < slots().length ? F.slot : nextEmpty());
/** خانة المملكة اللي تنكتب في صف اللاعب i: خانة التعديل لو هو صاحبها، وإلا أول مملكة فاضية له. */
function rowSlot(i) {
  const o = S.current.owners;
  if (F.slot != null && o[F.slot] === i) return F.slot;
  return slots().findIndex((x, j) => !x && o[j] === i);
}
/** عند تعديل مملكة نعرض صف صاحبها فقط. */
function onlyOwnerRow(f, n) {
  const o = S.current.owners[n];
  f.king = [null, null, null, null];
  f.king[o] = slots()[n]?.king ?? null;
  if (f.t[o] === "" && f.c[o] === "") return f;
  for (let j = 0; j < 4; j++)
    if (j !== o) {
      f.t[j] = "";
      f.c[j] = "";
    }
  return f;
}
const ownerName = (i) => S.players[S.current.owners[i]];
const complete = () => slots().length > 0 && slots().every(Boolean) && F.slot == null;
const curTotals = () => teamTotals(ks());

function badge(totals, t, any = true) {
  if (!any) return '<span class="badge none">—</span>';
  const w = winnerOf(totals);
  if (w === null) return '<span class="badge tie">تعادل</span>';
  return w === t ? `<span class="badge win">${WIN}</span>` : `<span class="badge lose">${LOSE}</span>`;
}

/* ---------- views ---------- */
function totalsCards() {
  const tot = curTotals();
  const any = ks().length > 0;
  return `<section class="totals" aria-label="مجموع الفريقين">${[0, 1]
    .map(
      (t) => `<div class="team t${t} ${any && winnerOf(tot) === t ? "lead" : ""}">
        <input class="tname" data-team="${t}" value="${esc(S.teams[t])}" maxlength="24" aria-label="اسم الفريق ${t + 1}" autocomplete="off">
        <div class="ts" id="ts${t}">${fmt(tot[t])}</div><span id="tb${t}">${badge(tot, t, any)}</span></div>`,
    )
    .join("")}</section>`;
}

function progress() {
  const target = S.current.target;
  const cs = curSlot();
  const dots = slots().map((x, i) => `<i class="${x ? "on" : i === cs && !complete() ? "now" : ""}"></i>`).join("");
  const label = complete() ? "انتهت الممالك" : `المملكة ${cs + 1} من ${target} · ${esc(ownerName(cs))}`;
  return `<div class="prog" role="status"><span>${label}</span><span class="dots" aria-hidden="true">${dots}</span></div>`;
}

function rosterOptions() {
  const set = new Set();
  for (const g of S.history) g.players.forEach((n) => n && set.add(n.trim()));
  S.players.forEach((n) => n && !/^لاعب [١-٤]$/.test(n) && set.add(n.trim()));
  return `<datalist id="roster">${[...set].map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>`;
}
const ORD = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة", "الحادية عشرة", "الثانية عشرة"];
function slotBar() {
  const cs = curSlot();
  const tabs = slots()
    .map((x, i) => `<button class="chip slot" data-act="slot" data-n="${i}" aria-pressed="${i === cs}">${i + 1} · ${esc(ownerName(i))}${x ? " ✓" : ""}</button>`)
    .join("");
  const locked = ks().length > 0;
  const setup = [0, 1, 2, 3]
    .slice(0, Math.min(4, slots().length))
    .map(
      (n) => `<div class="own2"><b>${n + 1}. مين صاحب المملكة ${ORD[n]}؟</b><div class="g4">${[0, 1, 2, 3]
        .map((pl) => `<button class="chip t${pl % 2}" data-act="swap" data-n="${n}" data-p="${pl}" aria-pressed="${pl === n}" ${locked || pl < n ? "disabled" : ""}>${esc(S.players[pl])}</button>`)
        .join("")}</div></div>`,
    )
    .join("");
  return `<div class="slots"><div class="chips sm" aria-label="الممالك">${tabs}</div>
    <details class="setup" ${ks().length === 0 ? "open" : ""}><summary>ترتيب اللاعبين: الأولى ثم الثانية ثم الثالثة ثم الرابعة</summary>${setup}
    <p class="hint">${locked ? "الترتيب ينقفل بعد تسجيل أول مملكة. للتغيير ابدأ لعبة جديدة." : "الأول والثالث فريق، والثاني والرابع فريق. اختر بالترتيب: الأولى أولاً."}</p></details></div>`;
}
function ownerPicker() {
  const row = (kind, label) => `<div class="own"><span>${label}</span><div class="chips sm">${[0, 1, 2, 3]
    .map((i) => `<button class="chip t${i % 2}" data-act="owner" data-kind="${kind}" data-i="${i}" aria-pressed="${F.owner[kind] === i}">${esc(S.players[i])}</button>`)
    .join("")}</div></div>`;
  return `<div class="owners"><h3>صاحب المملكة <small>(اختياري)</small></h3>${row("t", "تركس")}${row("c", "كومبلكس")}</div>`;
}
function entryPanel() {
  const title = F.edit ? `تعديل المملكة ${F.slot + 1} · صاحبها ${esc(ownerName(F.slot))}` : "سجّل نتيجة كل مملكة عند صاحبها";
  const rowsHtml = [0, 1, 2, 3]
    .map(
      (i) => `<div class="pl tm${i % 2}">
          <div class="pt"><b class="ordn" title="ترتيب المملكة">${i + 1}</b><input class="nm" list="roster" data-name="${i}" value="${esc(S.players[i])}" maxlength="20" aria-label="اسم اللاعب" autocomplete="off"><span class="res" id="r${i}"></span></div>
          <div class="tag t${i % 2}">${esc(S.teams[i % 2])}</div>
          <div class="ab t${i % 2}" id="ab${i}" hidden></div>
          <div class="fields">
            <label class="fld"><span>تركس</span><input class="vin" type="text" inputmode="numeric" autocomplete="off" data-f="t" data-i="${i}" id="t${i}" value="${esc(F.t[i])}" placeholder="0" aria-label="تركس ${esc(S.players[i])}"></label>
            <div class="fld"><span>كومبلكس</span><div class="in">
              <div class="sg" role="group" aria-label="إشارة الكومبلكس">
                <button class="m" data-act="sign" data-i="${i}" data-neg="1" aria-pressed="${F.neg[i]}" aria-label="سالب">−</button>
                <button class="p" data-act="sign" data-i="${i}" data-neg="0" aria-pressed="${!F.neg[i]}" aria-label="موجب">+</button></div>
              <input class="vin" type="text" inputmode="numeric" autocomplete="off" data-f="c" data-i="${i}" id="c${i}" value="${esc(F.c[i])}" placeholder="0" aria-label="كومبلكس ${esc(S.players[i])}"></div></div>
          </div>
          <div class="king"><span>♥ مين اكل شايب الكبة؟</span><div class="chips sm">${[0, 1, 2, 3]
            .map((pl) => `<button class="chip t${pl % 2}" data-act="king" data-i="${i}" data-p="${pl}" aria-pressed="${F.king?.[i] === pl}">${esc(S.players[pl])}</button>`)
            .join("")}</div></div></div>`,
    )
    .join("");
  const groups = `<div class="grp">${rowsHtml}</div>`;
  return `<section class="panel" aria-labelledby="kh"><h2 id="kh">${title}</h2>${slotBar()}${groups}
    <div class="kres" id="kres"></div>${rosterOptions()}<div class="msg" id="fmsg" role="status"></div>
    <div class="actions"><button class="btn primary" data-act="save">${F.edit ? "حفظ التعديل" : "سجّل المملكة"}</button>
    ${F.edit ? '<button class="btn" data-act="cancel">إلغاء</button>' : '<button class="btn" data-act="clear">تفريغ</button>'}</div></section>`;
}

function kingdomCard(k, n, { editable = true, names = S.players, teams = S.teams, cum } = {}) {
  const teamsHtml = [0, 1]
    .map((t) => {
      const members = [t, t + 2]
        .map(
          (i) => `<div class="kp"><span class="kpn">${esc(names[i])}</span>
            <span class="kpd"><small>تركس</small> ${fmt(k.t[i])}</span>
            <span class="kpd"><small>كومبلكس</small> ${fmt(k.c[i])}</span>
            <b class="kpr">${fmt(k.r[i])}</b></div>`,
        )
        .join("");
      return `<div class="kt t${t}"><div class="ktn"><span>${esc(teams[t])}</span><b>${fmt(kTeam(k)[t])}</b></div>${members}</div>`;
    })
    .join("");
  const ow = [k.owner?.t, k.owner?.c];
  const owTxt = ow[0] != null && ow[0] === ow[1] ? `صاحبها: ${esc(names[ow[0]])}` : [ow[0] != null ? `تركس: ${esc(names[ow[0]])}` : "", ow[1] != null ? `كومبلكس: ${esc(names[ow[1]])}` : ""].filter(Boolean).join(" · ");
  return `<article class="kc"><header><h3>المملكة ${n + 1}${owTxt ? ` <small class="ow">👑 ${owTxt}</small>` : ""}</h3>${
    editable
      ? `<div class="mini"><button class="btn small" data-act="edit" data-n="${n}">تعديل</button><button class="btn small danger" data-act="del" data-n="${n}">حذف</button></div>`
      : ""
  }</header>${teamsHtml}${k.king != null && names[k.king] ? `<div class="kingline">♥ شايب الكبة: <b>${esc(names[k.king])}</b></div>` : ""}<footer>النتيجة بعد المملكة: <span>${esc(teams[0])} ${fmt(cum.total[0])}</span> · <span>${esc(teams[1])} ${fmt(cum.total[1])}</span></footer></article>`;
}

function finalCard(g, { actions = true } = {}) {
  const w = g.winner;
  const head = w === null ? "تعادل بين الفريقين" : `فاز ${esc(g.teams[w])}`;
  const cols = [0, 1]
    .map(
      (t) => `<div class="fc t${t} ${w === t ? "lead" : ""}"><div class="fn">${esc(g.teams[t])}</div><div class="ts">${fmt(g.totals[t])}</div>${badge(g.totals, t)}
      <div class="fm">${[t, t + 2].map((i) => `<div><span>${esc(g.players[i])}</span>${fmt(g.playerTotals[i])}</div>`).join("")}</div></div>`,
    )
    .join("");
  return `<section class="final" aria-labelledby="fh"><div class="kicker">النتيجة النهائية</div><h2 id="fh">${head}</h2>
    <div class="fcols">${cols}</div>
    <div class="actions mini2">${g.winner === null ? "" : `<button class="btn small" data-act="sound">🔊 صوت ${LOSE}</button>`}<button class="btn small" data-act="card" data-id="${g.id}">🖼 بطاقة للواتساب</button></div>
    <p class="mvp">الأعلى نقاطاً: <b>${esc(g.players[g.mvp])}</b> ${fmt(g.playerTotals[g.mvp])}</p>
    ${
      actions
        ? `<div class="actions"><button class="btn primary" data-act="archive">احفظ في السجل وابدأ لعبة جديدة</button>
        <button class="btn" data-act="addk">أضف مملكة</button></div>
        <p class="hint">لتعديل مملكة سابقة اضغط «تعديل» عليها بالأسفل.</p>`
        : ""
    }</section>`;
}

function problem(k) {
  if (k.over.t) return "مجموع التركس للفريق أكثر من ٥٠٠. راجع الأرقام.";
  const w = (d) => (d > 0 ? `زيادة ${d}` : `ناقص ${-d}`);
  if (k.bad.t) return `مجموع التركس للفريقين ${500 + k.bad.t} والمفروض ٥٠٠ (${w(k.bad.t)}). اكتب لفريق واحد وخل الثاني يحسب الباقي، أو صحّح الأرقام.`;
  if (k.bad.c) return `مجموع الكومبلكس للفريقين ${-500 + k.bad.c} والمفروض −٥٠٠ (${w(k.bad.c)}). اكتب لفريق واحد وخل الثاني يحسب الباقي، أو صحّح الأرقام.`;
  return "";
}
function liveGame() {
  return makeGame({ teams: S.teams, players: S.players, ks: ks(), id: "live", date: new Date().toISOString() });
}

function gameView() {
  const cum = cumulative(ks());
  let ci = 0;
  const list = slots()
    .map((k, n) => (k ? kingdomCard(k, n, { cum: cum[ci++] }) : ""))
    .filter(Boolean)
    .reverse()
    .join("");
  const finish = ks().length > 0 && !complete() ? `<button class="btn small" data-act="finish">أنهِ اللعبة الآن</button>` : "";
  return `${progress()}${totalsCards()}
    ${complete() ? finalCard(liveGame()) : entryPanel()}
    ${ks().length ? `<section aria-labelledby="lh" class="stack"><div class="sh"><h2 id="lh">الممالك المنتهية</h2>${finish}</div>${list}</section>` : ""}
    <div class="actions foot"><button class="btn small" data-act="share">نسخ النتيجة</button>${
      (S.undo || []).length ? `<button class="btn small" data-act="undo">↩ تراجع: ${esc(S.undo[S.undo.length - 1].label)}</button>` : ""
    }${
      ks().length ? '<button class="btn small danger" data-act="reset">ابدأ من جديد</button>' : ""
    }</div><textarea id="shareout" hidden readonly aria-label="نص النتيجة"></textarea>`;
}

function historyView() {
  if (!S.history.length)
    return `<h1 class="pt1">السجل والتقارير</h1><div class="empty"><p>ما فيه ألعاب محفوظة للحين.</p><p>إذا خلصت الممالك اضغط «احفظ في السجل» وتطلع لعبتك هنا مع تقريرها.</p></div>`;
  const items = S.history
    .map(
      (g) => `<a class="gc" href="#report-${g.id}"><div class="gd">${when(g.date)}</div>
      <div class="gt">${[0, 1]
        .map((t) => `<div class="${g.winner === t ? "w" : ""}"><span>${esc(g.teams[t])}</span>${fmt(g.totals[t])}</div>`)
        .join("")}</div>
      <div class="gf">${g.winner === null ? "تعادل" : `${WIN}: ${esc(g.teams[g.winner])}`} · ${kingdomsText(g.ks.length)}</div></a>`,
    )
    .join("");
  return `<h1 class="pt1">السجل والتقارير</h1><p class="sub">${gamesText(S.history.length)} محفوظة، الأحدث أولاً.</p><div class="stack">${items}</div>`;
}

function reportView(id) {
  const g = S.history.find((x) => x.id === id);
  if (!g) return `<h1 class="pt1">التقرير</h1><div class="empty"><p>ما لقيت هذي اللعبة في السجل.</p><a class="btn" href="#history">رجوع للسجل</a></div>`;
  const cum = cumulative(g.ks);
  const cards = g.ks.map((k, n) => kingdomCard(k, n, { editable: false, names: g.players, teams: g.teams, cum: cum[n] })).join("");
  return `<a class="back" href="#history">${ico("back")} السجل</a><h1 class="pt1">تقرير اللعبة</h1><p class="sub">${when(g.date)}</p>
    ${finalCard(g, { actions: false })}
    <section class="stack"><h2>تفاصيل الممالك</h2>${cards}</section>
    <div class="actions foot"><button class="btn small" data-act="share-game" data-id="${g.id}">نسخ التقرير</button><button class="btn small danger" data-act="del-game" data-id="${g.id}">حذف اللعبة</button></div>
    <textarea id="shareout" hidden readonly aria-label="نص التقرير"></textarea>`;
}

const monthLabel = (ym) => new Date(ym + "-15").toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" });
function leadersView() {
  const months = monthsOf(S.history);
  if (monthSel && !months.includes(monthSel)) monthSel = "";
  const H = inMonth(S.history, monthSel);
  const a = aggregate(H);
  const aw = awards(H)
    .map((x) => `<div class="aw"><span class="ai">${x.icon}</span><div><small>${x.title}</small><b>${esc(x.name)}</b></div><em class="num">${esc(x.value)}</em></div>`)
    .join("");
  const mchips = months.length > 1
    ? `<div class="chips sm" aria-label="الفترة"><button class="chip" data-act="month" data-v="" aria-pressed="${monthSel === ""}">كل الأوقات</button>${months
        .map((m) => `<button class="chip" data-act="month" data-v="${m}" aria-pressed="${monthSel === m}">${monthLabel(m)}</button>`)
        .join("")}</div>`
    : "";
  const rows = (board === "teams" ? a.teams : a.players)
    .map(
      (e, i) => `<li class="lb ${i === 0 ? "top" : ""}"><span class="rk">${i + 1}</span>
      <div class="li"><b>${esc(e.name)}</b><small>${gamesText(e.games)} · فوز ${e.wins} · خسارة ${e.losses}${e.ties ? ` · تعادل ${e.ties}` : ""}</small></div>
      <div class="lv"><b>${e.rate}%</b><small>نسبة الفوز</small></div>
      <div class="lv"><b>${fmt(e.points)}</b><small>مجموع النقاط</small></div>
      <div class="lv"><b>${fmt(e.avg)}</b><small>متوسط اللعبة</small></div></li>`,
    )
    .join("");
  return `<h1 class="pt1">الأفضل</h1><p class="sub">يتحسب من الألعاب المحفوظة في السجل.</p>
    <div class="chips" role="tablist"><button class="chip" role="tab" data-act="board" data-v="teams" aria-selected="${board === "teams"}" aria-pressed="${board === "teams"}">الفرق</button>
    <button class="chip" role="tab" data-act="board" data-v="players" aria-selected="${board === "players"}" aria-pressed="${board === "players"}">اللاعبين</button></div>
    ${mchips}
    ${aw ? `<section class="awards"><h2>الألقاب</h2><div class="awg">${aw}</div></section>` : ""}
    ${rows ? `<ol class="lbs">${rows}</ol>` : '<div class="empty"><p>ما فيه ألعاب محفوظة للحين.</p></div>'}`;
}

function rulesView() {
  return `<h1 class="pt1">طريقة الحساب</h1>
  <section class="prose"><h2>كيف تلعبون في التطبيق</h2>
  <p>اللعبة شراكة بين فريقين: اللاعب الأول والثالث فريق، والثاني والرابع فريق. كل مملكة تكتبون فيها لكل لاعب نقاط التركس ونقاط الكومبلكس، وتختارون الإشارة: سالب أو موجب. نتيجة اللاعب في المملكة هي التركس زائد الكومبلكس، ونتيجة الفريق مجموع لاعبيه.</p>
  <p><b>الباقي تلقائي:</b> اكتب نقاط فريق واحد بس، والفريق الثاني ياخذ الباقي من ٥٠٠. التركس: لو أخذتم ٣٥٠ الثاني ياخذ ١٥٠+. الكومبلكس: لو أخذتم ٥٠− الثاني ياخذ ٤٥٠−، ولو أخذتم ٥٠+ الثاني ياخذ ٥٥٠−. وإذا كتبتم للفريقين تنحسب أرقامكم كما هي.</p>
  <p>بعد آخر مملكة تطلع النتيجة النهائية: الفريق الأعلى نقاطاً له «${WIN}» والثاني عليه «${LOSE}».</p>
  <h2>النقاط المعتادة في اللعبة</h2>
  <p>هذي القيم الشائعة للمرجعية فقط، والتطبيق ما يفرضها عليكم، فتكتبون المجموع اللي اتفقتم عليه.</p>
  <ul><li><b>الكومبلكس:</b> الشايب (ملك الهارت) −٧٥، كل بنت −٢٥، كل ديناري −١٠، كل لطشة −١٥. المجموع −٥٠٠.</li>
  <li><b>التركس:</b> الأول +٢٠٠، الثاني +١٥٠، الثالث +١٠٠، الرابع +٥٠. المجموع +٥٠٠.</li></ul>
  <p>إذا لعبتم بدبل أو قواعد ثانية، اكتبوا النتيجة النهائية للاعب وخلاص.</p></section>`;
}

function toolsView() {
  return `<h1 class="pt1">النسخ الاحتياطي والإعدادات</h1>
  <section class="panel"><h2>عدد الممالك في اللعبة</h2>
    <div class="stepper"><button class="btn" data-act="kdec" aria-label="أنقص">−</button><b class="num" id="kn">${S.settings.kingdoms}</b><button class="btn" data-act="kinc" aria-label="زِد">+</button></div>
    <p class="hint">يسري على اللعبة الجديدة. لتغيير اللعبة الحالية استخدم «أضف مملكة» أو «أنهِ اللعبة الآن».</p></section>
  <section class="panel"><h2>صوت ${LOSE} والاحتفال</h2>
    <label class="chk"><input type="checkbox" data-act="soundtoggle" ${soundOn() ? "checked" : ""}> يطلع صوت لما تظهر النتيجة النهائية</label>
    <div class="chips sm" role="radiogroup" aria-label="اختيار الصوت">${[...Object.entries(SOUNDS).map(([k, v]) => [k, v.label]), ...(S.settings.customSound ? [["custom", "صوتك"]] : [])]
      .map(([k, l]) => `<button class="chip" data-act="pick-sound" data-v="${k}" aria-pressed="${(S.settings.soundKind || "trombone") === k}">${l}</button>`)
      .join("")}</div>
    <div class="actions"><button class="btn" data-act="sound">جرّب الصوت</button>
    <label class="btn filebtn">ارفع صوتك<input type="file" accept="audio/*" id="soundfile" hidden></label></div>
    <div class="msg" id="smsg" role="status"></div>
    <p class="hint">الصوت المرفوع ينحفظ في هذا الجهاز فقط، والأفضل يكون قصير (أقل من ٨٠٠ كيلوبايت).</p></section>
  <section class="panel"><h2>نسخة احتياطية</h2>
    <p class="hint">النتائج محفوظة في هذا المتصفح فقط. انسخ النص تحت واحتفظ فيه، أو الصقه في جهاز ثاني ثم اضغط «استرجع».</p>
    <textarea id="backup" aria-label="نص النسخة الاحتياطية" spellcheck="false"></textarea>
    <div class="actions"><button class="btn" data-act="export">جهّز النسخة</button><button class="btn" data-act="import">استرجع من النص</button></div><div class="msg" id="bmsg" role="status"></div></section>
  <section class="panel"><h2>مسح كل شي</h2><p class="hint">يمسح اللعبة الحالية والسجل كله من هذا المتصفح.</p>
    <div class="actions"><button class="btn danger" data-act="wipe">امسح كل البيانات</button></div></section>`;
}

function aboutView() {
  return `<div class="about"><img src="logo.svg" alt="" width="112" height="112"><h1>تركسناها</h1>
  <p class="sub">حاسبة نتائج تركس كومبلكس بالشراكة</p>
  <p>تسجّلون الممالك، وتطلع النتيجة النهائية، وكل لعبة تنحفظ في السجل مع تقريرها وترتيب الفرق واللاعبين.</p>
  <p class="hint">يشتغل بدون إنترنت بعد أول فتح، وتقدر تثبّته على شاشة الجوال. الإصدار ${VERSION}.</p>
  <p class="hint">الخط: ثمانية إذا كان مثبّتاً على جهازك، وإلا IBM Plex Sans Arabic.</p></div>`;
}

/* ---------- router ---------- */
const NAV = [
  ["game", "اللعبة الحالية", "game"],
  ["history", "السجل والتقارير", "history"],
  ["leaders", "الأفضل: الفرق واللاعبين", "trophy"],
  ["rules", "طريقة الحساب", "book"],
  ["tools", "نسخ احتياطي وإعدادات", "tools"],
  ["about", "عن تركسناها", "info"],
];
function routeName() {
  const h = location.hash.replace(/^#/, "");
  if (h.startsWith("report-")) return { name: "report", id: h.slice(7) };
  return { name: NAV.some((n) => n[0] === h) ? h : "game" };
}
function renderNav(active) {
  $("#navlist").innerHTML = NAV.map(
    ([id, label, ic]) => `<li><a href="#${id}" ${active === id || (id === "history" && active === "report") ? 'aria-current="page"' : ""}>${ico(ic)}<span>${label}</span></a></li>`,
  ).join("");
}
const TITLES = { game: "تركسناها", history: "السجل · تركسناها", report: "تقرير · تركسناها", leaders: "الأفضل · تركسناها", rules: "طريقة الحساب · تركسناها", tools: "إعدادات · تركسناها", about: "عن تركسناها" };
function render() {
  const r = routeName();
  const views = { game: gameView, history: historyView, leaders: leadersView, rules: rulesView, tools: toolsView, about: aboutView, report: () => reportView(r.id) };
  $("#view").innerHTML = views[r.name]();
  document.title = TITLES[r.name];
  renderNav(r.name);
  if (r.name === "game") live();
}
function route() {
  closeDrawer();
  render();
  window.scrollTo(0, 0);
}

/* ---------- live preview of the form ---------- */
function live() {
  if (!$("#kres")) return;
  // كل صف = مملكة صاحبها هذا اللاعب، والفريق الثاني ياخذ الباقي في الإجمالي فقط
  const rows = [0, 1, 2, 3].filter((i) => rowHasInput(F, i));
  const rk = rows.map((i) => ({ i, k: kingdomFromRow(F, i) }));
  for (let i = 0; i < 4; i++) {
    const e = $("#r" + i);
    const x = rk.find((q) => q.i === i);
    if (e) e.innerHTML = fmt(x ? x.k.r[i] : 0);
    const ab = $("#ab" + i);
    if (!ab) continue;
    const parts = [];
    if (x) {
      const o = 1 - (i % 2);
      if (x.k.auto.t !== null) parts.push(`تركس ${plain(500 - (x.k.t[i]))}`);
      if (x.k.auto.c !== null) parts.push(`كومبلكس ${plain(0 - 500 - x.k.c[i])}`);
      ab.innerHTML = parts.length ? `الباقي لـ${esc(S.teams[o])} (يضاف للإجمالي): <b>${parts.join(" · ")}</b>` : "";
    } else ab.innerHTML = "";
    ab.hidden = !parts.length;
  }
  // الإجمالي فوق يتحدث فورا مع الكتابة (يشمل الممالك اللي تنكتب الحين)
  const typedSlots = new Set(rows.map((i) => rowSlot(i)));
  const base = slots().filter((x, i) => x && !typedSlots.has(i));
  const has = rows.length > 0;
  const k = { r: [0, 0, 0, 0], x: [0, 0] };
  for (const q of rk) {
    q.k.r.forEach((v, j) => (k.r[j] += v));
    k.x[0] += q.k.x[0];
    k.x[1] += q.k.x[1];
  }
  const tot = teamTotals(has ? [...base, ...rk.map((q) => q.k)] : base);
  const anyK = has || base.length > 0;
  for (let t = 0; t < 2; t++) {
    const el = $("#ts" + t);
    if (!el) continue;
    el.innerHTML = fmt(tot[t]);
    el.classList.toggle("preview", has);
    $("#tb" + t).innerHTML = badge(tot, t, anyK);
    el.closest(".team").classList.toggle("lead", anyK && winnerOf(tot) === t);
  }
  $("#kres").innerHTML = [0, 1].map((t) => `<div class="kr t${t}"><small>نتيجة ما كتبته: ${esc(S.teams[t])}</small><b>${fmt(kTeam(k)[t])}</b></div>`).join("");
  const m = $("#fmsg");
  m.className = flash && !has ? "msg ok" : "msg";
  m.textContent = flash && !has ? flash : "";
  const bad = rk.map((q) => ({ i: q.i, p: problem(q.k) })).find((q) => q.p);
  if (bad) {
    m.className = "msg warn";
    m.textContent = `${S.players[bad.i]}: ${bad.p}`;
  }
}

/* ---------- drawer ---------- */
function openDrawer() {
  $("#drawer").classList.add("open");
  $("#scrim").hidden = false;
  $("#menuBtn").setAttribute("aria-expanded", "true");
  $("#drawer a").focus();
}
function closeDrawer() {
  $("#drawer").classList.remove("open");
  $("#scrim").hidden = true;
  $("#menuBtn").setAttribute("aria-expanded", "false");
}

/* ---------- actions ---------- */
async function archive() {
  const g = makeGame({ teams: S.teams, players: S.players, ks: ks(), id: uid(), date: new Date().toISOString() });
  snap("حفظ اللعبة في السجل", { archivedId: g.id });
  S.history.unshift(g);
  S.current = newCurrent(S.settings.kingdoms);
  F = blankForm();
  flash = "انحفظت اللعبة في السجل. هذي لعبة جديدة.";
  save();
  render();
  window.scrollTo(0, 0);
  toast("انحفظت اللعبة في السجل");
}
function shareText(g) {
  const line = (t) => `${g.teams[t]}${g.winner === null ? "" : g.winner === t ? ` (${WIN})` : ` (${LOSE})`}: ${plain(g.totals[t])} (${g.players[t]} ${plain(g.playerTotals[t])}، ${g.players[t + 2]} ${plain(g.playerTotals[t + 2])})`;
  const rows = g.ks.map((k, n) => `المملكة ${n + 1}: ${g.teams[0]} ${plain(kTeam(k)[0])} | ${g.teams[1]} ${plain(kTeam(k)[1])}`);
  return `نتيجة تركسناها (${kingdomsText(g.ks.length)})\n${line(0)}\n${line(1)}\n\n${rows.join("\n")}`;
}
function showText(txt, msgTarget) {
  const ta = $("#shareout");
  ta.hidden = false;
  ta.value = txt;
  ta.focus();
  ta.select();
  navigator.clipboard?.writeText(txt).then(
    () => toast("تم النسخ"),
    () => toast(msgTarget || "النص جاهز، انسخه من الأعلى"),
  );
}

/* ---------- بطاقة النتيجة (صورة للمشاركة) ---------- */
async function buildCard(g) {
  try { await document.fonts.ready; } catch {}
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d");
  const ff = getComputedStyle(document.body).fontFamily;
  x.direction = "rtl";
  x.textAlign = "center";
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#14233a"); bg.addColorStop(1, "#0b1524");
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = "#c9a24b"; x.lineWidth = 6; x.strokeRect(30, 30, W - 60, H - 60);
  const txt = (t, px, y, col, wt = 600, cx = W / 2) => { x.font = `${wt} ${px}px ${ff}`; x.fillStyle = col; x.fillText(t, cx, y); };
  txt("تركسناها", 84, 150, "#f2e6c9", 700);
  txt(when(g.date), 34, 205, "#9fb0c6", 400);
  const colW = 440;
  [0, 1].forEach((t) => {
    const cx = t === 0 ? W - 60 - colW / 2 - 20 : 60 + colW / 2 + 20; // الفريق الأول يمين
    const win = g.winner === t, tie = g.winner === null;
    x.fillStyle = win ? "rgba(201,162,75,.16)" : "rgba(255,255,255,.05)";
    x.beginPath(); x.roundRect(cx - colW / 2, 270, colW, 560, 28); x.fill();
    if (win) { x.strokeStyle = "#c9a24b"; x.lineWidth = 4; x.stroke(); }
    txt(g.teams[t], 50, 350, "#fff", 700, cx);
    txt((g.totals[t] > 0 ? "+" : g.totals[t] < 0 ? "−" : "") + Math.abs(g.totals[t]), 120, 500, g.totals[t] >= 0 ? "#6fd3a8" : "#ff8a78", 700, cx);
    const label = tie ? "تعادل" : win ? WIN : LOSE;
    x.fillStyle = tie ? "#6b7a90" : win ? "#1f7a5c" : "#b83e29";
    x.beginPath(); x.roundRect(cx - 120, 540, 240, 70, 35); x.fill();
    txt(label, 42, 590, "#fff", 700, cx);
    [t, t + 2].forEach((i, n) => {
      const v = g.playerTotals[i];
      txt(g.players[i], 40, 690 + n * 70, "#dfe7f1", 500, cx + 110);
      txt((v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v), 40, 690 + n * 70, v >= 0 ? "#6fd3a8" : "#ff8a78", 600, cx - 110);
    });
  });
  txt(`${kingdomsText(g.ks.length)} · الأعلى نقاطاً: ${g.players[g.mvp]}`, 38, 910, "#c9a24b", 600);
  const cum = cumulative(g.ks);
  cum.slice(0, 6).forEach((k, n) => {
    txt(`المملكة ${n + 1}:  ${g.teams[0]} ${plain(k.kingdom[0])}   |   ${g.teams[1]} ${plain(k.kingdom[1])}`, 32, 985 + n * 52, "#9fb0c6", 400);
  });
  txt("trexnaha.vercel.app", 30, H - 70, "#6b7a90", 400);
  return c;
}
async function showCard(g) {
  const c = await buildCard(g);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  const url = URL.createObjectURL(blob);
  const ov = document.createElement("div");
  ov.className = "cardov";
  ov.innerHTML = `<img alt="بطاقة النتيجة" src="${url}"><div class="actions"><button class="btn primary" id="cshare">شارك</button><a class="btn" id="cdl" download="trexnaha.png" href="${url}">حمّل الصورة</a><button class="btn" id="cclose">إغلاق</button></div><p class="hint" style="color:#fff">لو ما اشتغلت المشاركة، اضغط مطولاً على الصورة واحفظها.</p>`;
  document.body.append(ov);
  ov.querySelector("#cclose").onclick = () => ov.remove();
  ov.querySelector("#cshare").onclick = async () => {
    const file = new File([blob], "trexnaha.png", { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "نتيجة تركسناها" });
      else toast("المشاركة المباشرة غير متاحة هنا. احفظ الصورة وأرسلها.");
    } catch {}
  };
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const a = b.dataset.act;
  const i = Number(b.dataset.i);
  if (a === "sign") {
    F.neg[i] = b.dataset.neg === "1";
    F.src.c = i % 2;
    try { localStorage.setItem(KEY + ":draft", JSON.stringify(F)); } catch {}
    flash = "";
    $("#view").innerHTML = gameView();
    live();
  } else if (a === "king") {
    const pl = Number(b.dataset.p);
    if (!Array.isArray(F.king)) F.king = [null, null, null, null];
    F.king[i] = F.king[i] === pl ? null : pl;
    try { localStorage.setItem(KEY + ":draft", JSON.stringify(F)); } catch {}
    $("#view").innerHTML = gameView();
    live();
  } else if (a === "save") {
    if (!formHasInput(F)) {
      const m = $("#fmsg");
      m.className = "msg warn";
      m.textContent = "اكتب النقاط أول.";
      return;
    }
    const msg = (t) => {
      const m = $("#fmsg");
      m.className = "msg warn";
      m.textContent = t;
    };
    const plan = [];
    for (const i of [0, 1, 2, 3].filter((x) => rowHasInput(F, x))) {
      const k = kingdomFromRow(F, i);
      if (problem(k)) return msg(`${S.players[i]}: ${problem(k)}`);
      const idx = rowSlot(i);
      if (idx < 0) return msg(`كل ممالك ${S.players[i]} مسجلة. عدّلها من القائمة تحت.`);
      delete k.auto;
      delete k.over;
      delete k.bad;
      k.owner = { t: i, c: i };
      plan.push([idx, k]);
    }
    const wasEdit = F.edit != null;
    const names = plan.map(([idx]) => idx + 1).join(" و");
    snap(wasEdit ? `تعديل المملكة ${names}` : `تسجيل المملكة ${names}`);
    for (const [idx, k] of plan) slots()[idx] = k; // كل مملكة تنحفظ لوحدها وما تمس الباقي
    F = blankForm();
    if (wasEdit) flash = `تم حفظ المملكة ${names}.`;
    else flash = slots().every(Boolean) ? "" : `تم تسجيل المملكة ${names}. التالية: المملكة ${nextEmpty() + 1} (${ownerName(nextEmpty())}).`;
    save();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast(complete() ? "انتهت الممالك، هذي النتيجة النهائية" : "تم تسجيل المملكة");
    if (complete() && !wasEdit) playLosers();
  } else if (a === "card") {
    const gm = b.dataset.id === "live" ? liveGame() : S.history.find((x) => x.id === b.dataset.id);
    if (gm) showCard(gm);
  } else if (a === "slot") {
    const n = Number(b.dataset.n);
    F = slots()[n] ? onlyOwnerRow(formFromKingdom(slots()[n], n), n) : blankForm();
    F.slot = n;
    flash = "";
    render();
  } else if (a === "swap") {
    const n = Number(b.dataset.n), pl = Number(b.dataset.p);
    if (ks().length === 0 && pl > n) {
      [S.players[n], S.players[pl]] = [S.players[pl], S.players[n]];
      F = blankForm();
      save();
      render();
    }
  } else if (a === "clear" || a === "cancel") {
    F = blankForm();
    flash = "";
    render();
  } else if (a === "edit") {
    F = onlyOwnerRow(formFromKingdom(slots()[Number(b.dataset.n)], Number(b.dataset.n)), Number(b.dataset.n));
    F.slot = Number(b.dataset.n);
    flash = "";
    render();
    $("#kh")?.scrollIntoView({ behavior: "smooth", block: "center" });
  } else if (a === "del") {
    const n = Number(b.dataset.n);
    if (await ask({ title: `حذف المملكة ${n + 1}؟`, body: "تنحذف نتائجها من اللعبة الحالية.", ok: "احذف", danger: true })) {
      snap(`حذف المملكة ${n + 1}`);
      slots()[n] = null;
      F = blankForm();
      save();
      render();
    }
  } else if (a === "archive") archive();
  else if (a === "undo") undo();
  else if (a === "addk") {
    snap("إضافة مملكة");
    S.current.slots.push(null);
    S.current.owners.push(S.current.owners.length % 4);
    S.current.target = S.current.slots.length;
    F = blankForm();
    save();
    render();
  } else if (a === "finish") {
    if (await ask({ title: "إنهاء اللعبة الآن؟", body: `تنحسب النتيجة النهائية من ${ks().length} ممالك.`, ok: "أنهِ اللعبة" })) {
      snap("إنهاء اللعبة");
      S.current.owners = S.current.owners.filter((_, i) => slots()[i]);
      S.current.slots = ks();
      S.current.target = S.current.slots.length;
      F = blankForm();
      save();
      render();
      playLosers();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  } else if (a === "reset") {
    if (await ask({ title: "تبدأ من جديد؟", body: "تنمسح ممالك اللعبة الحالية ولا تنحفظ في السجل.", ok: "ابدأ من جديد", danger: true })) {
      snap("بدء من جديد");
      S.current = newCurrent(S.settings.kingdoms);
      F = blankForm();
      flash = "";
      save();
      render();
    }
  } else if (a === "share") showText(shareText(liveGame()));
  else if (a === "share-game") showText(shareText(S.history.find((x) => x.id === b.dataset.id)));
  else if (a === "del-game") {
    if (await ask({ title: "حذف اللعبة من السجل؟", body: "ما تقدر ترجعها بعد الحذف.", ok: "احذف", danger: true })) {
      S.history = S.history.filter((x) => x.id !== b.dataset.id);
      save();
      location.hash = "#history";
      toast("انحذفت اللعبة");
    }
  } else if (a === "month") {
    monthSel = b.dataset.v;
    render();
  } else if (a === "board") {
    board = b.dataset.v;
    render();
  } else if (a === "sound") {
    sadTrombone();
  } else if (a === "pick-sound") {
    S.settings.soundKind = b.dataset.v;
    save();
    render();
    playSound();
  } else if (a === "soundtoggle") {
    S.settings.sound = b.checked;
    save();
  } else if (a === "kinc" || a === "kdec") {
    S.settings.kingdoms = Math.max(1, Math.min(12, S.settings.kingdoms + (a === "kinc" ? 1 : -1)));
    if (ks().length === 0) S.current = newCurrent(S.settings.kingdoms);
    save();
    $("#kn").textContent = S.settings.kingdoms;
  } else if (a === "export") {
    $("#backup").value = JSON.stringify({ app: "trexnaha", version: 1, data: S });
    $("#backup").select();
    navigator.clipboard?.writeText($("#backup").value).then(() => ($("#bmsg").textContent = "تم النسخ."), () => ($("#bmsg").textContent = "النص جاهز، انسخه من الأعلى."));
  } else if (a === "import") {
    try {
      const o = JSON.parse($("#backup").value);
      if (o.app !== "trexnaha" || !o.data || !Array.isArray(o.data.history) || !o.data.current) throw new Error("bad");
      if (await ask({ title: "استرجاع النسخة؟", body: "تحل محل اللعبة الحالية والسجل الموجود.", ok: "استرجع", danger: true })) {
        S = { ...defaults(), ...o.data };
        S.current = fixCurrent(S.current);
        save();
        $("#bmsg").textContent = "تم الاسترجاع.";
        toast("تم الاسترجاع");
      }
    } catch {
      $("#bmsg").className = "msg warn";
      $("#bmsg").textContent = "النص غير صحيح. الصق النسخة كاملة كما نُسخت.";
    }
  } else if (a === "wipe") {
    if (await ask({ title: "مسح كل البيانات؟", body: "تنمسح اللعبة الحالية والسجل كله.", ok: "امسح كل شي", danger: true })) {
      S = defaults();
      F = blankForm();
      save();
      location.hash = "#game";
      render();
      toast("انمسحت البيانات");
    }
  }
});

document.addEventListener("change", (e) => {
  if (e.target.id !== "soundfile") return;
  const f = e.target.files[0];
  if (!f) return;
  const m = $("#smsg");
  if (f.size > 800 * 1024) {
    m.className = "msg warn";
    m.textContent = "الملف كبير. اختر صوت أقصر من ٨٠٠ كيلوبايت.";
    return;
  }
  const rd = new FileReader();
  rd.onload = () => {
    S.settings.customSound = rd.result;
    S.settings.soundKind = "custom";
    save();
    render();
    playSound("custom");
    toast("انحفظ صوتك");
  };
  rd.readAsDataURL(f);
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (!t.dataset) return;
  if (t.dataset.f) {
    const i = Number(t.dataset.i);
    const f = t.dataset.f;
    const raw = latin(t.value);
    if (f === "c") {
      const s = typedSign(raw);
      if (s) {
        const wantNeg = s === "neg";
        if (wantNeg !== F.neg[i]) {
          F.neg[i] = wantNeg;
          F.c[i] = digits(raw);
          $("#view").innerHTML = gameView();
          live();
          $("#c" + i)?.focus();
          return;
        }
      }
    }
    const d = digits(raw);
    if (d !== t.value) t.value = d;
    F[f][i] = d;
    // آخر فريق كتبت له هو اللي يحسب الباقي منه (لو كتبت للفريقين ما فيه باقي تلقائي)
    F.src[f] = i % 2;
    try { localStorage.setItem(KEY + ":draft", JSON.stringify(F)); } catch {}
    flash = "";
    live();
  } else if (t.dataset.name !== undefined) {
    const p = Number(t.dataset.name);
    S.players[p] = t.value || "لاعب";
    save();
    ["t", "c"].forEach((k) => $(`#${k}${p}`)?.setAttribute("aria-label", `${k === "t" ? "تركس" : "كومبلكس"} ${S.players[p]}`));
  } else if (t.dataset.team !== undefined) {
    const k = Number(t.dataset.team);
    S.teams[k] = t.value || "فريق";
    save();
    const g = $("#gl" + k);
    if (g) g.textContent = S.teams[k];
    live();
  }
});

$("#menuBtn").addEventListener("click", () => ($("#drawer").classList.contains("open") ? closeDrawer() : openDrawer()));
$("#scrim").addEventListener("click", closeDrawer);
$("#closeBtn").addEventListener("click", () => {
  closeDrawer();
  $("#menuBtn").focus();
});
document.addEventListener("keydown", (e) => e.key === "Escape" && $("#drawer").classList.contains("open") && closeDrawer());
window.addEventListener("hashchange", route);

route();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
