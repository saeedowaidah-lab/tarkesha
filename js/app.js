import {
  ORDER, TEAM_OF, DEFAULT_KINGDOMS, latin, digits, typedSign, blankForm, formHasInput,
  kingdomFromForm, formFromKingdom, playerTotals, teamPair, teamTotals, winnerOf, cumulative,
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
const defaults = () => ({
  teams: ["الفريق الأول", "الفريق الثاني"],
  players: ["لاعب ١", "لاعب ٢", "لاعب ٣", "لاعب ٤"],
  settings: { kingdoms: DEFAULT_KINGDOMS },
  current: { ks: [], target: DEFAULT_KINGDOMS },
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
      if (Array.isArray(o.ks)) s.current.ks = o.ks;
      return s;
    }
  } catch {
    /* fall through to a fresh state */
  }
  return defaults();
}
let S = load();
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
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
// الصوت يتولد كملف WAV ويشتغل بعنصر audio (يشتغل على الجوال حتى لو WebAudio مكتوم)
let sadUrl = null;
function makeSadWav() {
  const sr = 22050;
  const notes = [[523, 0.45], [494, 0.45], [466, 0.45], [440, 1.4]]; // وا.. وا.. وا.. واااااا
  const total = notes.reduce((n, [, d]) => n + d, 0) + 0.2;
  const data = new Int16Array(Math.floor(sr * total));
  let t0 = 0.05;
  notes.forEach(([f, d], idx) => {
    const last = idx === notes.length - 1;
    let phase = 0;
    for (let i = 0; i < d * sr; i++) {
      const t = i / sr;
      let fr = f;
      if (last) fr = f * (1 - 0.14 * (t / d)) * (1 + (t > 0.3 ? 0.012 * Math.sin(2 * Math.PI * 6 * t) : 0));
      phase += (2 * Math.PI * fr) / sr;
      let v = 0;
      for (let h = 1; h <= 7; h++) v += Math.sin(phase * h) / h; // نغمة نحاسية
      const env = Math.min(1, t / 0.04) * Math.min(1, (d - t) / 0.1);
      const k = Math.floor((t0 + t) * sr);
      if (k < data.length) data[k] = Math.max(-32767, Math.min(32767, data[k] + v * env * 9000));
    }
    t0 += d;
  });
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
let sadAudio = null;
function sadTrombone() {
  try {
    sadUrl = sadUrl || makeSadWav();
    sadAudio = sadAudio || new Audio(sadUrl);
    sadAudio.volume = 1;
    sadAudio.currentTime = 0;
    const pr = sadAudio.play();
    if (pr && pr.catch) pr.catch(() => toast("الصوت مكتوم. تأكد أن الجوال مو على الصامت ورفع الصوت."));
  } catch {
    toast("المتصفح ما يشغّل الصوت هنا.");
  }
}
const soundOn = () => S.settings.sound !== false;
const playLosers = () => {
  if (soundOn() && winnerOf(curTotals()) !== null) sadTrombone();
};

/* ---------- game state ---------- */
let F = blankForm();
let flash = "";
let board = "teams"; // leaderboard tab
const ks = () => S.current.ks;
const complete = () => ks().length >= S.current.target && !F.edit;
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
  const n = ks().length;
  const target = S.current.target;
  const dots = Array.from({ length: target }, (_, i) => `<i class="${i < n ? "on" : i === n && !complete() ? "now" : ""}"></i>`).join("");
  const label = complete() ? "انتهت الممالك" : `المملكة ${n + 1} من ${target}`;
  return `<div class="prog" role="status"><span>${label}</span><span class="dots" aria-hidden="true">${dots}</span></div>`;
}

function entryPanel() {
  const title = F.edit ? `تعديل المملكة ${F.edit}` : `المملكة ${ks().length + 1}`;
  const groups = [0, 1]
    .map((t) => {
      const rows = [t, t + 2]
        .map(
          (i) => `<div class="pl">
          <div class="pt"><input class="nm" data-name="${i}" value="${esc(S.players[i])}" maxlength="20" aria-label="اسم اللاعب" autocomplete="off"><span class="res" id="r${i}"></span></div>
          <div class="fields">
            <label class="fld"><span>تركس</span><input class="vin" type="text" inputmode="numeric" autocomplete="off" data-f="t" data-i="${i}" id="t${i}" value="${esc(F.t[i])}" placeholder="0" aria-label="تركس ${esc(S.players[i])}"></label>
            <div class="fld"><span>كومبلكس</span><div class="in">
              <div class="sg" role="group" aria-label="إشارة الكومبلكس">
                <button class="m" data-act="sign" data-i="${i}" data-neg="1" aria-pressed="${F.neg[i]}" aria-label="سالب">−</button>
                <button class="p" data-act="sign" data-i="${i}" data-neg="0" aria-pressed="${!F.neg[i]}" aria-label="موجب">+</button></div>
              <input class="vin" type="text" inputmode="numeric" autocomplete="off" data-f="c" data-i="${i}" id="c${i}" value="${esc(F.c[i])}" placeholder="0" aria-label="كومبلكس ${esc(S.players[i])}"></div></div>
          </div></div>`,
        )
        .join("");
      return `<div class="grp"><div class="gl t${t}" id="gl${t}">${esc(S.teams[t])}</div>${rows}</div>`;
    })
    .join("");
  return `<section class="panel" aria-labelledby="kh"><h2 id="kh">${title}</h2>${groups}
    <div class="kres" id="kres"></div><div class="msg" id="fmsg" role="status"></div>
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
      return `<div class="kt t${t}"><div class="ktn"><span>${esc(teams[t])}</span><b>${fmt(k.r[t] + k.r[t + 2])}</b></div>${members}</div>`;
    })
    .join("");
  return `<article class="kc"><header><h3>المملكة ${n + 1}</h3>${
    editable
      ? `<div class="mini"><button class="btn small" data-act="edit" data-n="${n}">تعديل</button><button class="btn small danger" data-act="del" data-n="${n}">حذف</button></div>`
      : ""
  }</header>${teamsHtml}<footer>النتيجة بعد المملكة: <span>${esc(teams[0])} ${fmt(cum.total[0])}</span> · <span>${esc(teams[1])} ${fmt(cum.total[1])}</span></footer></article>`;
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
    ${g.winner === null ? "" : `<button class="btn small" data-act="sound">🔊 صوت ${LOSE}</button>`}
    <p class="mvp">الأعلى نقاطاً: <b>${esc(g.players[g.mvp])}</b> ${fmt(g.playerTotals[g.mvp])}</p>
    ${
      actions
        ? `<div class="actions"><button class="btn primary" data-act="archive">احفظ في السجل وابدأ لعبة جديدة</button>
        <button class="btn" data-act="addk">أضف مملكة</button></div>
        <p class="hint">لتعديل مملكة سابقة اضغط «تعديل» عليها بالأسفل.</p>`
        : ""
    }</section>`;
}

function liveGame() {
  return makeGame({ teams: S.teams, players: S.players, ks: ks(), id: "live", date: new Date().toISOString() });
}

function gameView() {
  const cum = cumulative(ks());
  const list = ks()
    .map((k, n) => kingdomCard(k, n, { cum: cum[n] }))
    .reverse()
    .join("");
  const finish = ks().length > 0 && !complete() ? `<button class="btn small" data-act="finish">أنهِ اللعبة الآن</button>` : "";
  return `${progress()}${totalsCards()}
    ${complete() ? finalCard(liveGame()) : entryPanel()}
    ${ks().length ? `<section aria-labelledby="lh" class="stack"><div class="sh"><h2 id="lh">الممالك المنتهية</h2>${finish}</div>${list}</section>` : ""}
    <div class="actions foot"><button class="btn small" data-act="share">نسخ النتيجة</button>${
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

function leadersView() {
  const a = aggregate(S.history);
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
  <section class="panel"><h2>صوت ${LOSE}</h2>
    <label class="chk"><input type="checkbox" data-act="soundtoggle" ${soundOn() ? "checked" : ""}> يطلع صوت لما تنتهي اللعبة وتظهر النتيجة النهائية</label>
    <div class="actions"><button class="btn" data-act="sound">جرّب الصوت</button></div></section>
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
  const k = kingdomFromForm(F);
  for (let i = 0; i < 4; i++) {
    const e = $("#r" + i);
    if (e) e.innerHTML = fmt(k.r[i]);
  }
  // الباقي من الـ500 يتحسب تلقائيا للفريق الثاني ويظهر في خانته
  for (let i = 0; i < 4; i++) {
    const ti = $("#t" + i), ci = $("#c" + i);
    if (ti) {
      const a = k.auto.t === i;
      ti.placeholder = a ? String(k.t[i]) : "0";
      ti.classList.toggle("auto", a);
    }
    if (ci) {
      const a = k.auto.c === i;
      ci.placeholder = a ? (k.c[i] < 0 ? "−" : "+") + Math.abs(k.c[i]) : "0";
      ci.classList.toggle("auto", a);
    }
  }
  // الإجمالي فوق يتحدث فورا مع الكتابة (يشمل المملكة اللي تنكتب الحين)
  const base = ks().filter((_, i) => i !== F.edit - 1);
  const has = formHasInput(F);
  const tot = teamTotals(has ? [...base, k] : base);
  const anyK = has || base.length > 0;
  for (let t = 0; t < 2; t++) {
    const el = $("#ts" + t);
    if (!el) continue;
    el.innerHTML = fmt(tot[t]);
    el.classList.toggle("preview", has);
    $("#tb" + t).innerHTML = badge(tot, t, anyK);
    el.closest(".team").classList.toggle("lead", anyK && winnerOf(tot) === t);
  }
  $("#kres").innerHTML = [0, 1].map((t) => `<div class="kr t${t}"><small>نتيجة المملكة: ${esc(S.teams[t])}</small><b>${fmt(k.r[t] + k.r[t + 2])}</b></div>`).join("");
  const m = $("#fmsg");
  m.className = flash && !formHasInput(F) ? "msg ok" : "msg";
  m.textContent = flash && !formHasInput(F) ? flash : "";
  if (k.over.t) {
    m.className = "msg warn";
    m.textContent = "مجموع التركس للفريق أكثر من ٥٠٠.";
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
  S.history.unshift(g);
  S.current = { ks: [], target: S.settings.kingdoms };
  F = blankForm();
  flash = "انحفظت اللعبة في السجل. هذي لعبة جديدة.";
  save();
  render();
  window.scrollTo(0, 0);
  toast("انحفظت اللعبة في السجل");
}
function shareText(g) {
  const line = (t) => `${g.teams[t]}${g.winner === null ? "" : g.winner === t ? ` (${WIN})` : ` (${LOSE})`}: ${plain(g.totals[t])} (${g.players[t]} ${plain(g.playerTotals[t])}، ${g.players[t + 2]} ${plain(g.playerTotals[t + 2])})`;
  const rows = g.ks.map((k, n) => `المملكة ${n + 1}: ${g.teams[0]} ${plain(k.r[0] + k.r[2])} | ${g.teams[1]} ${plain(k.r[1] + k.r[3])}`);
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

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const a = b.dataset.act;
  const i = Number(b.dataset.i);
  if (a === "sign") {
    F.neg[i] = b.dataset.neg === "1";
    F.src.c = i % 2;
    for (const j of [0, 1, 2, 3]) if (j % 2 !== i % 2) F.c[j] = "";
    flash = "";
    $("#view").innerHTML = gameView();
    live();
  } else if (a === "save") {
    if (!formHasInput(F)) {
      const m = $("#fmsg");
      m.className = "msg warn";
      m.textContent = "اكتب النقاط أول.";
      return;
    }
    const k = kingdomFromForm(F);
    if (k.over.t) {
      const m = $("#fmsg");
      m.className = "msg warn";
      m.textContent = "مجموع التركس للفريق أكثر من ٥٠٠. راجع الأرقام.";
      return;
    }
    delete k.auto;
    delete k.over;
    const wasEdit = !!F.edit;
    if (F.edit) {
      S.current.ks[F.edit - 1] = k;
      flash = "تم حفظ التعديل.";
    } else {
      S.current.ks.push(k);
      flash = ks().length >= S.current.target ? "" : `تم تسجيل المملكة ${ks().length}. هذي المملكة التالية.`;
    }
    F = blankForm();
    save();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast(complete() ? "انتهت الممالك، هذي النتيجة النهائية" : "تم تسجيل المملكة");
    if (complete() && !wasEdit) playLosers();
  } else if (a === "clear" || a === "cancel") {
    F = blankForm();
    flash = "";
    render();
  } else if (a === "edit") {
    F = formFromKingdom(ks()[Number(b.dataset.n)], Number(b.dataset.n));
    flash = "";
    render();
    $("#kh")?.scrollIntoView({ behavior: "smooth", block: "center" });
  } else if (a === "del") {
    const n = Number(b.dataset.n);
    if (await ask({ title: `حذف المملكة ${n + 1}؟`, body: "تنحذف نتائجها من اللعبة الحالية.", ok: "احذف", danger: true })) {
      S.current.ks.splice(n, 1);
      if (F.edit) F = blankForm();
      save();
      render();
    }
  } else if (a === "archive") archive();
  else if (a === "addk") {
    S.current.target = ks().length + 1;
    save();
    render();
  } else if (a === "finish") {
    if (await ask({ title: "إنهاء اللعبة الآن؟", body: `تنحسب النتيجة النهائية من ${ks().length} ممالك.`, ok: "أنهِ اللعبة" })) {
      S.current.target = ks().length;
      save();
      render();
      playLosers();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  } else if (a === "reset") {
    if (await ask({ title: "تبدأ من جديد؟", body: "تنمسح ممالك اللعبة الحالية ولا تنحفظ في السجل.", ok: "ابدأ من جديد", danger: true })) {
      S.current = { ks: [], target: S.settings.kingdoms };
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
  } else if (a === "board") {
    board = b.dataset.v;
    render();
  } else if (a === "sound") {
    sadTrombone();
  } else if (a === "soundtoggle") {
    S.settings.sound = b.checked;
    save();
  } else if (a === "kinc" || a === "kdec") {
    S.settings.kingdoms = Math.max(1, Math.min(12, S.settings.kingdoms + (a === "kinc" ? 1 : -1)));
    if (ks().length === 0) S.current.target = S.settings.kingdoms;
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
    // الفريق اللي تكتب له هو المصدر، والثاني ياخذ الباقي تلقائيا
    F.src[f] = i % 2;
    for (const j of [0, 1, 2, 3]) {
      if (j % 2 !== i % 2 && F[f][j] !== "") {
        F[f][j] = "";
        const el = $("#" + f + j);
        if (el) el.value = "";
      }
    }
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
