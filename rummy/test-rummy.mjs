#!/usr/bin/env node
/**
 * test-rummy.mjs — Indian Rummy's pack, deal, wild joker, draws, melds,
 * declarations, drops, the count, the stock running out, pool and single
 * deal, secrecy, arrangements, the rules only the first time, handover, and
 * the bots over many full games.
 *
 *   node rummy/test-rummy.mjs
 *
 * Plays the managed rules the platform runs on the host (SDK v2). A position
 * is set up by editing a snapshot and restoring it, as an heir would. Melds
 * are also checked by a brute-force checker of the test's own (`brute`), so
 * the rules are not only checked against themselves.
 */
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("./rummy-rules.js", import.meta.url), "utf8"))();
const { bench } = await import("./bench-rummy.mjs");
const R = globalThis.rummyRules;
const { SUITS, RANKS, PRINTED, CARDS, isPrinted, suitOf, rankOf, isJoker, valueOf, cardOf, nameOf, faceOf, wildFor, classify, declaration, count, findDeclaration, game } = R;

let failures = 0;
const check = (label, ok, detail = "") => {
	console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${ok || !detail ? "" : ` — ${detail}`}`);
	if (!ok) failures++;
};
const seatsOf = (n, bots = false) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, bot: bots && i > 0 }));
/** A card from text: "10h", "As", "Kd'" (the second pack's), "X0"–"X3" (printed jokers). */
const C = (txt) => {
	const j = /^X([0-3])$/.exec(txt);
	if (j) return PRINTED + Number(j[1]);
	const m = /^(10|[A2-9JQK])([shdc])(')?$/.exec(txt);
	if (!m) throw new Error(`no card ${txt}`);
	return cardOf({ s: "spades", h: "hearts", d: "diamonds", c: "clubs" }[m[2]], m[1], m[3] ? 1 : 0);
};
const Cs = (txt) => txt.split(/\s+/).filter(Boolean).map(C);
const v = (g, seat = "p0") => g.view({ seat });
const sorted = (a) => [...a].sort((x, y) => x - y);
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// ------------------------------------------------------------ the checker

/**
 * The test's own meld check, by brute force: try every suit and every window
 * of places (A as 1 or 14) for a sequence, and every rank for a set, placing
 * each card where it may go. A wild card may stand as itself or as a joker.
 * Returns "pure", "impure", "set" or null.
 */
function brute(ids, wild) {
	if (ids.length < 3 || new Set(ids).size !== ids.length) return null;
	const isJ = (c) => isPrinted(c) || rankOf(c) === wild;
	const places = (c) => (rankOf(c) === "A" ? [1, 14] : [RANKS.indexOf(rankOf(c)) + 1]);
	let best = null;
	const n = ids.length;
	// Sequences: a suit, a start; every card is in a slot as itself, or a joker.
	if (n <= 13) {
		for (const suit of SUITS) {
			for (let a = 1; a + n - 1 <= 14; a++) {
				const slots = Array.from({ length: n }, (_, k) => a + k);
				// Try every subset of the cards acting as themselves.
				for (let m = 0; m < 1 << n; m++) {
					const selves = ids.filter((_, k) => (m >> k) & 1);
					const jokers = ids.filter((_, k) => !((m >> k) & 1));
					if (!selves.length) continue;
					if (jokers.some((c) => !isJ(c))) continue;
					if (selves.some((c) => isPrinted(c) || suitOf(c) !== suit)) continue;
					// Each self card takes a distinct slot.
					const used = new Set();
					let ok = true;
					for (const c of selves) {
						const p = places(c).find((q) => slots.includes(q) && !used.has(q));
						if (p === undefined) {
							ok = false;
							break;
						}
						used.add(p);
					}
					// No ace in both of its places: a slot window holds only one of 1 and 14 when n <= 13.
					if (!ok) continue;
					if (!jokers.length) return "pure";
					best = "impure";
				}
			}
		}
	}
	if (best) return best;
	if (n <= 4) {
		for (const rank of RANKS) {
			for (let m = 0; m < 1 << n; m++) {
				const selves = ids.filter((_, k) => (m >> k) & 1);
				const jokers = ids.filter((_, k) => !((m >> k) & 1));
				if (!selves.length || jokers.some((c) => !isJ(c))) continue;
				if (selves.some((c) => isPrinted(c) || rankOf(c) !== rank)) continue;
				if (new Set(selves.map(suitOf)).size !== selves.length) continue;
				return "set";
			}
		}
	}
	return null;
}
/** The test's own check of a declaration: every group a meld (by brute), two sequences, one pure. */
function bruteDeclaration(groups, hand, wild) {
	const flat = groups.flat();
	if (!same(flat, hand) || new Set(flat).size !== flat.length) return false;
	const kinds = groups.map((g) => brute(g, wild));
	if (kinds.includes(null)) return false;
	const pure = kinds.filter((k) => k === "pure").length;
	return pure >= 1 && pure + kinds.filter((k) => k === "impure").length >= 2;
}
/** Every card exactly once across hands, stock, pile and dead hands. */
function conserved(s) {
	const all = [...s.hands.flat(), ...s.stock, ...s.pile, ...s.dead];
	const n = s.house?.jokers === "cut" ? PRINTED : CARDS; // only the cut joker wild: no printed jokers in the deck
	return all.length === n && new Set(all).size === n && all.every((c) => Number.isInteger(c) && c >= 0 && c < n);
}

/** A game of n seats, set up and dealt (seat 0 plays first), then edited by `edit(s)`. */
function table(n, edit, house = {}, bots = false) {
	const g = game();
	g.init({ seats: seatsOf(n, bots), seed: 11, match: 0, first: "p0" });
	if (v(g).phase === "setup") {
		g.apply({ action: { house }, by: "p0" });
		g.apply({ action: { start: true }, by: "p0" });
	}
	if (edit) {
		const snap = g.snapshot();
		edit(snap.s);
		g.restore({ snapshot: snap });
	}
	return g;
}
/**
 * A position: hands (text), the wild rank, the pile top and the rest of the
 * pack in the stock. Every hand is one group.
 */
function inPlay(s, hands, { wild = "9", cut = null, pile = [], turn = 0, drawn = false, hasDrawn = null } = {}) {
	s.hands = hands.map((h) => Cs(h));
	const ids = [...s.hands.flat(), ...pile.map(C)];
	if (new Set(ids).size !== ids.length) throw new Error(`a card twice in the position: ${ids.filter((c, i) => ids.indexOf(c) !== i).map(nameOf)}`);
	s.groups = s.hands.map((h) => (h.length ? [[...h]] : []));
	s.pile = pile.map(C);
	s.cut = cut ? C(cut) : cardOf("spades", wild === "A" ? "2" : wild, 1);
	s.wild = wild;
	if (cut && isPrinted(C(cut))) s.wild = "A";
	const used = new Set([...s.hands.flat(), ...s.pile]);
	s.stock = Array.from({ length: CARDS }, (_, i) => i).filter((c) => !used.has(c));
	s.cutInStock = false;
	s.dead = [];
	s.status = s.hands.map(() => "in");
	s.turn = turn;
	s.drawn = drawn;
	s.took = null;
	s.hasDrawn = hasDrawn ?? s.hands.map(() => false);
	s.taken = s.hands.map(() => []);
	s.penalty = s.hands.map(() => 0);
	s.wrong = [];
	s.phase = "play";
}

console.log("\nthe pack");
{
	check("108 cards: two packs of 52 and four printed jokers", CARDS === 108 && PRINTED === 104 && [104, 105, 106, 107].every(isPrinted) && !isPrinted(103));
	const faces = new Map();
	for (let i = 0; i < 104; i++) faces.set(`${rankOf(i)}${suitOf(i)}`, (faces.get(`${rankOf(i)}${suitOf(i)}`) ?? 0) + 1);
	check("every card twice, once in each pack", faces.size === 52 && [...faces.values()].every((n) => n === 2));
	check("cards by text round-trip", nameOf(C("10h")) === "10♥" && nameOf(C("As'")) === "A♠" && C("As'") === 52 + C("As") && nameOf(C("X2")) === "Joker" && faceOf(C("Kd'")) === faceOf(C("Kd")));
	check("values: A K Q J 10, numbers their face", valueOf(C("As"), "9") === 10 && valueOf(C("Kh"), "9") === 10 && valueOf(C("Qd"), "9") === 10 && valueOf(C("Jc"), "9") === 10 && valueOf(C("10s"), "9") === 10 && valueOf(C("7h"), "9") === 7 && valueOf(C("2c"), "9") === 2);
	check("jokers count 0: printed, and every card of the wild rank", valueOf(C("X0"), "9") === 0 && valueOf(C("9s"), "9") === 0 && valueOf(C("9h'"), "9") === 0 && valueOf(C("8h"), "9") === 8);
	check("the wild rank: the cut card's; a printed joker cut makes aces wild", wildFor(C("5d")) === "5" && wildFor(C("X3")) === "A" && isJoker(C("Ah"), "A") && !isJoker(C("Ah"), "5"));
}

console.log("\nthe deal");
for (const n of [2, 3, 4, 5, 6]) {
	const g = game();
	g.init({ seats: seatsOf(n), seed: 100 + n, match: 0, first: "p1" });
	g.apply({ action: { start: true }, by: "p0" });
	const s = g.snapshot().s;
	const w = v(g, "p1");
	const ok = s.hands.every((h) => h.length === 13) && s.pile.length === 1 && s.stock.length === CARDS - 13 * n - 1 && conserved(s);
	check(`${n} players: thirteen each, one card up, the rest in the stock, every card once`, ok, JSON.stringify({ hands: s.hands.map((h) => h.length), stock: s.stock.length }));
	if (n === 4) {
		check("the cut card lies under the stock (drawn last) and sets the wild rank", s.stock[0] === s.cut && s.wild === wildFor(s.cut) && w.cut === s.cut && w.wild === s.wild && w.cutInStock === true);
		check("`first` plays first; the dealer sits before them", w.turn === 1 && w.dealer === 0 && w.phase === "play" && w.drawn === false);
		check("the hand starts grouped by suit, A to K, jokers last", w.groups.every((g) => g.every((c) => suitOf(c) === suitOf(g[0]))) && same(w.cards, s.hands[1]));
	}
}
{
	// A printed joker cut: aces are wild for the deal.
	let found = null;
	for (let seed = 1; seed < 4000 && !found; seed++) {
		const g = game();
		g.init({ seats: seatsOf(3), seed, match: 0, first: "p0" });
		g.apply({ action: { start: true }, by: "p0" });
		if (isPrinted(g.snapshot().s.cut)) found = g;
	}
	check("a deal where the cut card is a printed joker: aces are wild", !!found && v(found).wild === "A" && isPrinted(v(found).cut));
	check("…and an ace stands in for any card", classify(Cs("5h 6h Ac"), "A") === "impure" && classify(Cs("Ah 2h 3h"), "A") === "pure");
}

console.log("\ndrawing and discarding");
{
	const hands = ["2s 3s 4s 7h 8h 9d Jc Qc Kc 5d 6c 2h X0", "As Ks Qs 3h 4h 5h 6d 7d 8d 10c 10d 10h 2c"];
	let g = table(2, (s) => inPlay(s, hands, { pile: ["Jd"] }));
	check("out of turn is refused", g.apply({ action: { draw: "stock" }, by: "p1" }) === "not your turn");
	check("a discard before drawing is refused", g.apply({ action: { discard: C("2s") }, by: "p0" }) === "draw a card first");
	check("a declaration before drawing is refused", g.apply({ action: { declare: C("2s") }, by: "p0" }) === "draw a card first");
	check("drawing from nowhere is refused", g.apply({ action: { draw: "hand" }, by: "p0" }) === "draw from the stock or the pile");
	check("the view offers the pile's top", v(g).canTake === true && v(g).top === C("Jd") && v(g).pile === 1 && v(g, "p1").canTake === false);
	g.apply({ action: { draw: "pile" }, by: "p0" });
	let w = v(g);
	check("taking the top of the pile: it is in your hand, everyone sees what you took", w.cards.length === 14 && w.cards.includes(C("Jd")) && w.pile === 0 && v(g, "p1").took === C("Jd") && w.drawn);
	check("the card drawn joins your groups as a group of its own, at the end", JSON.stringify(w.groups[w.groups.length - 1]) === JSON.stringify([C("Jd")]));
	check("drawing twice is refused", g.apply({ action: { draw: "stock" }, by: "p0" }) === "you have drawn: discard a card");
	check("dropping after drawing is refused", g.apply({ action: { drop: true }, by: "p0" }) === "drop before you draw");
	check("discarding a card you don't hold is refused", g.apply({ action: { discard: C("As") }, by: "p0" }) === "that card is not in your hand");
	g.apply({ action: { discard: C("9d") }, by: "p0" });
	w = v(g, "p1");
	check("the discard tops the pile; the turn moves on", w.top === C("9d") && w.turn === 1 && v(g).cards.length === 13 && !v(g).cards.includes(C("9d")));
	check("a discarded card of the wild rank can't be taken", w.canTake === false && g.apply({ action: { draw: "pile" }, by: "p1" }) === "a joker on the pile can't be taken");
	const before = v(g, "p1").stock;
	g.apply({ action: { draw: "stock" }, by: "p1" });
	w = v(g, "p1");
	check("drawing from the stock: one card fewer there, one more in hand", w.stock === before - 1 && w.cards.length === 14 && w.counts[1] === 14);
	g.apply({ action: { discard: C("2c") }, by: "p1" });
	g.apply({ action: { draw: "stock" }, by: "p0" });
	g.apply({ action: { discard: C("X0") }, by: "p0" });
	check("a discarded printed joker can't be taken either", g.apply({ action: { draw: "pile" }, by: "p1" }) === "a joker on the pile can't be taken");
	g = table(2, (s) => inPlay(s, hands, { pile: ["9h"] }));
	check("nor a joker turned up at the deal (VERIFY: some sites let the first player take it)", v(g).canTake === false && g.apply({ action: { draw: "pile" }, by: "p0" }) === "a joker on the pile can't be taken");
}

console.log("\nmelds: sequences");
{
	const cases = [
		["A-2-3, the ace low", "Ah 2h 3h", "9", "pure"],
		["Q-K-A, the ace high", "Qh Kh Ah", "9", "pure"],
		["J-Q-K-A", "Ah Jh Kh Qh", "9", "pure"],
		["no turning the corner: K-A-2", "Kh Ah 2h", "9", null],
		["…nor Q-K-A-2", "Qh Kh Ah 2h", "9", null],
		["one suit only", "4h 5h 6s", "9", null],
		["consecutive only", "4h 5h 7h", "9", null],
		["three or more", "4h 5h", "9", null],
		["A to K, thirteen long", "Ah 2h 3h 4h 5h 6h 7h 8h 9h 10h Jh Qh Kh", "4", "pure"],
		["a card twice is not a sequence", "4h 5h 5h' 6h", "9", null],
		["the same card id twice is nothing", "4h 4h 5h", "9", null],
		["a printed joker for a missing card: impure", "4h X0 6h", "9", "impure"],
		["a joker at the end", "4h 5h X1", "9", "impure"],
		["a wild card as a joker", "4h 9s 6h", "9", "impure"],
		["a wild card in its own place is itself: still pure", "8h 9h 10h", "9", "pure"],
		["K-A and a joker is Q-K-A", "Kh Ah X0", "9", "impure"],
		["two jokers and a card", "X0 X1 7c", "9", "impure"],
		["jokers alone are not a meld (VERIFY)", "X0 X1 X2", "9", null],
		["two of the wild rank and a joker: one as itself, a sequence", "9s 9d X0", "9", "impure"],
	];
	for (const [label, txt, wild, want] of cases) {
		let ids;
		try {
			ids = Cs(txt);
		} catch {
			ids = null;
		}
		if (!ids) continue;
		const got = classify(ids, wild);
		check(`${label}: ${want ?? "no meld"}`, got === want && brute(ids, wild) === want, `rules ${got}, brute ${brute(ids, wild)}`);
	}
	check("two of the wild rank in one suit with a third card: 8 9 and a 9 as the 10", classify(Cs("8h 9h 9s"), "9") === "impure" && brute(Cs("8h 9h 9s"), "9") === "impure");
}

console.log("\nmelds: sets");
{
	const cases = [
		["three of a rank, three suits", "7s 7h 7d", "9", "set"],
		["four of a rank, four suits", "7s 7h 7d 7c", "9", "set"],
		["two of one suit (the second pack's) is not a set", "7s 7s' 7h", "9", null],
		["five is too many", "7s 7h 7d 7c 7s'", "9", null],
		["two ranks", "7s 7h 8d", "9", null],
		["a joker stands in", "7s 7h X0", "9", "set"],
		["a wild card stands in", "7s 7h 9c", "9", "set"],
		["…but four cards and a joker is too many", "7s 7h 7d 7c X0", "9", null],
		["three of the wild rank: one as itself, two standing in, a sequence", "9s 9h 9d", "9", "impure"],
		["three of a non-wild rank are a set", "9s 9h 9d", "4", "set"],
		["a card and two jokers: a sequence too, so it counts as one", "7s X0 X1", "9", "impure"],
	];
	for (const [label, txt, wild, want] of cases) {
		const ids = Cs(txt);
		check(`${label}: ${want ?? "no meld"}`, classify(ids, wild) === want && brute(ids, wild) === want, `rules ${classify(ids, wild)}, brute ${brute(ids, wild)}`);
	}
	// Every three-card group of a small pool: the rules agree with the brute force.
	const pool = Cs("Ah 2h 3h Kh Qh 4h 4s 4d 5h 9h 9s X0 7c 7c'");
	let agree = 0;
	let all = 0;
	for (const wild of ["9", "4", "A"]) {
		for (let a = 0; a < pool.length; a++) for (let b = a + 1; b < pool.length; b++) for (let c = b + 1; c < pool.length; c++) {
			all++;
			const g = [pool[a], pool[b], pool[c]];
			if (classify(g, wild) === brute(g, wild)) agree++;
			else console.log("    differ:", g.map(nameOf).join(" "), wild, classify(g, wild), brute(g, wild));
		}
		for (let a = 0; a < pool.length; a++) for (let b = a + 1; b < pool.length; b++) for (let c = b + 1; c < pool.length; c++) for (let d = c + 1; d < pool.length; d++) {
			all++;
			const g = [pool[a], pool[b], pool[c], pool[d]];
			if (classify(g, wild) === brute(g, wild)) agree++;
			else console.log("    differ:", g.map(nameOf).join(" "), wild, classify(g, wild), brute(g, wild));
		}
	}
	check(`every group of three and four from a pool, three wild ranks: the rules agree with brute force (${agree}/${all})`, agree === all);
}

console.log("\nmelds in the order they read");
{
	const o = (txt, wild) => R.orderGroup(Cs(txt), wild).map(nameOf).join(" ");
	check("a sequence low to high", o("4h Ah 2h 3h 5h", "6") === "A♥ 2♥ 3♥ 4♥ 5♥");
	check("the ace high after a K", o("Qh Ah Kh Jh", "9") === "J♥ Q♥ K♥ A♥");
	check("a joker in the gap it fills", o("Ac 4c 2c X0 6h", "6") === "A♣ 2♣ Joker 4♣ 6♥");
	check("a spare joker before an ace-high run", o("Kh X0 Ah", "9") === "Joker K♥ A♥");
	check("a wild card in its own place stays there", o("9h 8h 10h", "9") === "8♥ 9♥ 10♥");
	check("a set: its cards, then the jokers", o("7s X0 7h", "9") === "7♠ 7♥ Joker");
	check("the arrangements the rules give are in that order", count(Cs("4h Ah 2h 3h 5h Kd Kc Ks 9s 8s 10s 2c 3d"), "6").groups.every((g) => JSON.stringify(g) === JSON.stringify(R.orderGroup(g, "6"))));
}

console.log("\na declaration");
{
	const hand = Cs("Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks");
	const ok = declaration([Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")], hand, "9");
	check("a pure sequence, an impure one and two sets: valid", ok.ok && JSON.stringify(ok.kinds) === '["pure","impure","set","set"]');
	const noPure = Cs("Ah 2h X0 5s 6s X1 8s 7d 7c 7h Kd Kc Ks");
	check("two sequences, neither pure: not valid", declaration([Cs("Ah 2h X0"), Cs("5s 6s X1 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")], noPure, "9").reason === "no pure sequence");
	const onePure = Cs("Ah 2h 3h 5s 5d 5c 7d 7c 7h Kd Kc Ks X0");
	check("one pure sequence and sets: it needs a second sequence", declaration([Cs("Ah 2h 3h"), Cs("5s 5d 5c X0"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")], onePure, "9").reason === "it needs a second sequence");
	check("two pure sequences and sets: valid", declaration([Cs("Ah 2h 3h"), Cs("5s 6s 7s 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")], Cs("Ah 2h 3h 5s 6s 7s 8s 7d 7c 7h Kd Kc Ks"), "9").ok);
	check("a group that is no meld: not valid", declaration([Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c Kh"), Cs("Kd Kc 7h")], Cs("Ah 2h 3h 5s 6s X0 8s 7d 7c Kh Kd Kc 7h"), "9").reason === "a group is not a sequence or a set");
	check("groups missing a card: not valid", !declaration([Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h")], hand, "9").ok);
	check("findDeclaration finds one in a hand that has one", bruteDeclaration(findDeclaration(hand, "9")?.groups ?? [], hand, "9"));
	check("…and none in a hand that has none", findDeclaration(onePure, "9") === null && findDeclaration(noPure, "9") === null);
	// A wild card in its own place keeps a sequence pure: the hand's only pure one.
	const wildPure = Cs("8h 9h 10h 5s 6s 9c 8s 7d 7c 7h Kd Kc Ks");
	check("a wild card in its own place makes the pure sequence a declaration needs", findDeclaration(wildPure, "9") !== null && bruteDeclaration(findDeclaration(wildPure, "9").groups, wildPure, "9"));
	// Spare jokers go into a sequence.
	const spare = Cs("Ah 2h 3h 5s 6s 7s 7d 7c 7h Kd Kc X0 X1");
	const d = findDeclaration(spare, "9");
	check("spare jokers are put in a group, so every card is in one", !!d && bruteDeclaration(d.groups, spare, "9"), JSON.stringify(d?.groups.map((g) => g.map(nameOf))));
}

console.log("\nthe count");
{
	const t = (hand, wild = "9") => count(Cs(hand), wild);
	let c = t("Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks");
	check("a hand that could declare counts 0", c.points === 0);
	c = t("2h 3h 4s 5d 6c 7s 8d 10c Jh Qs Kd Ac X0");
	check("no meld at all: every card, the joker 0 (2+3+4+5+6+7+8+10+10+10+10+10 = 85), capped at 80", c.raw === 85 && c.points === 80, JSON.stringify(c.raw));
	c = t("2h 3h 4s 5d 6c 7s 8d 10c Jh 2s 2d 3c X0");
	check("no pure sequence, a set and an impure sequence: every card counts (2+3+4+5+6+7+8+10+10+2+2+3 = 62)", c.points === 62, `${c.points}`);
	c = t("2h 3h 4h 5d 5c 5s 8d 8c 8s Kd Kc Ks 7c");
	check("a pure sequence and sets but no second sequence: only the sequence is left out (5×3 + 8×3 + 10×3 + 7 = 76)", c.points === 76, `${c.points} ${JSON.stringify(c.groups.map((g) => g.map(nameOf)))}`);
	c = t("2h 3h 4h 6d 7d X0 8c 8s 8d Kd Kc 4c 7c");
	// 2-3-4♥ and 6-7-8♦ pure, K K and the joker a set: 8♣ 8♠ 4♣ 7♣ = 27 (better than 6-7♦ with the joker and 8 8 8: 31).
	check("a pure sequence and a second: every meld left out, the best way (8+8+4+7 = 27)", c.points === 27, `${c.points}`);
	c = t("2h 3h 4h 5s 6s 9c Qd Qc 3s 3d Kh Jh Ad");
	// The one joker is best as the Q♥ in J-Q-K♥ (20 left out), not the 7♠ (11) or a third Q (20, but no second sequence).
	check("the joker goes where it saves most: J-Q-K♥ with the wild 9; 5 6 Q Q 3 3 A count 47", c.points === 47, `${c.points} ${JSON.stringify(c.groups.map((g) => g.map(nameOf)))}`);
	c = t("9h 10h Jh 2s 3d 4c 5h 6s 7d 8c Qs Kd 9s'");
	check("cards of the wild rank count 0 in the count (here 9s)", c.points === 2 + 3 + 4 + 5 + 6 + 7 + 8 + 10 + 10, `${c.points}`);
	c = t("Ah 2h 3h Kh Qh Jh 5s 5d 5c 7c 7d 7s 10s");
	check("two pure sequences (A-2-3♥, J-Q-K♥) and two sets: only the 10 counts", c.points === 10, `${c.points}`);
	// Every reported arrangement is honest: the groups are melds (brute), the rest counts to the points.
	let honest = 0;
	const r = R.rng(7);
	for (let k = 0; k < 120; k++) {
		const deck = Array.from({ length: CARDS }, (_, i) => i);
		for (let i = deck.length - 1; i > 0; i--) {
			const j = r.int(i + 1);
			[deck[i], deck[j]] = [deck[j], deck[i]];
		}
		const hand = deck.slice(0, 13);
		const wild = RANKS[r.int(13)];
		const x = count(hand, wild);
		const kinds = x.groups.map((g) => brute(g, wild));
		const flat = [...x.groups.flat(), ...x.dead];
		const pure = kinds.filter((q) => q === "pure").length;
		const seqs = pure + kinds.filter((q) => q === "impure").length;
		const excused = pure && seqs >= 2 ? x.groups.flat() : pure ? x.groups.filter((_, i) => kinds[i] === "pure").flat() : [];
		const owed = Math.min(80, hand.filter((cd) => !excused.includes(cd)).reduce((a, cd) => a + valueOf(cd, wild), 0));
		if (same(flat, hand) && !kinds.includes(null) && owed === x.points && x.points <= Math.min(80, x.raw)) honest++;
	}
	check(`120 random hands: the arrangement shown is melds and its count is the points (${honest}/120)`, honest === 120);
	// The least count, found again independently: every group of three to five
	// cards the brute force calls a meld (a longer sequence splits into shorter
	// ones, no worse), then the best choice of them. Hands rich in jokers too.
	const least = (hand, wild) => {
		const n = hand.length;
		const melds = [];
		for (let m = 0; m < 1 << n; m++) {
			const k = m.toString(2).replace(/0/g, "").length;
			if (k < 3 || k > 5) continue;
			const kind = brute(hand.filter((_, i) => (m >> i) & 1), wild);
			if (kind) melds.push({ m, kind });
		}
		const val = hand.map((c) => valueOf(c, wild));
		const memo = new Map();
		const best = (mask, np, ns, pureOnly) => {
			if (!mask) return np || ns ? Infinity : 0;
			const key = `${mask},${np},${ns},${pureOnly}`;
			if (memo.has(key)) return memo.get(key);
			const low = mask & -mask;
			const p = 31 - Math.clz32(low);
			let b = val[p] + best(mask ^ low, np, ns, pureOnly);
			for (const { m, kind } of melds) {
				if (!(m & low) || (m & mask) !== m || (pureOnly && kind !== "pure")) continue;
				b = Math.min(b, best(mask & ~m, kind === "pure" ? 0 : np, kind === "set" ? ns : Math.max(0, ns - 1), pureOnly));
			}
			memo.set(key, b);
			return b;
		};
		const all = (1 << n) - 1;
		return Math.min(80, val.reduce((a, b) => a + b, 0), best(all, 1, 2, false), best(all, 1, 0, true));
	};
	let agreeing = 0;
	const tries = 40;
	for (let k = 0; k < tries; k++) {
		const deck = Array.from({ length: CARDS }, (_, i) => i);
		for (let i = deck.length - 1; i > 0; i--) {
			const j = r.int(i + 1);
			[deck[i], deck[j]] = [deck[j], deck[i]];
		}
		// Half the hands get two or three extra jokers in place of cards.
		let hand = deck.filter((c) => !isPrinted(c)).slice(0, 13);
		if (k % 2) hand = [...hand.slice(0, 10 + (k % 4 === 1 ? 1 : 0)), ...[104, 105, 106].slice(0, k % 4 === 1 ? 2 : 3)];
		const wild = RANKS[r.int(13)];
		const want = least(hand, wild);
		const got = count(hand, wild).points;
		if (want === got) agreeing++;
		else console.log("    differ:", hand.map(nameOf).join(" "), "wild", wild, "rules", got, "independent", want);
	}
	check(`${tries} random hands, half rich in jokers: the count is the least possible, found independently (${agreeing}/${tries})`, agreeing === tries);
}

console.log("\ndeclaring");
{
	const win = "Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks";
	const loser = "2c 3c 4c 5h 5d 5c Qd Qs Js 10s 4d 6h 8h";
	let g = table(3, (s) => inPlay(s, [win, loser, "As Ad Ac 2s 2d 3s 3d 4s 4h 6c 6d 8c 8d"], { pile: ["10d"], wild: "9" }), { mode: "points" });
	g.apply({ action: { draw: "pile" }, by: "p0" });
	const groups = [Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")];
	check("groups that hold the finish card are refused, not a wrong show", g.apply({ action: { declare: C("10d"), groups: [...groups.slice(0, 3), Cs("Kd Kc Ks 10d")] }, by: "p0" }) === "the groups must hold your other thirteen cards, each once" && v(g).phase === "play");
	g.apply({ action: { declare: C("10d"), groups }, by: "p0" });
	let w = v(g, "p1");
	check("a valid declaration ends the deal: the declarer wins it with 0", w.phase === "over" && w.outcome.winner === 0 && w.outcome.points[0] === 0);
	check("the others count: 2-3-4♣ and 10-J-Q♠ pure, 5 5 5 a set: Q♦ 4♦ 6♥ 8♥ = 28", w.outcome.points[1] === 28, `${w.outcome.points[1]}`);
	check("…and every hand is shown, arranged", w.outcome.reveal[0].groups.length === 4 && w.outcome.reveal[1].points === 28 && w.outcome.status[0] === "won");
	const res = g.result();
	check("one deal (the mode here): the lowest count first", res?.kind === "ffa" && res.ranking[0][0] === "p0" && res.scores.p0 === 0, JSON.stringify(res));

	// Declaring with the arrangement kept: no groups sent.
	g = table(2, (s) => {
		inPlay(s, [win, loser], { pile: ["10d"] });
		s.groups[0] = [...groups.map((x) => [...x])];
	}, { mode: "pool" });
	g.apply({ action: { draw: "pile" }, by: "p0" });
	check("the view says which loose card finishes a ready arrangement", v(g).ready === C("10d"));
	g.apply({ action: { declare: C("10d") }, by: "p0" });
	w = v(g);
	check("a declaration from the arrangement kept, with no groups sent", w.phase === "deal-over" && w.outcome.winner === 0 && w.totals[1] === w.outcome.points[1]);
}

console.log("\na wrong declaration");
{
	const bad = "Ah 2h 3h 5s 5d 5c 7d 7c 7h Kd Kc Ks X0";
	let g = table(3, (s) => inPlay(s, [bad, "2c 3c 4c 5h' 6h 7h' Qd Qs Js 10s 4d 6d 8h", "As Ad Ac 2s 2d 3s 3d 4s 4h 6c 7s 8c 8d"], { pile: ["10d"] }), { mode: "pool" });
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10d"), groups: [Cs("Ah 2h 3h"), Cs("5s 5d 5c X0"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")] }, by: "p0" });
	let w = v(g, "p1");
	check("one pure sequence and sets declared: a wrong show; the declarer takes 80 and is out of the deal", w.phase === "play" && w.status[0] === "wrong" && w.penalty[0] === 80 && w.counts[0] === 0 && w.wrong[0]?.reason === "it needs a second sequence");
	check("the others play on: the next player's turn, the finish card on the pile", w.turn === 1 && w.top === C("10d"));
	check("the wrong declarer can't move any more", g.apply({ action: { draw: "stock" }, by: "p0" }) === "you are out of this deal");
	check("their hand is not shown while the deal goes on", ["p1", "p2", null].every((seat) => !("groups" in v(g, seat).wrong[0]) && v(g, seat).outcome === null && v(g, seat).groups.flat().every((c) => !Cs(bad).includes(c))));
	g.apply({ action: { drop: true }, by: "p1" });
	w = v(g, "p2");
	check("a drop leaves one player: they win the deal; the wrong show is 80, the drop 20", w.phase === "deal-over" && w.outcome.winner === 2 && w.outcome.points.join() === "80,20,0" && w.totals.join() === "80,20,0");
	check("…and at the end the wrong show's groups are shown", w.outcome.reveal[0]?.wrong === "it needs a second sequence" && w.outcome.reveal[0].points === 80);
	g = table(2, (s) => inPlay(s, [bad, "2c 3c 4c 5h' 6h 7h' Qd Qs Js 10s 4d 6d 8h"], { pile: ["10d"] }), { mode: "pool" });
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10d") }, by: "p0" });
	w = v(g);
	check("two players: a wrong show ends the deal, the other wins it", w.phase === "deal-over" && w.outcome.winner === 1 && w.outcome.points.join() === "80,0");
}

console.log("\ndrops");
{
	const hands = ["2s 3s 4s 7h 8h 9d Jc Qc Kc 5d 6c 2h X0", "As Ks Qs 3h 4h 5h 6d 7d 8d 10c 10d 10h 2c", "Ac 3c 4c 5c 6h 7h' 8h' 9h 10s Js Qd Kd 2d"];
	let g = table(3, (s) => inPlay(s, hands, { pile: ["Jd"] }), { mode: "pool" });
	check("before your first draw a drop costs 20", v(g).canDrop && v(g).dropCost === 20);
	g.apply({ action: { drop: true }, by: "p0" });
	let w = v(g, "p1");
	check("dropped: 20, out of the deal, the hand gone, the turn moves on", w.status[0] === "dropped" && w.penalty[0] === 20 && w.counts[0] === 0 && w.turn === 1);
	check("a dropped player can't arrange or move", g.apply({ action: { arrange: [] }, by: "p0" }) === "you are not in this deal");
	g.apply({ action: { draw: "stock" }, by: "p1" });
	g.apply({ action: { discard: C("2c") }, by: "p1" });
	g.apply({ action: { draw: "stock" }, by: "p2" });
	g.apply({ action: { discard: C("2d") }, by: "p2" });
	check("after a draw, a drop costs 40 (a middle drop)", v(g, "p1").dropCost === 40);
	g.apply({ action: { drop: true }, by: "p1" });
	w = v(g, "p2");
	check("one left: they win the deal; 20, 40 and 0", w.phase === "deal-over" && w.outcome.points.join() === "20,40,0" && w.outcome.winner === 2);
	const s = g.snapshot().s;
	check("every card is still accounted for (dropped hands set aside)", [...s.hands.flat(), ...s.stock, ...s.pile, ...s.dead].length === CARDS);
}

console.log("\nthe stock runs out");
{
	const g = table(2, (s) => {
		inPlay(s, ["2s 3s 4s 7h 8h 9d Jc Qc Kc 5d 6c 2h X0", "As Ks Qs 3h 4h 5h 6d 7d 8d 10c 10d 10h 2c"], { pile: ["Jd"] });
		// All but one card of the stock to the pile, the last one kept.
		const last = s.stock.pop();
		s.pile = [...s.stock, ...s.pile];
		s.stock = [last];
	});
	const pileBefore = v(g).pile;
	const top = v(g).top;
	g.apply({ action: { draw: "stock" }, by: "p0" });
	const w = v(g);
	check("the last card drawn: the pile but its top is shuffled into a new stock", w.stock === pileBefore - 1 && w.pile === 1 && w.top === top, JSON.stringify({ stock: w.stock, pile: w.pile }));
	check("every card is still there, once", conserved(g.snapshot().s));
	check("the cut card is no longer under the stock", w.cutInStock === false && w.log.some((e) => e.kind === "reshuffle"));
}

console.log("\npool 101");
{
	const win = "Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks";
	const heavy = "2c 4c 6c 8h 10h Qd Ks' Jd Ac 9c' 3d 5d 7s";
	const end = (totals) =>
		table(3, (s) => {
			inPlay(s, [win, heavy, "Qs Qh' Jh 10d 8d 7h' Kc' Ad 6d 4d 2d 3s 5c"], { pile: ["10s"], wild: "9" });
			s.totals = totals;
		}, { mode: "pool" });
	let g = end([0, 30, 21]);
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10s"), groups: [Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")] }, by: "p0" });
	let w = v(g);
	check("totals add up; 80 for no pure sequence", w.outcome.points.join() === "0,80,80" && w.totals.join() === "0,110,101");
	check("101 or more is out — exactly 101 too", w.out.join() === "false,true,true" && w.outcome.out.join() === "1,2");
	check("one left: the game is over", w.phase === "over");
	let r = g.result();
	check("the last one left wins; the others behind, the lower total first when out together", JSON.stringify(r.ranking) === '[["p0"],["p2"],["p1"]]' && r.scores.p1 === 110, JSON.stringify(r));
	g = end([0, 20, 20]);
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10s"), groups: [Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")] }, by: "p0" });
	w = v(g);
	check("100 stays in: the next deal", w.phase === "deal-over" && w.totals.join() === "0,100,100" && !w.out.some(Boolean));
	// Seat 1 out, three players: the next deal skips them.
	g = table(3, (s) => {
		inPlay(s, [win, heavy, "Qs Qh' Jh 10d 8d 7h' Kc' Ad 6d 4d 2d 3s 5c"], { pile: ["10s"], wild: "9" });
		s.totals = [0, 40, 0];
		s.dealer = 2;
	}, { mode: "pool" });
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10s"), groups: [Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")] }, by: "p0" });
	w = v(g);
	check("(seat 1 is out at 120; two are left)", w.phase === "deal-over" && w.out[1] && !w.out[0] && !w.out[2]);
	check("a stale next is refused", g.apply({ action: { next: w.deal - 1 }, by: "p1" }) === "stale" && g.apply({ action: { draw: "stock" }, by: "p0" }) === "the deal is over");
	g.apply({ action: { next: w.deal }, by: "p1" });
	w = v(g);
	const s = g.snapshot().s;
	check("the next deal: nobody deals to the player who is out", w.phase === "play" && s.hands[1].length === 0 && w.status[1] === "out" && s.hands[0].length === 13 && s.hands[2].length === 13 && conserved(s));
	check("the deal moves on past them: seat 0 deals, seat 2 plays first", w.dealer === 0 && w.turn === 2);
	check("out of the game, they can't move", g.apply({ action: { arrange: [] }, by: "p1" }) === "you are not in this deal" && g.apply({ action: { draw: "stock" }, by: "p1" }) === "you are out of the game");
}

console.log("\npool 201 (a host's option)");
{
	const win = "Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks";
	const heavy = "2c 4c 6c 8h 10h Qd Ks' Jd Ac 9c' 3d 5d 7s";
	const g = table(3, (s) => {
		inPlay(s, [win, heavy, "Qs Qh' Jh 10d 8d 7h' Kc' Ad 6d 4d 2d 3s 5c"], { pile: ["10s"], wild: "9" });
		s.totals = [0, 110, 121];
	}, { mode: "pool", limit: 201 });
	check("the view carries the limit: 201", v(g).pool === 201 && v(g).house.limit === 201);
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10s"), groups: [Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")] }, by: "p0" });
	const w = v(g);
	check("190 stays in at 201; exactly 201 is out", w.outcome.points.join() === "0,80,80" && w.totals.join() === "0,190,201" && w.out.join() === "false,false,true" && w.phase === "deal-over");
	check("a drop is still 20 first, 40 later (the penalties do not change)", w.dropCost === 20 || w.dropCost === 40);
	const d = table(2, (s) => inPlay(s, [win, heavy], { pile: ["10s"] }), { mode: "pool", limit: 201 });
	d.apply({ action: { drop: true }, by: "p0" });
	check("a first drop in Pool 201 costs 20, as in Pool 101", v(d).totals[0] === 20, JSON.stringify(v(d).totals));
	check("the result's name: Pool 201", R.matchName({ mode: "pool", limit: 201 }) === "Pool 201" && R.matchName({ mode: "pool", limit: 101 }) === "Pool 101" && R.matchName({ mode: "points", limit: 201 }) === "One deal");
}

console.log("\nonly the cut joker wild (a host's option)");
{
	let printed = 0;
	let cutPrinted = 0;
	let sizes = true;
	for (let seed = 1; seed <= 60; seed++) {
		const g = game();
		g.init({ seats: seatsOf(6), seed, match: 0, first: "p0" });
		g.apply({ action: { house: { jokers: "cut" }, start: true }, by: "p0" });
		const st = g.snapshot().s;
		const all = [...st.hands.flat(), ...st.stock, ...st.pile];
		if (all.length !== 104 || !conserved(st)) sizes = false;
		printed += all.filter(isPrinted).length;
		if (isPrinted(st.cut)) cutPrinted++;
		if (st.wild !== rankOf(st.cut)) sizes = false;
	}
	check("the deck is the two packs alone: 104 cards, no printed joker anywhere (60 deals)", sizes && printed === 0, `${printed}`);
	check("so the cut card is never a printed joker, and its rank is wild", cutPrinted === 0 && sizes);
	const b = game();
	b.init({ seats: seatsOf(2), seed: 5, match: 0, first: "p0" });
	b.apply({ action: { start: true }, by: "p0" });
	check("the default keeps the printed jokers: 108 cards", [...b.snapshot().s.hands.flat(), ...b.snapshot().s.stock, ...b.snapshot().s.pile].length === 108);
	// A declaration on the cut joker alone still works: 9s wild.
	const g = table(2, (s) => inPlay(s, ["Ah 2h 3h 5s 6s 9c 8s 7d 7c 7h Kd Kc Ks", "2c 3c 4c 5h 6h 7h' Qd Qs Js 10s 4d 6d 8h"], { pile: ["10d"], wild: "9" }), { mode: "points", jokers: "cut" });
	g.apply({ action: { draw: "pile" }, by: "p0" });
	check("a 9 (the wild rank) stands in for the 7♠: a valid show", g.apply({ action: { declare: C("10d"), groups: [Cs("Ah 2h 3h"), Cs("5s 6s 9c 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")] }, by: "p0" }) == null && v(g).outcome.winner === 0);
	check("the result says only the cut joker", g.result()?.details.some((x) => x.label === "Jokers" && x.value === "only the cut joker"));
}

console.log("\none deal (points)");
{
	const g = table(3, (s) => inPlay(s, ["Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks", "2c 3c 4c 5h 6h 7h' Qd Qs Js 10s 4d 6d 8h", "Ac 2s 3s 4s 4h 6c 7s 8c 8d Jd Jc Jh 5c"], { pile: ["10d"] }), { mode: "points" });
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10d"), groups: [Cs("Ah 2h 3h"), Cs("5s 6s X0 8s"), Cs("7d 7c 7h"), Cs("Kd Kc Ks")] }, by: "p0" });
	const w = v(g);
	const r = g.result();
	// p1: 2-3-4♣, 5-6-7-8♥ and 10-J-Q♠ pure: Q♦ 4♦ 6♦ = 20. p2: 2-3-4♠ pure, J J J a set, no second sequence: only the sequence is left out, A 4 6 7 8 8 J J J 5 = 78.
	check("one deal and the game is over", w.phase === "over" && w.history.length === 1);
	check("each counts their own (20 with three pure sequences; 78 with one and a set)", w.outcome.points.join() === "0,20,78", w.outcome.points.join());
	check("the ranking is the count, lowest first", JSON.stringify(r.ranking) === '[["p0"],["p1"],["p2"]]' && r.scores.p2 === 78 && r.details[0].value === "One deal");
}

console.log("\nsecrecy");
{
	const g = table(4, null, {}, false);
	const s = g.snapshot().s;
	const leak = (seat) => {
		const w = v(g, seat);
		const mine = seat == null ? [] : s.hands[s.seats.indexOf(seat)];
		const text = JSON.stringify(w);
		const others = s.hands.flat().filter((c) => !mine.includes(c));
		return { w, text, others, mine };
	};
	let ok = true;
	for (const seat of ["p0", "p1", "p2", "p3"]) {
		const { w, mine } = leak(seat);
		if (!same(w.cards, mine) || !same(w.groups.flat(), mine)) ok = false;
		if ("hands" in w || Array.isArray(w.stock)) ok = false;
	}
	check("each phone sees its own hand and no other; the stock is a count", ok);
	const spec = v(g, null);
	check("a spectator sees no hand", spec.cards.length === 0 && spec.groups.length === 0 && spec.counts.every((n) => n === 13));
	g.apply({ action: { draw: "stock" }, by: "p0" });
	const drawn = g.snapshot().s.hands[0].find((c) => !s.hands[0].includes(c));
	const log = v(g, "p1").log;
	check("a card drawn from the stock is not in anyone else's view, not even the log", !log.some((e) => "card" in e && e.from === "stock") && !v(g, "p1").cards.includes(drawn) && v(g, "p1").took === null);
	check("the shared view: counts, the top, the stock count, the wild joker, totals", ["counts", "top", "pile", "stock", "wild", "cut", "totals", "status"].every((k) => k in v(g, "p1")) && v(g, "p1").counts[0] === 14);
	// Over a whole bot game, no view ever shows another seat's cards during play.
	const b = game();
	b.init({ seats: seatsOf(4, true), seed: 4242, match: 0, first: "p0" });
	b.apply({ action: { start: true, house: { mode: "pool" } }, by: "p0" });
	let clean = true;
	for (let k = 0; k < 3000 && !b.result(); k++) {
		const st = b.snapshot().s;
		if (st.phase === "play") {
			for (let i = 0; i < 4; i++) {
				const w = b.view({ seat: `p${i}` });
				const foreign = st.hands.flatMap((h, j) => (j === i ? [] : h));
				if (w.cards.some((c) => foreign.includes(c)) || w.groups.flat().some((c) => foreign.includes(c)) || w.outcome !== null) clean = false;
				if (w.log.some((e) => e.kind === "draw" && e.from === "stock" && "card" in e)) clean = false;
			}
		}
		const w = b.view({ seat: null });
		if (w.phase === "deal-over") {
			b.apply({ action: { next: w.deal }, by: "p0" });
			continue;
		}
		const [who] = b.turn();
		b.apply({ action: b.bot({ seat: who }), by: who });
	}
	check("over a whole bot game, no view in play holds another's card or a stock card's id", clean && !!b.result());
}

console.log("\narranging your hand");
{
	const g = table(2, (s) => inPlay(s, ["2s 3s 4s 7h 8h 9d Jc Qc Kc 5d 6c 2h X0", "As Ks Qs 3h 4h 5h 6d 7d 8d 10c 10d 10h 2c"], { pile: ["Jd"] }));
	const groups = [Cs("2s 3s 4s"), Cs("Jc Qc Kc"), Cs("7h 8h X0"), Cs("9d 5d 6c 2h")];
	check("an arrangement must hold your cards, each once", g.apply({ action: { arrange: groups.slice(0, 3) }, by: "p0" }) === "the groups must hold your cards, each once" && g.apply({ action: { arrange: [...groups.slice(0, 3), Cs("9d 5d 6c 2h 2h")] }, by: "p0" }) === "the groups must hold your cards, each once" && g.apply({ action: { arrange: [...groups.slice(0, 3), Cs("9d 5d 6c As")] }, by: "p0" }) === "the groups must hold your cards, each once");
	check("…and be groups of cards", g.apply({ action: { arrange: "sorted" }, by: "p0" }) === "arrange your cards in groups" && g.apply({ action: { arrange: [["2s"]] }, by: "p0" }) === "arrange your cards in groups");
	check("an arrangement is taken, even off your turn", g.apply({ action: { arrange: groups }, by: "p0" }) == null && g.apply({ action: { arrange: [Cs("As Ks Qs 3h 4h 5h 6d 7d 8d 10c 10d 10h 2c")] }, by: "p1" }) == null);
	let w = v(g);
	check("your view carries your groups, your cards in their order, and what each group is", JSON.stringify(w.groups) === JSON.stringify(groups) && JSON.stringify(w.cards) === JSON.stringify(groups.flat()) && JSON.stringify(w.groupKinds) === '["pure","pure","impure",null]');
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(g.snapshot())) });
	check("it survives a handover (and so a reload: the host sends the view again)", JSON.stringify(v(heir).groups) === JSON.stringify(groups));
	check("another seat never sees it", JSON.stringify(v(g, "p1").groups) !== JSON.stringify(groups) && v(g, "p1").groups.flat().every((c) => !groups.flat().includes(c)));
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { discard: C("5d") }, by: "p0" });
	w = v(g);
	check("a draw adds a group at the end; a discard leaves the rest as they were", JSON.stringify(w.groups) === JSON.stringify([...groups.slice(0, 3), Cs("9d 6c 2h"), Cs("Jd")]));
}

console.log("\nthe rules: only the first time");
{
	let g = game({ isHost: (id) => id === "p0" });
	g.init({ seats: seatsOf(3), seed: 4, match: 0, first: "p1" });
	check("people at the table, a first game: the setup, Pool 101 and both jokers to begin with", v(g).phase === "setup" && JSON.stringify(v(g).house) === '{"mode":"pool","limit":101,"jokers":"both"}');
	check("the host picks 201 and only the cut joker; every phone's view shows them", g.apply({ action: { house: { limit: 201, jokers: "cut" } }, by: "p0" }) == null && v(g, "p2").house.limit === 201 && v(g, "p2").house.jokers === "cut");
	check("a limit or jokers not offered are refused", g.apply({ action: { house: { limit: 150 } }, by: "p0" }) === "no such rule" && g.apply({ action: { house: { jokers: "none" } }, by: "p0" }) === "no such rule");
	g.apply({ action: { house: { limit: 101, jokers: "both" } }, by: "p0" });
	check("only the host sets the rules", g.apply({ action: { house: { mode: "points" } }, by: "p2" }) === "the host sets the rules");
	check("a mode that is not offered is refused", g.apply({ action: { house: { mode: "201" } }, by: "p0" }) === "no such rule" && g.apply({ action: { house: { pool: 101 } }, by: "p0" }) === "no such rule");
	check("moves wait for the deal", g.apply({ action: { draw: "stock" }, by: "p1" }) === "wait for the deal");
	g.apply({ action: { house: { mode: "points" }, start: true }, by: "p0" });
	check("the host deals with the rules picked", v(g).phase === "play" && v(g).house.mode === "points" && v(g).turn === 1);
	g = game();
	g.init({ seats: seatsOf(5, true), seed: 1, match: 0, first: "p0" });
	check("one person and bots, nothing kept: dealt at once, Pool 101", v(g).phase === "play" && v(g).house.mode === "pool");
	g = game({ last: () => ({ mode: "points" }) });
	g.init({ seats: seatsOf(2, true), seed: 1, match: 0 });
	check("…with the rules last played on this device", v(g).phase === "play" && v(g).house.mode === "points");
	g = game({ last: () => ({ mode: "pool", limit: 201, jokers: "cut" }) });
	g.init({ seats: seatsOf(3, true), seed: 1, match: 0 });
	check("…kept Pool 201 and only the cut joker too", v(g).phase === "play" && v(g).house.limit === 201 && v(g).house.jokers === "cut" && v(g).pool === 201);
	for (const [label, kept] of [["junk", 42], ["a mode not offered", { mode: "deals" }], ["wrong types", { mode: 1 }], ["a limit not offered", { limit: 150, jokers: 1 }]]) {
		const k = game({ last: () => kept });
		k.init({ seats: seatsOf(3, true), seed: 1, match: 0 });
		check(`kept rules that are ${label}: the default`, v(k).phase === "play" && v(k).house.mode === "pool");
	}
	const broken = game({
		last: () => {
			throw new Error("gone");
		},
	});
	broken.init({ seats: seatsOf(3, true), seed: 1, match: 0 });
	check("kept rules that cannot be read: the default", v(broken).phase === "play" && v(broken).house.mode === "pool");
	for (const n of [1, 7]) {
		const k = game();
		k.init({ seats: seatsOf(n, true), seed: 1, match: 0 });
		check(`${n} seat${n > 1 ? "s" : ""}: the setup, and no deal (two to six)`, v(k).phase === "setup" && k.apply({ action: { start: true }, by: "p0" }) === "Rummy needs two to six players");
	}
	// To the end of a one-deal game, then CHANGE and PLAY AGAIN.
	g = table(2, (s) => inPlay(s, ["Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks", "2c 3c 4c 5h 6h 7h' Qd Qs Js 10s 4d 6d 8h"], { pile: ["10d"] }), { mode: "points" });
	check("setNext is refused while playing", g.setNext({ mode: "pool" }) === "only once the game is over");
	g.apply({ action: { draw: "pile" }, by: "p0" });
	g.apply({ action: { declare: C("10d") }, by: "p0" });
	check("(the game is over)", v(g).phase === "over");
	check("at the end, the next game is this one's rules", g.nextGame().house.mode === "points");
	check("setNext refuses a mode not offered and an unknown rule", g.setNext({ mode: "201" }) === "no such rule" && g.setNext({ jokers: 2 }) === "no such rule" && g.setNext({ limit: 301 }) === "no such rule");
	check("setNext (CHANGE at the end) takes the mode", g.setNext({ mode: "pool" }) == null && g.nextGame().house.mode === "pool");
	g.init({ seats: seatsOf(2), seed: 2, match: 1, first: "p1" });
	check("PLAY AGAIN: dealt straight away with the rules picked at the end (people too)", v(g).phase === "play" && v(g).house.mode === "pool" && v(g).turn === 1 && v(g).totals.join() === "0,0");
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(g.snapshot())) });
	heir.init({ seats: seatsOf(2), seed: 3, match: 2, first: "p0" });
	check("an heir's PLAY AGAIN keeps them too", v(heir).phase === "play" && v(heir).house.mode === "pool");
}

console.log("\nwho deals goes round");
{
	const g = game();
	const seats = seatsOf(4);
	const starts = [];
	for (const [k, first] of ["p2", "p3", "p0"].entries()) {
		g.init({ seats, seed: 5, match: k, first });
		if (v(g).phase === "setup") g.apply({ action: { start: true }, by: "p0" });
		starts.push(v(g).turn);
	}
	check("`first` plays first each game, the dealer before them", JSON.stringify(starts) === "[2,3,0]");
	const old = game();
	old.init({ seats, seed: 9, match: 0 });
	const d0 = v(old).dealer;
	old.init({ seats, seed: 9, match: 1 });
	check("without `first` (an older shell): the next seat deals first each PLAY AGAIN", v(old).dealer === (d0 + 1) % 4);
	// In pool, the deal moves on one seat each deal.
	const p = table(3, null, { mode: "pool" });
	const s = p.snapshot();
	s.s.phase = "deal-over";
	p.restore({ snapshot: s });
	const d = v(p).dealer;
	p.apply({ action: { next: v(p).deal }, by: "p2" });
	check("each deal the next seat deals, and the one after plays first", v(p).dealer === (d + 1) % 3 && v(p).turn === (d + 2) % 3 && v(p).deal === 2);
}

console.log("\na person beside the host (a local seat)");
{
	// docs/sdk-v2.md "People on the host's phone": a PERSON at the quick table
	// is a bot id marked local, played on the host's phone. It must not be
	// treated as a bot: a real bot left on turn by its own draw discards at
	// once (carryOn); the person beside you draws, then chooses a discard.
	const g = game();
	g.init({ seats: [{ id: "p0" }, { id: "p1", bot: true, local: true }, { id: "p2", bot: true }], seed: 5, match: 0, first: "p0" });
	if (v(g).phase === "setup") {
		g.apply({ action: { house: {} }, by: "p0" });
		g.apply({ action: { start: true }, by: "p0" });
	}
	const at = (turn) => {
		const snap = g.snapshot();
		snap.s.turn = turn;
		snap.s.drawn = false;
		g.restore({ snapshot: snap });
	};
	at(1);
	check("the local seat is not counted a bot", v(g).bots.join() === "false,false,true", v(g).bots.join());
	check("…its draw is taken", g.apply({ action: { draw: "stock" }, by: "p1" }) === undefined);
	check("…and its turn waits for its own discard (no bot finishes it)", v(g, "p1").turn === 1 && v(g, "p1").drawn === true && v(g, "p1").cards.length === 14);
	at(2);
	g.apply({ action: { draw: "stock" }, by: "p2" });
	check("a real bot's draw is carried on to its discard, as before", v(g).turn !== 2 && v(g).counts[2] === 13, JSON.stringify({ turn: v(g).turn, n: v(g).counts[2] }));
}

console.log("\nthe bots");
{
	// Declares when it can.
	let g = table(2, (s) => inPlay(s, ["Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc 4d", "2c 3c 4c 5h 6h 7h' Qd Qs Js 10s 4s 6d 8h"], { pile: ["Ks"] }), { mode: "pool" }, true);
	let a = g.bot({ seat: "p0" });
	check("a bot takes the card that lets it go out", a?.draw === "pile", JSON.stringify(a));
	g.apply({ action: a, by: "p0" });
	a = g.bot({ seat: "p0" });
	check("…and declares, with a valid arrangement", a?.declare === C("4d") && bruteDeclaration(a.groups, Cs("Ah 2h 3h 5s 6s X0 8s 7d 7c 7h Kd Kc Ks"), "9"), JSON.stringify(a));
	// Takes a card that makes a meld; leaves one that doesn't.
	g = table(2, (s) => inPlay(s, ["Ah 2h 5s 6s Jd 7c 7h Kd Kc 4d 2c 10s Qh", "2d 3c 4c 5h 6h 7h' Qd Qs Js 10h 4s 6d 8h"], { pile: ["3h"] }), {}, true);
	check("a bot takes a card that makes a pure sequence", g.bot({ seat: "p0" })?.draw === "pile");
	g = table(2, (s) => inPlay(s, ["Ah 2h 5s 6s Jd 7c 7h Kd Kc 4d 2c 10s Qh", "2d 3c 4c 5h 6h 7h' Qd Qs Js 10h 4s 6d 8h"], { pile: ["8d"] }), {}, true);
	check("…and draws from the stock when the top is no use", g.bot({ seat: "p0" })?.draw === "stock");
	// Discards high, lonely cards; never a joker.
	g = table(2, (s) => inPlay(s, ["Ah 2h 3h 5s 6s 7s 7d 7c 7h 2c 3c X0 Kd 4c'", "2d 3d 4h 5h 6h 8h Qd Qs Js 10h 4s 6d 8c"], { pile: ["8d"], drawn: true, hasDrawn: [true, true] }), {}, true);
	a = g.bot({ seat: "p0" });
	check("a bot throws its highest lonely card (the K♦), never the joker", a?.discard === C("Kd") || a?.declare !== undefined, JSON.stringify(a));
	// Drops a terrible hand at times, before its first draw.
	let drops = 0;
	let asked = 0;
	for (let seed = 1; seed <= 60; seed++) {
		const t = table(3, (s) => {
			inPlay(s, ["2s 4h 6d 8c 10s Qh Ad 3c 5s 7h 9d Jc Jd", "2d 3d 4h' 5h 6h 8h Qd Qs Js 10h 4s 6d' 8s", "Ac 3h 5c 7c 9c Jh Ks 2h 4d 6c 8d 10d Qc"], { pile: ["8d'"], wild: "K", cut: "Kh'" });
			s.rng = seed * 977;
		}, {}, true);
		asked++;
		if (t.bot({ seat: "p0" })?.drop) drops++;
	}
	check(`a bot drops a hand with no pure sequence in sight and no joker, sometimes (${drops}/${asked})`, drops > 5 && drops < asked - 5);
	// A bot on turn after its own draw discards in the same move (older shells ask once a turn).
	g = table(2, (s) => inPlay(s, ["2s 4h 6d 8c 10s Qh Ad 3c 5s 7h 9d Jc Kd", "2d 3d 4h' 5h 6h 8h Qd Qs Js 10h 4s 6d' 8s"], { pile: ["8d'"], turn: 1 }), {}, true);
	g.apply({ action: g.bot({ seat: "p1" }), by: "p1" });
	check("a bot's draw and discard in one apply: the person's turn next", v(g).turn === 0 && v(g).counts[1] === 13 && !v(g).drawn);
	// A seat that left plays itself; SKIP TURN plays a whole turn.
	g = table(3, null, {}, false);
	g.leave({ seat: "p1" });
	g.apply({ action: { draw: "stock" }, by: "p0" });
	g.apply({ action: { discard: v(g).cards[0] }, by: "p0" });
	let w = v(g);
	check("a seat that left takes its turn by itself", w.turn === 2 && w.counts[1] === 13 && w.log.some((e) => e.seat === 1 && (e.kind === "discard" || e.kind === "drop")) || w.status[1] === "dropped");
	check("SKIP TURN plays the whole turn: a draw and a discard", g.skip({ seat: "p2" }) === true && v(g).turn === 0 && (v(g).counts[2] === 13 || v(g).status[2] === "dropped"));
}

console.log("\nthe bots play whole games, two to six, both modes");
{
	let games = 0;
	let finished = 0;
	let refused = 0;
	let errors = 0;
	let broken = 0;
	let badDecl = 0;
	let wrong = 0;
	let legal = 0;
	let maxMs = 0;
	const seen = { pile: 0, stock: 0, drop: 0, declare: 0, reshuffle: 0 };
	for (const n of [2, 3, 4, 5, 6]) {
		const houses = [{ mode: "pool" }, { mode: "points" }, { mode: "pool", limit: 201, jokers: "cut" }, { mode: "points", jokers: "cut" }];
		for (const house of houses) {
			const { mode } = house;
			const seeds = house.limit === 201 ? 3 : house.jokers === "cut" ? 5 : mode === "pool" ? 6 : 10;
			for (let seed = 1; seed <= seeds; seed++) {
				games++;
				const g = game();
				try {
					g.init({ seats: seatsOf(n, true), seed: seed * 7919 + n, match: 0, first: `p${seed % n}` });
					if (v(g).phase === "setup") g.apply({ action: { house, start: true }, by: "p0" });
					else if (JSON.stringify(v(g).house) !== JSON.stringify({ ...v(g).house, ...house })) {
						// One person and bots deals at once with the default: set the rules from the setup instead.
						g.init({ seats: seatsOf(n), seed: seed * 7919 + n, match: 0, first: `p${seed % n}` });
						g.apply({ action: { house, start: true }, by: "p0" });
					}
					if (house.jokers === "cut" && g.snapshot().s.hands.flat().some((c) => c >= PRINTED)) broken++;
					let lastDeal = 0;
					for (let k = 0; k < 20000 && !g.result(); k++) {
						const st = g.snapshot().s;
						if (st.phase === "play" && !conserved(st)) broken++;
						const w = g.view({ seat: null });
						if (w.phase === "deal-over") {
							const o = w.outcome;
							if (o.winner >= 0 && st.declared && !bruteDeclaration(st.declared.groups, st.hands[o.winner], st.wild)) badDecl++;
							g.apply({ action: { next: w.deal }, by: "p0" });
							continue;
						}
						if (st.deal !== lastDeal) lastDeal = st.deal;
						const [who] = g.turn();
						const t0 = performance.now();
						const a = g.bot({ seat: who });
						maxMs = Math.max(maxMs, performance.now() - t0);
						if (a?.draw) seen[a.draw]++;
						if (a?.drop) seen.drop++;
						if (a?.declare !== undefined) seen.declare++;
						const before = g.snapshot().s.n;
						if (g.apply({ action: a, by: who }) != null) refused++;
						const after = g.snapshot().s;
						for (const e of after.log.filter((x) => x.n > before)) {
							if (e.kind === "declare" && !e.ok) wrong++;
							if (e.kind === "reshuffle") seen.reshuffle++;
						}
					}
					const r = g.result();
					if (r) {
						finished++;
						const flat = r.ranking.flat();
						if (r.kind === "ffa" && flat.length === n && new Set(flat).size === n && flat.every((id) => id in r.scores)) legal++;
						const st = g.snapshot().s;
						if (mode === "pool" && st.totals.some((t, i) => st.out[i] !== t >= (house.limit ?? 101))) legal--;
						if (mode === "pool" && !(st.out.filter((x) => !x).length === 1 && r.ranking[0].length === 1 && !st.out[st.seats.indexOf(r.ranking[0][0])])) legal--;
						if (mode === "points" && st.history.length !== 1) legal--;
					}
				} catch (e) {
					errors++;
					console.log("    error:", n, JSON.stringify(house), seed, e.stack);
				}
			}
		}
	}
	check(`${finished} of ${games} bot games finished (Pool 101, one deal, Pool 201 and only the cut joker wild)`, finished === games);
	check("no exceptions", errors === 0, `${errors}`);
	check("no bot move was refused", refused === 0, `${refused}`);
	check("no bot declared wrongly", wrong === 0, `${wrong}`);
	check("every winning declaration passes the test's own checker", badDecl === 0, `${badDecl}`);
	check("every card accounted for after every move", broken === 0, `${broken}`);
	check(`every result is legal: everyone ranked once; pool, one left; one deal, one deal (${legal}/${finished})`, legal === finished);
	check(`the bots draw from the pile and the stock, drop and declare (${JSON.stringify(seen)})`, seen.pile > 0 && seen.stock > 0 && seen.drop > 0 && seen.declare > 0);
	check(`a bot answers in well under 50 ms (slowest ${maxMs.toFixed(1)} ms)`, maxMs < 50);
}

console.log("\nthe stock runs out in a long deal");
{
	// Two people who only draw from the stock and never go out run it dry: the deal goes on.
	const g = table(2, null, { mode: "pool" });
	let resh = 0;
	for (let k = 0; k < 400; k++) {
		const st = g.snapshot().s;
		if (st.phase !== "play") break;
		const [who] = g.turn();
		const i = st.seats.indexOf(who);
		const a = st.drawn ? { discard: st.hands[i].find((c) => c !== st.took) ?? st.hands[i][0] } : { draw: "stock" };
		if (g.apply({ action: a, by: who }) != null) break;
		resh = g.snapshot().s.reshuffles;
		if (!conserved(g.snapshot().s)) break;
	}
	check(`the stock is rebuilt from the pile as often as it runs out (${resh} times), every card kept`, resh >= 2 && conserved(g.snapshot().s));
}

console.log("\nhandover mid-deal");
{
	const g = game();
	g.init({ seats: seatsOf(4, true), seed: 77, match: 0, first: "p2" });
	for (let k = 0; k < 9; k++) {
		const [who] = g.turn();
		g.apply({ action: g.bot({ seat: who }), by: who });
	}
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(g.snapshot())) });
	check("the heir's views equal the host's, every hand included", ["p0", "p1", "p2", "p3", null].every((seat) => JSON.stringify(heir.view({ seat })) === JSON.stringify(g.view({ seat }))) && heir.view({ seat: "p1" }).phase === "play");
	check("…and its bots make the same moves", ["p0", "p1", "p2", "p3"].every((seat) => JSON.stringify(heir.bot({ seat })) === JSON.stringify(g.bot({ seat }))));
	for (let k = 0; k < 20000 && !heir.result(); k++) {
		const w = heir.view({ seat: null });
		if (w.phase === "deal-over") {
			heir.apply({ action: { next: w.deal }, by: "p0" });
			continue;
		}
		const [who] = heir.turn();
		heir.apply({ action: heir.bot({ seat: who }), by: who });
	}
	check("…and plays the game on to its end", !!heir.result());
}

console.log("\nthe page: cards are opaque at rest");
{
	// Lokesh, 2026-12-08: "cards are transparent in bridge, cards should be
	// opaque". No rule in the page's style dims a card, a face, a trick's slot
	// or a picture tile with opacity (one that fades in a motion's keyframes may).
	const src = readFileSync(new URL("./rummy.js", import.meta.url), "utf8");
	const at = src.indexOf("style.textContent = `");
	const css = src.slice(at, src.indexOf("`;", at)).replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "");
	const see = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel, body]) => /face|card|slot|tile/.test(sel) && /(^|[;\s{])opacity\s*:\s*(?!1\b)/.test(body)).map(([, sel]) => sel.trim());
	check("no card is see-through at rest (dimmed by a filter or a tint instead)", css.length > 1000 && !see.length, see.join(" | "));
}

console.log("\nthe bot levels");
{
	const mk = (opts, level) => {
		const g = game({ level });
		g.init({ seats: seatsOf(4, true), seed: 9, match: 0, first: "p0", opts });
		return g;
	};
	check("no level is medium; opts.botLevel picks it for the match; an unknown one changes nothing", mk(undefined).snapshot().s.level === "medium" && mk({ botLevel: "hard" }).snapshot().s.level === "hard" && mk({ botLevel: "easy" }, "hard").snapshot().s.level === "easy" && mk({ botLevel: "nonsense" }, "hard").snapshot().s.level === "hard");
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(mk(undefined, "hard").snapshot())) });
	check("a restored snapshot keeps the level", heir.snapshot().s.level === "hard");

	// A rematch after a handover: the heir (restored, level hard) inits the next match with no opts.
	{
		const rematch = (opts) => {
			const h = game();
			h.restore({ snapshot: JSON.parse(JSON.stringify(mk(undefined, "hard").snapshot())) });
			h.init({ seats: seatsOf(4, true), seed: 10, match: 1, first: "p1", opts });
			return h.snapshot().s.level;
		};
		check("a rematch init after restore keeps the level (hard stays hard)", rematch(undefined) === "hard" && rematch({}) === "hard" && rematch({ botLevel: "nonsense" }) === "hard");
		check("a valid opts.botLevel still overrides the restored level on a rematch", rematch({ botLevel: "easy" }) === "easy");
	}
	// A level against a level over seeded one-deal games (bench-rummy.mjs): the stronger's count is lower.
	const he = bench(200, "hard", "easy");
	check(`hard beats easy over 200 deals (count ${he.ours.toFixed(1)} against ${he.theirs.toFixed(1)}, out first ${he.wins}/${he.played})`, he.ours < he.theirs - 3 && he.wins > 0.5 * he.played && he.refused === 0 && he.stuck === 0, JSON.stringify(he));
	check(`a bot's move takes under 30 ms (max ${he.max.toFixed(1)}, p95 ${he.p95.toFixed(1)})`, he.max < 30);
	const me = bench(200, "medium", "easy");
	check(`medium beats easy over 200 deals (count ${me.ours.toFixed(1)} against ${me.theirs.toFixed(1)}, out first ${me.wins}/${me.played})`, me.ours < me.theirs - 3 && me.refused === 0 && me.stuck === 0, JSON.stringify(me));
	const hm = bench(300, "hard", "medium");
	check(`hard has the lower count than medium over 300 deals (${hm.ours.toFixed(1)} against ${hm.theirs.toFixed(1)})`, hm.ours < hm.theirs - 1 && hm.refused === 0 && hm.stuck === 0, JSON.stringify(hm));
}

console.log(failures ? `\n${failures} failing` : "\nall passing");
process.exit(failures ? 1 : 0);
