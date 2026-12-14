// Pure scoring and reporting logic. No DOM, no storage: everything here is unit tested.

export const PLAYERS = 4;
export const TEAM_OF = (i) => i % 2; // players 0 and 2 are team 1, players 1 and 3 are team 2
export const ORDER = [0, 2, 1, 3]; // display order: team 1 members, then team 2 members
export const DEFAULT_KINGDOMS = 4;

/* ---------- number input ---------- */
const AR = /[٠-٩]/g;
const FA = /[۰-۹]/g;
export function latin(s) {
  return String(s ?? "")
    .replace(AR, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(FA, (c) => String(c.charCodeAt(0) - 0x06f0));
}
export const digits = (s) => latin(s).replace(/[^0-9]/g, "");
export const toNum = (s) => {
  const d = digits(s);
  return d === "" ? 0 : Number(d);
};
/** Last explicit sign typed in a field: "neg", "pos" or null. */
export function typedSign(s) {
  const m = latin(s).match(/[+\-−‒-—]/g);
  if (!m) return null;
  return m[m.length - 1] === "+" ? "pos" : "neg";
}

/* ---------- one kingdom ---------- */
export function blankForm() {
  return { t: ["", "", "", ""], c: ["", "", "", ""], neg: [true, true, true, true], king: [null, null, null, null], src: { t: null, c: null }, owner: { t: null, c: null }, slot: null, edit: null };
}
export function formHasInput(f) {
  return f.t.some((x) => x !== "") || f.c.some((x) => x !== "");
}
export const TRIX_POOL = 500; // مجموع نقاط التركس في المملكة (موجب)
export const COMPLEX_POOL = 500; // مجموع نقاط الكومبلكس في المملكة (سالب)
const teamHas = (arr, team) => arr[team] !== "" || arr[team + 2] !== "";
/** The team that is typed for a kind (t or c): the one edited last, else the one that has input. */
const sourceTeam = (f, kind) => {
  const a = teamHas(f[kind], 0), b = teamHas(f[kind], 1);
  if (a && b) return null; // كتبت للفريقين: كل شي يدوي، ما فيه باقي تلقائي
  if (a) return 0;
  if (b) return 1;
  return null;
};
/**
 * Trix is positive, complex is signed by the form. Result = trix + complex.
 * One team is typed, the other is ALWAYS the remainder, so every kingdom is zero-sum:
 *   trix:    other = 500 - mine           (350 -> other +150)
 *   complex: other = -500 - mine (signed) (-50 -> -450, +50 -> -550)
 * The remainder belongs to the whole other team and is split evenly between its two players.
 * Whatever was typed on the other team is ignored.
 */
export function kingdomFromForm(f) {
  const t = f.t.map(toNum);
  const c = f.c.map((x, i) => (f.neg[i] ? 0 - toNum(x) : toNum(x))); // 0 - 0 keeps +0, never -0
  const auto = { t: null, c: null };
  const over = { t: false };
  // الباقي من الـ500 ما ينكتب على أي لاعب: يروح للفريق الثاني في الإجمالي فقط (x)
  const x = [0, 0];
  const st = sourceTeam(f, "t");
  if (st !== null) {
    const mine = t[st] + t[st + 2];
    over.t = mine > TRIX_POOL;
    x[1 - st] += Math.max(0, TRIX_POOL - mine);
    auto.t = 1 - st;
  }
  const sc = sourceTeam(f, "c");
  if (sc !== null) {
    x[1 - sc] += 0 - COMPLEX_POOL - (c[sc] + c[sc + 2]);
    auto.c = 1 - sc;
  }
  // كتبت للفريقين: لازم المجموع يطابق الـ500 (تركس +500، كومبلكس −500)، وإلا الحساب غلط
  const bad = { t: 0, c: 0 };
  if (st === null && f.t.some((v) => v !== "") && teamHas(f.t, 0) && teamHas(f.t, 1)) bad.t = t.reduce((a, b) => a + b, 0) - TRIX_POOL;
  if (sc === null && teamHas(f.c, 0) && teamHas(f.c, 1)) bad.c = c.reduce((a, b) => a + b, 0) + COMPLEX_POOL;
  const r = t.map((v, i) => v + c[i]);
  const owner = { t: f.owner?.t ?? null, c: f.owner?.c ?? null };
  return { t, c, r, x, auto, over, bad, owner };
}
/**
 * كل صف في شاشة الإدخال = مملكة صاحبها هذا اللاعب. الأرقام المكتوبة لفريق صاحب المملكة،
 * والفريق الثاني ياخذ الباقي من الـ500 تلقائياً في الإجمالي فقط (x).
 */
export function kingdomFromRow(f, i) {
  const sub = blankForm();
  sub.t[i] = f.t[i];
  sub.c[i] = f.c[i];
  sub.neg[i] = f.neg[i];
  sub.src = { t: i % 2, c: i % 2 };
  const k = kingdomFromForm(sub);
  k.king = f.king?.[i] ?? null; // مين اكل شايب الكبة (اختياري، ما يغير النقاط)
  return k;
}
export const rowHasInput = (f, i) => f.t[i] !== "" || f.c[i] !== "";
/**
 * Rebuild the entry form from a saved kingdom. Only the typed team is filled (the other team is the remainder),
 * and a kind (trix / complex) that was never entered stays blank, so saving again changes nothing.
 */
export function formFromKingdom(k, index) {
  const f = blankForm();
  f.edit = index + 1;
  f.owner = { t: k.owner?.t ?? null, c: k.owner?.c ?? null };
  for (const kind of ["t", "c"]) {
    const sums = [k[kind][0] + k[kind][2], k[kind][1] + k[kind][3]];
    if (sums[0] === 0 && sums[1] === 0) continue; // ما انكتب
    f.src[kind] = sums[0] !== 0 ? 0 : 1;
    for (let i = 0; i < 4; i++) {
      const v = k[kind][i];
      if (v === 0) continue;
      if (kind === "t") f.t[i] = String(v);
      else {
        f.c[i] = String(Math.abs(v));
        f.neg[i] = v < 0;
      }
    }
  }
  return f;
}

/* ---------- totals ---------- */
export function playerTotals(ks) {
  const out = [0, 0, 0, 0];
  for (const k of ks) for (let i = 0; i < PLAYERS; i++) out[i] += k.r[i];
  return out;
}
export const teamPair = (arr) => [arr[0] + arr[2], arr[1] + arr[3]];
/** نتيجة الفريقين في مملكة: نقاط اللاعبين + الباقي التلقائي للفريق (x). */
export const kTeam = (k) => [k.r[0] + k.r[2] + (k.x?.[0] || 0), k.r[1] + k.r[3] + (k.x?.[1] || 0)];
export const teamTotals = (ks) => {
  const out = [0, 0];
  for (const k of ks) {
    const t = kTeam(k);
    out[0] += t[0];
    out[1] += t[1];
  }
  return out;
};
export function winnerOf(totals) {
  if (totals[0] === totals[1]) return null;
  return totals[0] > totals[1] ? 0 : 1;
}
/** Running team totals after each kingdom. */
export function cumulative(ks) {
  const run = [0, 0];
  return ks.map((k) => {
    const t = kTeam(k);
    run[0] += t[0];
    run[1] += t[1];
    return { kingdom: t, total: [run[0], run[1]] };
  });
}

/* ---------- games and history ---------- */
export function makeGame({ teams, players, ks, id, date }) {
  const pt = playerTotals(ks);
  const totals = teamTotals(ks);
  let mvp = 0;
  pt.forEach((v, i) => {
    if (v > pt[mvp]) mvp = i;
  });
  return {
    id,
    date,
    teams: [...teams],
    players: [...players],
    ks: ks.map((k) => ({ t: [...k.t], c: [...k.c], r: [...k.r], x: [k.x?.[0] || 0, k.x?.[1] || 0], king: k.king ?? null, owner: { t: k.owner?.t ?? null, c: k.owner?.c ?? null } })),
    playerTotals: pt,
    totals,
    winner: winnerOf(totals),
    mvp,
  };
}

export const normName = (s) =>
  String(s ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[ً-ٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase();

/** Team and player leaderboards across saved games. */
export function aggregate(history) {
  const teams = new Map();
  const players = new Map();
  const bump = (map, key, name) => {
    if (!map.has(key)) map.set(key, { name, games: 0, wins: 0, losses: 0, ties: 0, points: 0, best: -Infinity });
    const e = map.get(key);
    e.name = name;
    return e;
  };
  for (const g of history) {
    for (let t = 0; t < 2; t++) {
      const key = normName(g.teams[t]);
      if (!key) continue;
      const e = bump(teams, key, g.teams[t].trim());
      e.games++;
      e.points += g.totals[t];
      e.best = Math.max(e.best, g.totals[t]);
      if (g.winner === null) e.ties++;
      else if (g.winner === t) e.wins++;
      else e.losses++;
    }
    for (let i = 0; i < PLAYERS; i++) {
      const key = normName(g.players[i]);
      if (!key) continue;
      const e = bump(players, key, g.players[i].trim());
      e.games++;
      e.points += g.playerTotals[i];
      e.best = Math.max(e.best, g.playerTotals[i]);
      const t = TEAM_OF(i);
      if (g.winner === null) e.ties++;
      else if (g.winner === t) e.wins++;
      else e.losses++;
    }
  }
  const finish = (map) =>
    [...map.values()]
      .map((e) => ({ ...e, avg: Math.round(e.points / e.games), rate: Math.round((e.wins / e.games) * 100) }))
      .sort((a, b) => b.wins - a.wins || b.rate - a.rate || b.points - a.points || a.name.localeCompare(b.name, "ar"));
  return { teams: finish(teams), players: finish(players) };
}

/* ---------- فلتر الشهر والألقاب ---------- */
export const monthOf = (g) => String(g.date || "").slice(0, 7); // "2026-11"
export const monthsOf = (history) => [...new Set(history.map(monthOf).filter(Boolean))].sort().reverse();
export const inMonth = (history, ym) => (ym ? history.filter((g) => monthOf(g) === ym) : history);

/** Per-player extras: longest win streak, best/worst kingdom, kingdoms owned. History is newest first. */
export function playerExtras(history) {
  const m = new Map();
  const get = (key, name) => {
    if (!m.has(key)) m.set(key, { name, streak: 0, cur: 0, bestK: -Infinity, worstK: Infinity, ownedT: 0, ownedC: 0, ownedPts: 0 });
    const e = m.get(key);
    e.name = name;
    return e;
  };
  for (const g of [...history].reverse()) {
    for (let i = 0; i < PLAYERS; i++) {
      const key = normName(g.players[i]);
      if (!key) continue;
      const e = get(key, g.players[i].trim());
      if (g.winner === TEAM_OF(i)) {
        e.cur++;
        e.streak = Math.max(e.streak, e.cur);
      } else e.cur = 0;
      for (const k of g.ks) {
        e.bestK = Math.max(e.bestK, k.r[i]);
        e.worstK = Math.min(e.worstK, k.r[i]);
      }
    }
    for (const k of g.ks) {
      for (const kind of ["t", "c"]) {
        const o = k.owner?.[kind];
        if (o === null || o === undefined) continue;
        const key = normName(g.players[o]);
        if (!key) continue;
        const e = get(key, g.players[o].trim());
        if (kind === "t") e.ownedT++;
        else e.ownedC++;
        e.ownedPts += kTeam(k)[TEAM_OF(o)];
      }
    }
  }
  return m;
}

const ar = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);
/** Titles shown on the leaderboard page. */
export function awards(history) {
  const a = aggregate(history);
  const x = playerExtras(history);
  const pick = (arr, fn) => arr.reduce((best, e) => (best === null || fn(e) > fn(best) ? e : best), null);
  const rows = a.players.map((p) => ({ ...p, ...(x.get(normName(p.name)) || {}) }));
  if (!rows.length) return [];
  const out = [];
  const tab = pick(rows, (e) => e.losses);
  if (tab && tab.losses > 0) out.push({ icon: "🐔", title: "أكثر طبرات", name: tab.name, value: ar(tab.losses, "مرة وحدة", "مرتين", "مرات", "مرة") });
  const st = pick(rows, (e) => e.streak ?? 0);
  if (st && st.streak > 0) out.push({ icon: "🔥", title: "أطول سلسلة فوز", name: st.name, value: ar(st.streak, "لعبة وحدة", "لعبتين", "ألعاب", "لعبة") });
  const best = pick(rows, (e) => e.bestK ?? -Infinity);
  if (best && Number.isFinite(best.bestK)) out.push({ icon: "🏆", title: "أعلى نتيجة في مملكة", name: best.name, value: String(best.bestK) });
  const worst = pick(rows, (e) => -(e.worstK ?? Infinity));
  if (worst && Number.isFinite(worst.worstK)) out.push({ icon: "💥", title: "أسوأ نتيجة في مملكة", name: worst.name, value: String(worst.worstK) });
  const own = pick(rows, (e) => (e.ownedT ?? 0) + (e.ownedC ?? 0));
  if (own && (own.ownedT || own.ownedC)) out.push({ icon: "👑", title: "أكثر صاحب مملكة", name: own.name, value: ar((own.ownedT || 0) + (own.ownedC || 0), "مملكة وحدة", "مملكتين", "ممالك", "مملكة") });
  const kc = new Map();
  for (const g of history) for (const k of g.ks) if (k.king != null && g.players[k.king]) {
    const key = normName(g.players[k.king]);
    const e = kc.get(key) || { name: g.players[k.king].trim(), n: 0 };
    e.n++;
    kc.set(key, e);
  }
  const kk = [...kc.values()].sort((u, v) => v.n - u.n)[0];
  if (kk) out.push({ icon: "👴", title: "أكثر واحد اكل شايب الكبة", name: kk.name, value: ar(kk.n, "مرة وحدة", "مرتين", "مرات", "مرة") });
  return out;
}
