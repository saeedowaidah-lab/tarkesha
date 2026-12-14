import test from "node:test";
import assert from "node:assert/strict";
import {
  blankForm, kingdomFromForm, formFromKingdom, formHasInput, playerTotals, teamTotals, winnerOf,
  cumulative, makeGame, aggregate, digits, toNum, typedSign, normName,
} from "../js/engine.js";

const form = (t, c, neg = [true, true, true, true]) => ({ ...blankForm(), t, c, neg });

test("Arabic-Indic and Persian digits are read as numbers", () => {
  assert.equal(digits("١٢٣"), "123");
  assert.equal(digits("۴۵"), "45");
  assert.equal(toNum("  ٢٠٠ "), 200);
  assert.equal(toNum(""), 0);
});

test("typed sign is detected", () => {
  assert.equal(typedSign("+٥٠"), "pos");
  assert.equal(typedSign("-30"), "neg");
  assert.equal(typedSign("−٣٠"), "neg");
  assert.equal(typedSign("30"), null);
});

const tp = (k) => [k.r[0] + k.r[2] + k.x[0], k.r[1] + k.r[3] + k.x[1]];
const split = (k, kind, team) => [k[kind][team], k[kind][team + 2]];

test("kingdom: trix positive, complex negative by default, result is the sum", () => {
  const k = kingdomFromForm(form(["200", "", "100", ""], ["100", "", "0", ""]));
  assert.deepEqual(k.t, [200, 0, 100, 0]); // الباقي ما ينكتب على لاعب
  assert.deepEqual(k.c, [-100, 0, 0, 0]);
  assert.deepEqual(k.x, [0, 200 - 400]);
  assert.deepEqual(tp(k), [200 + 100 - 100, 200 - 400]);
});

test("complex can be positive per player", () => {
  const k = kingdomFromForm(form(["", "", "", ""], ["100", "", "", ""], [false, true, true, true]));
  assert.equal(k.c[0], 100);
  assert.deepEqual(k.c, [100, 0, 0, 0]);
  assert.equal(k.x[1], -600);
});

test("edit round trip keeps the result, and never invents a remainder", () => {
  const k = kingdomFromForm(form(["350", "", "", ""], ["", "", "", ""]));
  const f = formFromKingdom(k, 2);
  assert.equal(f.edit, 3);
  assert.deepEqual(f.c, ["", "", "", ""]);
  assert.deepEqual(kingdomFromForm(f).r, k.r);
  const k2 = kingdomFromForm(form(["200", "", "100", ""], ["50", "", "0", ""], [false, true, true, true]));
  assert.deepEqual(kingdomFromForm(formFromKingdom(k2, 0)).r, k2.r);
  const k3 = kingdomFromForm({ ...form(["", "", "", ""], ["", "40", "", ""]), src: { t: null, c: 1 } });
  assert.deepEqual(tp(kingdomFromForm(formFromKingdom(k3, 0))), tp(k3));
});

test("empty form has no input", () => {
  assert.equal(formHasInput(blankForm()), false);
  assert.equal(formHasInput(form(["", "", "", "5"], ["", "", "", ""])), true);
});

test("team totals pair players 0+2 and 1+3", () => {
  const ks = [{ r: [100, -50, 150, 50] }, { r: [-200, 0, 0, 0] }];
  assert.deepEqual(playerTotals(ks), [-100, -50, 150, 50]);
  assert.deepEqual(teamTotals(ks), [50, 0]);
});

test("winner and tie", () => {
  assert.equal(winnerOf([10, 5]), 0);
  assert.equal(winnerOf([5, 10]), 1);
  assert.equal(winnerOf([5, 5]), null);
});

test("cumulative totals run after each kingdom", () => {
  const ks = [{ r: [100, -50, 150, 50] }, { r: [-200, 0, 0, 0] }];
  const c = cumulative(ks);
  assert.deepEqual(c[0].kingdom, [250, 0]);
  assert.deepEqual(c[0].total, [250, 0]);
  assert.deepEqual(c[1].kingdom, [-200, 0]);
  assert.deepEqual(c[1].total, [50, 0]);
});

const game = (id, teams, players, rs) =>
  makeGame({ id, date: "2026-11-29T10:00:00Z", teams, players, ks: rs.map((r) => ({ t: [0, 0, 0, 0], c: r, r })) });

test("makeGame fills totals, winner and best player", () => {
  const g = game("a", ["أ", "ب"], ["١", "٢", "٣", "٤"], [[300, -100, 200, -50]]);
  assert.deepEqual(g.totals, [500, -150]);
  assert.equal(g.winner, 0);
  assert.equal(g.mvp, 0);
});

test("aggregate ranks teams by wins, then rate, then points", () => {
  const h = [
    game("1", ["الصقور", "النسور"], ["a", "b", "c", "d"], [[100, 0, 100, 0]]),
    game("2", ["الصقور", "النسور"], ["a", "b", "c", "d"], [[0, 100, 0, 100]]),
    game("3", ["الصقور", "الذيابه"], ["a", "e", "c", "f"], [[200, 0, 200, 0]]),
  ];
  const a = aggregate(h);
  const falcons = a.teams.find((t) => t.name === "الصقور");
  assert.equal(falcons.games, 3);
  assert.equal(falcons.wins, 2);
  assert.equal(falcons.losses, 1);
  assert.equal(falcons.points, 200 + 0 + 400);
  assert.equal(a.teams[0].name, "الصقور");
  assert.equal(falcons.rate, 67);
});

test("aggregate merges the same team written with different hamza/taa", () => {
  assert.equal(normName("  الأَسود "), normName("الاسود"));
  assert.equal(normName("الذيابة"), normName("الذيابه"));
  const h = [
    game("1", ["الأسود", "x"], ["a", "b", "c", "d"], [[10, 0, 10, 0]]),
    game("2", ["الاسود", "y"], ["a", "b", "c", "d"], [[10, 0, 10, 0]]),
  ];
  assert.equal(aggregate(h).teams.filter((t) => normName(t.name) === normName("الاسود")).length, 1);
});

test("aggregate counts tied games as ties for both sides", () => {
  const a = aggregate([game("1", ["أ", "ب"], ["a", "b", "c", "d"], [[10, 10, 0, 0]])]);
  assert.equal(a.teams[0].ties, 1);
  assert.equal(a.teams[1].ties, 1);
});

test("aggregate players use their own totals", () => {
  const a = aggregate([game("1", ["أ", "ب"], ["سعيد", "b", "c", "d"], [[300, 0, -100, 0]])]);
  const s = a.players.find((p) => p.name === "سعيد");
  assert.equal(s.points, 300);
  assert.equal(s.wins, 1);
});

test("auto remainder: trix pool 500 (350 -> other team +150, split between its players)", () => {
  const k = kingdomFromForm(form(["350", "", "", ""], ["", "", "", ""]));
  assert.deepEqual(tp(k), [350, 150]);
  assert.deepEqual(split(k, "t", 1), [0, 0]); // خانات الفريق الثاني فاضية
  assert.deepEqual(k.x, [0, 150]);
});

test("auto remainder: complex pool -500 (-50 -> other -450, +50 -> other -550)", () => {
  const a = kingdomFromForm(form(["", "", "", ""], ["50", "", "", ""]));
  assert.deepEqual(tp(a), [-50, -450]);
  const b = kingdomFromForm(form(["", "", "", ""], ["50", "", "", ""], [false, true, true, true]));
  assert.deepEqual(tp(b), [50, -550]);
  const odd = kingdomFromForm(form(["", "", "", ""], ["175", "", "", ""]));
  assert.deepEqual(tp(odd), [-175, -325]);
  assert.deepEqual(split(odd, "c", 1), [0, 0]);
  assert.deepEqual(odd.x, [0, -325]);
});

test("auto remainder from the second team sums its partners", () => {
  const a = kingdomFromForm(form(["", "100", "", "50"], ["", "", "", ""]));
  assert.deepEqual(tp(a), [350, 150]);
});

test("every kingdom is zero-sum: the typed team decides, the other team is the remainder", () => {
  const f = { ...form(["350", "", "200", ""], ["150", "", "300", ""]), src: { t: 0, c: 0 } };
  assert.equal(kingdomFromForm(f).over.t, true); // 550 > 500
  const ok = kingdomFromForm({ ...form(["300", "", "", ""], ["50", "", "", ""]), src: { t: 0, c: 0 } });
  assert.deepEqual(tp(ok), [250, -250]);
  assert.equal(tp(ok)[0] + tp(ok)[1], 0);
});

test("auto remainder survives edit round trip", () => {
  const k = kingdomFromForm(form(["350", "", "", ""], ["50", "", "", ""], [false, true, true, true]));
  assert.deepEqual(tp(k), [400, -400]);
  const back = kingdomFromForm(formFromKingdom(k, 0));
  assert.deepEqual(back.r, k.r);
  assert.deepEqual(back.x, k.x);
});

test("owner is carried through kingdom, form and game", () => {
  const f = { ...form(["350", "", "", ""], ["50", "", "", ""]), owner: { t: 0, c: 1 } };
  const k = kingdomFromForm(f);
  assert.deepEqual(k.owner, { t: 0, c: 1 });
  assert.deepEqual(formFromKingdom(k, 0).owner, { t: 0, c: 1 });
  const g = makeGame({ teams: ["أ", "ب"], players: ["1", "2", "3", "4"], ks: [k], id: "x", date: "2026-11-01" });
  assert.deepEqual(g.ks[0].owner, { t: 0, c: 1 });
});

test("awards: tabara, streak, best kingdom, month filter", async () => {
  const { awards, inMonth, monthsOf } = await import("../js/engine.js");
  const mk = (id, date, r) => makeGame({ teams: ["أ", "ب"], players: ["سعيد", "خالد", "مهيوب", "فهد"], ks: [{ t: [0, 0, 0, 0], c: [0, 0, 0, 0], r, owner: { t: 0, c: null } }], id, date });
  const h = [mk("3", "2026-12-02", [100, -100, 100, -100]), mk("2", "2026-11-02", [100, -100, 100, -100]), mk("1", "2026-11-01", [-50, 50, -50, 50])];
  assert.deepEqual(monthsOf(h), ["2026-12", "2026-11"]);
  assert.equal(inMonth(h, "2026-11").length, 2);
  const a = awards(h);
  assert.equal(a.find((x) => x.title === "أطول سلسلة فوز").value, "لعبتين");
  assert.equal(a.find((x) => x.title === "أعلى نتيجة في مملكة").value, "100");
  assert.ok(a.find((x) => x.title === "أكثر طبرات"));
});

test("both teams typed: totals must match the pools, otherwise flagged", () => {
  const bad = kingdomFromForm(form(["", "350", "350", ""], ["", "115", "175", ""]));
  assert.equal(bad.bad.t, 200);
  assert.equal(bad.bad.c, 210);
  const ok = kingdomFromForm(form(["350", "150", "", ""], ["175", "325", "", ""]));
  assert.deepEqual([ok.bad.t, ok.bad.c], [0, 0]);
});

test("row = kingdom of its owner: other team gets the remainder in totals only", async () => {
  const { kingdomFromRow, teamTotals } = await import("../js/engine.js");
  const f = form(["200", "", "", ""], ["175", "", "", ""]);
  const a = kingdomFromRow(f, 0);
  assert.deepEqual(a.r, [25, 0, 0, 0]);
  assert.deepEqual(a.x, [0, -25]);
  const g = form(["", "350", "", ""], ["", "155", "", ""]);
  const b = kingdomFromRow(g, 1);
  assert.deepEqual(b.x, [-195, 0]);
  assert.deepEqual(teamTotals([a, b]), [-170, 170]);
});

test("king of hearts is kept per kingdom and counted in awards", async () => {
  const { kingdomFromRow, makeGame, awards } = await import("../js/engine.js");
  const f = { ...form(["200", "", "", ""], ["175", "", "", ""]), king: [null, 2, null, null] };
  assert.equal(kingdomFromRow(f, 0).king, null);
  const g = { ...f, king: [3, null, null, null] };
  const k = kingdomFromRow(g, 0);
  assert.equal(k.king, 3);
  const game = makeGame({ teams: ["أ", "ب"], players: ["1", "2", "3", "فهد"], ks: [k], id: "k", date: "2026-12-01" });
  assert.equal(game.ks[0].king, 3);
  assert.ok(awards([game]).find((x) => x.name === "فهد" && x.title.includes("شايب")));
});
