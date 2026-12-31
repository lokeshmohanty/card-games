#!/usr/bin/env node
/**
 * test-bridge.mjs — Bridge (Chicago): the deal, the auction, the declarer,
 * the dummy, the tricks, the score, Chicago's vulnerability and part-scores,
 * secrecy, the bots, the deal going round and a handover mid-deal.
 *
 *   node bridge/test-bridge.mjs
 *
 * Plays the managed rules the platform runs on the host (SDK v2). A position
 * is set up by editing a snapshot and restoring it, as an heir would.
 */
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("./bridge-rules.js", import.meta.url), "utf8"))();
const { bench } = await import("./bench-bridge.mjs");
const { SUITS, RANKS, cardOf, suitOf, nameOf, trickWinner, contractPoints, penalty, scoreContract, dealPoints, vulnerable, hcp, balanced, game } = globalThis.bridgeRules;

let failures = 0;
const check = (label, ok, detail = "") => {
	console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${ok || !detail ? "" : ` — ${detail}`}`);
	if (!ok) failures++;
};
const seatsOf = (bots = false) => [0, 1, 2, 3].map((i) => ({ id: `p${i}`, bot: bots && i > 0 }));
const C = (txt) => {
	const m = /^(10|[2-9JQKA])([shdc])$/.exec(txt);
	return cardOf({ s: "spades", h: "hearts", d: "diamonds", c: "clubs" }[m[2]], m[1]);
};
const H = (txt) => txt.split(" ").filter(Boolean).map(C);
const v = (g, seat = "p0") => g.view({ seat });
const BID = (txt) => {
	const m = /^([1-7])(c|d|h|s|nt)$/.exec(txt);
	return { bid: { level: +m[1], strain: { c: "clubs", d: "diamonds", h: "hearts", s: "spades", nt: "nt" }[m[2]] } };
};
const P = { pass: true };
const X = { double: true };
const XX = { redouble: true };
/** Calls in turn from seat `from`: "1h", "p", "x", "xx". */
function calls(g, list, from = 0) {
	let seat = from;
	const out = [];
	for (const c of list) {
		const a = c === "p" ? P : c === "x" ? X : c === "xx" ? XX : BID(c);
		out.push(g.apply({ action: a, by: `p${seat}` }));
		seat = (seat + 1) % 4;
	}
	return out;
}

/** A game dealt and edited by `edit(s)` (`first` p0: North deals and calls first). */
function table(edit, house = {}, bots = false) {
	const g = game();
	g.init({ seats: seatsOf(bots), seed: 11, match: 0, first: "p0" });
	g.apply({ action: { house }, by: "p0" });
	g.apply({ action: { start: true }, by: "p0" });
	if (edit) {
		const snap = g.snapshot();
		edit(snap.s);
		g.restore({ snapshot: snap });
	}
	return g;
}
/** Straight to the play: hands (text), the contract, whose turn, the dummy down or not. */
function inPlay(s, hands, { level = 1, strain = "nt", doubled = 0, declarer = 0, turn = null, exposed = false, trickNo = 0, tricks = [0, 0] } = {}) {
	s.hands = hands.map(H);
	s.phase = "play";
	s.contract = { level, strain, doubled, declarer };
	s.declarer = declarer;
	s.dummy = (declarer + 2) % 4;
	s.turn = turn ?? (declarer + 1) % 4;
	s.exposed = exposed;
	s.trick = [];
	s.trickNo = trickNo;
	s.tricks = [...tricks];
	s.played = [];
	s.ledBy = [[], [], [], []];
	s.auction = [{ seat: declarer, call: "bid", level, strain }];
}
/**
 * The last trick of a deal: the contract, `won` tricks to the declarer's
 * side in the first twelve, and the thirteenth to `winner` (who leads the
 * ace of spades to it).
 */
function lastTrick(s, { level, strain, doubled = 0, declarer = 0, won, winner, deal = null, dealer = null, partials = null, score = null }) {
	const hands = [0, 1, 2, 3].map((i) => (i === winner ? "As" : ["2s", "3s", "4s"][(i - winner + 3) % 4]));
	const side = declarer % 2;
	const tricks = [0, 0];
	tricks[side] = won;
	tricks[1 - side] = 12 - won;
	inPlay(s, hands, { level, strain, doubled, declarer, turn: winner, exposed: true, trickNo: 12, tricks });
	if (deal != null) s.deal = deal;
	if (dealer != null) s.dealer = dealer;
	if (partials) s.partials = [...partials];
	if (score) s.score = [...score];
}
/** Play the thirteenth trick set up by lastTrick. */
function playLast(g) {
	for (let k = 0; k < 4; k++) {
		const w = g.view({ seat: null });
		const t = w.turn;
		const actor = w.actor;
		const card = g.snapshot().s.hands[t][0];
		const why = g.apply({ action: { play: card }, by: `p${actor}` });
		if (why) throw new Error(`playLast: ${why}`);
	}
}
/** Finish deal after deal with the given results, NEXT between them. */
function scoreDeal(g, opts) {
	const snap = g.snapshot();
	lastTrick(snap.s, opts);
	g.restore({ snapshot: snap });
	playLast(g);
}

console.log("\nthe pack");
{
	const ids = Array.from({ length: 52 }, (_, i) => i);
	check("52 cards: four suits of 13, A K Q J 10 … 2", SUITS.join(" ") === "clubs diamonds hearts spades" && RANKS.join(" ") === "2 3 4 5 6 7 8 9 10 J Q K A" && new Set(ids.map(nameOf)).size === 52);
	check("a card's id is stable: suit × 13 + rank", C("2c") === 0 && C("Ac") === 12 && C("2d") === 13 && C("As") === 51 && suitOf(C("10h")) === "hearts" && nameOf(C("10h")) === "10♥");
	check("high-card points: A 4 K 3 Q 2 J 1, 40 in the pack", hcp(H("As Ks Qs Js 10s")) === 10 && hcp(ids) === 40);
	check("balanced: 4-3-3-3, 4-4-3-2, 5-3-3-2; not 5-4-2-2 or a singleton", balanced(H("As Ks Qs Js Ah Kh Qh Ad Kd Qd Ac Kc Qc")) && balanced(H("As Ks Qs Js 10s Ah Kh Qh Ad Kd Qd Ac Kc")) && !balanced(H("As Ks Qs Js 10s Ah Kh Qh Jh Ad Kd Ac Kc")) && !balanced(H("As Ks Qs Js 10s Ah Kh Qh Ad Kd Qd Jd Ac")));
}

console.log("\nwho wins a trick");
{
	const t = (cards) => cards.map((c, i) => ({ seat: i, card: C(c) }));
	check("no trump: the highest of the suit led", trickWinner(t(["10s", "Ks", "Ah", "2s"]), null) === 1);
	check("a higher card of another suit does not win", trickWinner(t(["3d", "Ac", "2d", "Kh"]), null) === 0);
	check("a trump beats the suit led", trickWinner(t(["As", "2h", "Ks", "Qs"]), "hearts") === 1);
	check("the highest trump of several", trickWinner(t(["As", "2h", "5h", "Qs"]), "hearts") === 2);
	check("trumps led: the highest trump", trickWinner(t(["9h", "Jh", "Ah", "2s"]), "hearts") === 2);
	check("in NT the suit led only", trickWinner(t(["4c", "Ah", "As", "5c"]), null) === 3);
}

console.log("\nsetup and the deal");
{
	const g = game({ isHost: (id) => id === "p0" });
	g.init({ seats: seatsOf(), seed: 4, match: 0, first: "p1" });
	check("it opens on setup: one Chicago, Chicago's vulnerability", v(g).phase === "setup" && JSON.stringify(v(g).house) === '{"rounds":1,"vul":"chicago"}');
	check("the host may pick never vulnerable, and back; nothing else", g.apply({ action: { house: { vul: "never" } }, by: "p0" }) == null && v(g, "p3").house.vul === "never" && g.apply({ action: { house: { vul: "always" } }, by: "p0" }) === "no such rule" && g.apply({ action: { house: { vul: "chicago" } }, by: "p0" }) == null);
	check("only the host sets the rules", g.apply({ action: { house: { rounds: 2 } }, by: "p2" }) === "the host sets the rules");
	check("a number of Chicagos not offered is refused; so is an unknown rule", g.apply({ action: { house: { rounds: 4 } }, by: "p0" }) === "no such rule" && g.apply({ action: { house: { honours: true } }, by: "p0" }) === "no such rule" && g.apply({ action: { house: { scoring: "duplicate" } }, by: "p0" }) === "no such rule");
	check("moves wait for the deal", g.apply({ action: P, by: "p1" }) === "wait for the deal");
	g.apply({ action: { house: { rounds: 2 } }, by: "p0" });
	g.apply({ action: { start: true }, by: "p0" });
	const w = v(g, "p1");
	const all = [0, 1, 2, 3].flatMap((i) => g.snapshot().s.hands[i]);
	check("thirteen cards each, the whole pack, none twice", w.counts.every((n) => n === 13) && new Set(all).size === 52 && all.every((c) => c >= 0 && c < 52));
	check("`first` deals and calls first", w.phase === "auction" && w.dealer === 1 && w.turn === 1 && w.actor === 1);
	check("deal 1 of 8 (two Chicagos), the first of its Chicago, nobody vulnerable", w.deal === 1 && w.deals === 8 && w.round === 1 && w.inRound === 1 && JSON.stringify(w.vul) === "[false,false]");
	check("each phone gets its own hand, sorted", JSON.stringify(w.cards) === JSON.stringify([...g.snapshot().s.hands[1]]) && w.cards.every((c, k) => k === 0 || c > w.cards[k - 1]));
	check("rules are fixed once dealt", g.apply({ action: { house: { rounds: 1 } }, by: "p1" }) != null && v(g).house.rounds === 2);
}

console.log("\nthe auction: what may be called");
{
	const g = table();
	check("the dealer calls first; out of turn is refused", g.apply({ action: P, by: "p1" }) === "not your turn");
	check("a bad bid is refused", g.apply({ action: { bid: { level: 8, strain: "clubs" } }, by: "p0" }) === "bid a level 1 to 7 and a strain" && g.apply({ action: { bid: { level: 1, strain: "trumps" } }, by: "p0" }) === "bid a level 1 to 7 and a strain" && g.apply({ action: { bid: 3 }, by: "p0" }) === "bid a level 1 to 7 and a strain");
	check("nothing to double or redouble at the start", g.apply({ action: X, by: "p0" }) === "you may double only an opponent's bid" && g.apply({ action: XX, by: "p0" }) === "you may redouble only an opponent's double");
	check("anything else is not a call", g.apply({ action: { play: 3 }, by: "p0" }) === "bid, pass, double or redouble");
	calls(g, ["1h"]);
	let w = v(g, "p1");
	check("after 1♥ the lowest bid is 1♠, and East may double", w.minBid.level === 1 && w.minBid.strain === "spades" && w.canDouble && !w.canRedouble && w.canCall);
	check("an insufficient bid is refused: 1♦, 1♥", g.apply({ action: BID("1d"), by: "p1" }) === "bid at least 1♠" && g.apply({ action: BID("1h"), by: "p1" }) === "bid at least 1♠");
	check("a bid of the same strain one level up is enough", g.apply({ action: BID("2h"), by: "p1" }) == null);
	calls(g, ["2s", "p"], 2);
	check("partner may not double partner's bid", v(g, "p0").canDouble === false && g.apply({ action: X, by: "p0" }) === "you may double only an opponent's bid");
	calls(g, ["p", "x"], 0);
	w = v(g, "p2");
	check("East doubles 2♠: South may redouble (not double)", w.canRedouble && !w.canDouble);
	check("the redouble is taken", g.apply({ action: XX, by: "p2" }) == null && v(g).auction.at(-1).call === "redouble");
	check("no double after a redouble; no second redouble", g.apply({ action: X, by: "p3" }) === "you may double only an opponent's bid" && g.apply({ action: XX, by: "p3" }) === "you may redouble only an opponent's double");
	const h = table();
	calls(h, ["1c", "x", "p"]);
	check("the doubler's partner may not redouble their side's double", h.apply({ action: XX, by: "p3" }) === "you may redouble only an opponent's double");
	check("the doubled side may redouble after a pass", calls(h, ["p", "xx"], 3).every((r) => r == null));
	const b = table();
	calls(b, ["1h", "p", "p"]);
	check("a double in the pass-out seat (after two passes) is allowed", b.apply({ action: X, by: "p3" }) == null);
	const top = table();
	calls(top, ["7nt"]);
	check("over 7NT no bid is possible; double still is", v(top, "p1").minBid === null && top.apply({ action: BID("7nt"), by: "p1" }) === "nothing is higher than 7NT" && top.apply({ action: X, by: "p1" }) == null);
	check("pass is always allowed on your turn", top.apply({ action: P, by: "p2" }) == null);
}

console.log("\nthe auction: how it ends, and the declarer");
{
	let g = table();
	calls(g, ["1h", "p", "p"]);
	check("two passes after a bid: not over yet", v(g).phase === "auction" && v(g).turn === 3);
	calls(g, ["p"], 3);
	let w = v(g);
	check("three passes after a bid end it: 1♥ by North", w.phase === "play" && w.contract.level === 1 && w.contract.strain === "hearts" && w.contract.doubled === 0 && w.declarer === 0 && w.dummy === 2);
	g = table();
	calls(g, ["p", "p", "p", "1c", "p", "p", "p"]);
	check("three passes then a bid: the auction goes on, and ends three passes later", v(g).phase === "play" && v(g).declarer === 3);
	g = table();
	calls(g, ["1s", "x", "p", "p", "p"]);
	w = v(g);
	check("a double then three passes: 1♠ doubled", w.contract.doubled === 1 && w.declarer === 0);
	g = table();
	calls(g, ["1s", "x", "xx", "p", "p", "p"]);
	check("redoubled", v(g).contract.doubled === 2);
	g = table();
	calls(g, ["1s", "x", "p", "p", "2c", "p", "p", "p"]);
	check("a double is wiped out by a later bid", v(g).contract.doubled === 0 && v(g).contract.strain === "clubs" && v(g).declarer === 0);
	g = table();
	calls(g, ["1s", "p", "2h", "p", "3h", "p", "4h", "p", "p", "p"]);
	check("the declarer is the first of the side to name the strain: South bid hearts first", v(g).declarer === 2 && v(g).dummy === 0);
	g = table();
	calls(g, ["1h", "p", "4h", "p", "p", "p"]);
	check("…the opener, when the opener named it first", v(g).declarer === 0);
	g = table();
	calls(g, ["p", "1h", "2h", "p", "4h", "p", "p", "p"]);
	check("…naming by the other side does not count (East bid hearts before North–South)", v(g).declarer === 2);
	g = table();
	calls(g, ["1nt", "p", "3nt", "p", "p", "p"]);
	check("NT is a strain like the others", v(g).declarer === 0 && v(g).contract.strain === "nt");
	g = table();
	calls(g, ["p", "p", "p"]);
	check("three passes at the start: the fourth may still open", v(g).phase === "auction" && v(g).turn === 3);
	const dealer = v(g).dealer;
	const before = v(g).hand;
	calls(g, ["p"], 3);
	w = v(g);
	check("four passes: passed out, no score, the deal number stays", w.phase === "deal-over" && w.outcome.passedOut === true && JSON.stringify(w.score) === "[0,0]" && w.deal === 1 && w.history.length === 0 && g.turn().length === 0);
	check("no moves but NEXT; a stale NEXT is refused", g.apply({ action: P, by: "p0" }) === "the deal is over" && g.apply({ action: { next: before - 1 }, by: "p0" }) === "stale");
	g.apply({ action: { next: w.hand }, by: "p2" });
	w = v(g);
	check("a passed-out deal is dealt again by the same dealer, as the same deal", w.phase === "auction" && w.dealer === dealer && w.turn === dealer && w.deal === 1 && w.inRound === 1 && w.hand === before + 1 && w.counts.every((n) => n === 13));
}

console.log("\nthe play: the opening lead, the dummy, the declarer's two hands");
{
	const g = table();
	calls(g, ["1nt", "p", "p", "p"]);
	// North declares 1NT; South is the dummy; East leads.
	const snap = g.snapshot();
	snap.s.hands = ["As Ks 2h 3h 4h 5h 6h 7h 8h 9h 10h Jh Qh", "Qs Js 2c 3c 4c 5c 6c 7c 8c 9c 10c Jc Qc", "10s 9s 2d 3d 4d 5d 6d 7d 8d 9d 10d Jd Qd", "8s 7s 6s 5s 4s 3s 2s Ac Kc Ad Kd Ah Kh"].map(H);
	g.restore({ snapshot: snap });
	let w = v(g, "p0");
	check("the player on the declarer's left leads", w.turn === 1 && w.actor === 1 && JSON.stringify(g.turn()) === '["p1"]');
	check("before the opening lead nobody sees the dummy, the declarer neither", ["p0", "p1", "p2", "p3", null].every((seat) => g.view({ seat }).dummyCards === null));
	check("the dummy's own phone still has its own hand", JSON.stringify(v(g, "p2").cards) === JSON.stringify(H("10s 9s 2d 3d 4d 5d 6d 7d 8d 9d 10d Jd Qd")));
	check("the declarer may not lead for East", g.apply({ action: { play: C("As") }, by: "p0" }) === "not your turn");
	g.apply({ action: { play: C("Qs") }, by: "p1" });
	w = v(g, "p3");
	check("once the lead is down the dummy is face up for everyone", ["p0", "p1", "p2", "p3", null].every((seat) => JSON.stringify(g.view({ seat }).dummyCards) === JSON.stringify(H("10s 9s 2d 3d 4d 5d 6d 7d 8d 9d 10d Jd Qd"))));
	check("the dummy's turn: the declarer acts for it", w.turn === 2 && w.actor === 0 && JSON.stringify(g.turn()) === '["p0"]');
	check("the dummy's own player may not play it", g.apply({ action: { play: C("10s") }, by: "p2" }) === "the declarer plays the dummy");
	check("on the dummy's turn a card from the declarer's own hand is refused", g.apply({ action: { play: C("As") }, by: "p0" }) === "play from the dummy");
	check("the dummy follows suit too", g.apply({ action: { play: C("2d") }, by: "p0" }) === "follow suit");
	const dw = v(g, "p0");
	const sorted = (a) => JSON.stringify([...a].sort((x, y) => x - y));
	check("the declarer's view: legal cards from the dummy, and from whose hand", sorted(dw.legal) === sorted(H("9s 10s")) && dw.playFrom === 2 && v(g, "p2").legal.length === 0 && v(g, "p2").playFrom === -1);
	g.apply({ action: { play: C("9s") }, by: "p0" });
	w = v(g, "p0");
	check("West follows; the defenders' views show nothing to play", w.turn === 3 && v(g, "p1").legal.length === 0 && v(g, "p3").legal.length === 7);
	check("must follow suit when able", g.apply({ action: { play: C("Ac") }, by: "p3" }) === "follow suit");
	check("a card not in the hand is refused", g.apply({ action: { play: C("2d") }, by: "p3" }) === "that card is not in the hand");
	g.apply({ action: { play: C("8s") }, by: "p3" });
	w = v(g, "p0");
	check("the declarer's own turn: from the own hand, and a dummy card is refused", w.turn === 0 && w.actor === 0 && w.playFrom === 0 && g.apply({ action: { play: C("10s") }, by: "p0" }) === "play from your own hand");
	g.apply({ action: { play: C("Ks") }, by: "p0" });
	w = v(g);
	check("the King wins; one trick to North–South; North leads", w.lastTrick.winner === 0 && JSON.stringify(w.tricks) === "[1,0]" && w.turn === 0 && w.trickNo === 1);
	g.apply({ action: { play: C("2h") }, by: "p0" });
	check("unable to follow, anything goes (East's whole hand)", sorted(v(g, "p1").legal) === sorted(H("2c 3c 4c 5c 6c 7c 8c 9c 10c Jc Qc Js")));
	// A bot declarer plays the dummy of a person.
	const b = game();
	b.init({ seats: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, bot: i !== 2 })), seed: 2, match: 0, first: "p1" });
	b.apply({ action: { start: true }, by: "p1" });
	const s2 = b.snapshot();
	inPlay(s2.s, ["As 2h", "Ks 3h", "Qs 4h", "Js 5h"], { declarer: 0, turn: 2, exposed: true, strain: "hearts" });
	b.restore({ snapshot: s2 });
	check("a person's seat as dummy: turn() names the bot declarer, and the bot plays the dummy", JSON.stringify(b.turn()) === '["p0"]' && b.bot({ seat: "p0" })?.play !== undefined && b.bot({ seat: "p2" }) === null && b.apply({ action: b.bot({ seat: "p0" }), by: "p0" }) == null);
}

console.log("\ntricks with and without trumps, in the play");
{
	let g = table((s) => inPlay(s, ["As 2c", "2h 3c", "Ks 4c", "Qs 5c"], { strain: "hearts", declarer: 0, turn: 0, exposed: true }));
	for (const [p, c] of [["p0", "As"], ["p1", "2h"], ["p0", "Ks"], ["p3", "Qs"]]) g.apply({ action: { play: C(c) }, by: p });
	check("East, void in spades, ruffs North's ace with the 2♥", v(g).lastTrick.winner === 1 && v(g).turn === 1 && JSON.stringify(v(g).tricks) === "[0,1]");
	g = table((s) => inPlay(s, ["As 2c", "2h 3c", "Ks 4c", "Qs 5c"], { strain: "nt", declarer: 0, turn: 0, exposed: true }));
	for (const [p, c] of [["p0", "As"], ["p1", "2h"], ["p0", "Ks"], ["p3", "Qs"]]) g.apply({ action: { play: C(c) }, by: p });
	check("in NT the same cards: North's ace wins", v(g).lastTrick.winner === 0);
	g = table((s) => inPlay(s, ["2s 2c", "3h 3c", "Ks 4c", "4h 5c"], { strain: "hearts", declarer: 0, turn: 0, exposed: true }));
	for (const [p, c] of [["p0", "2s"], ["p1", "3h"], ["p0", "Ks"], ["p3", "4h"]]) g.apply({ action: { play: C(c) }, by: p });
	check("an overruff: West's 4♥ beats East's 3♥", v(g).lastTrick.winner === 3);
}

console.log("\nthe score of a contract (the published duplicate totals, Wikipedia \"Bridge scoring\")");
{
	// The contract's items are checked against the well-known duplicate totals: those add a
	// game bonus (300 or 500) to a contract worth 100 by itself, and 50 to any other made.
	// Chicago gives the same deal, alone and before deal 4, that total less the 50.
	const D = (txt, vul, tricks) => {
		const m = /^([1-7])(c|d|h|s|nt)(x{0,2})$/.exec(txt);
		const o = { level: +m[1], strain: { c: "clubs", d: "diamonds", h: "hearts", s: "spades", nt: "nt" }[m[2]], doubled: m[3].length, vul, tricks };
		const c = scoreContract(o);
		const r = dealPoints(o);
		const dup = c.made ? c.below + c.overtricks + c.slam + c.insult + (c.below >= 100 ? (vul ? 500 : 300) : 50) : c.penalty;
		const chicagoOk = r.points === (c.made && c.below < 100 ? dup - 50 : dup);
		return { made: c.made, points: chicagoOk ? dup : NaN };
	};
	const made = [
		["1nt", false, 7, 90],
		["1nt", false, 9, 150],
		["2s", false, 9, 140],
		["3d", false, 9, 110],
		["3nt", false, 9, 400],
		["3nt", true, 9, 600],
		["3nt", false, 10, 430],
		["4h", false, 10, 420],
		["4h", true, 10, 620],
		["4h", true, 12, 680],
		["5c", false, 11, 400],
		["5d", true, 11, 600],
		["6s", false, 12, 980],
		["6s", true, 12, 1430],
		["6nt", false, 12, 990],
		["7c", false, 13, 1440],
		["7nt", true, 13, 2220],
		["1cx", false, 7, 140],
		["1cxx", false, 7, 230],
		["2hx", false, 8, 470],
		["2hx", true, 9, 870],
		["1ntxx", false, 7, 560],
		["3ntx", false, 10, 650],
		["4sx", true, 10, 790],
		["4sx", true, 11, 990],
		["4sxx", false, 10, 880],
		["4sxx", true, 10, 1080],
		["5cx", false, 11, 550],
		["6ntx", true, 12, 1680],
		["1sxx", true, 9, 1520],
	];
	for (const [c, vul, tricks, want] of made) {
		const r = D(c, vul, tricks);
		check(`${c.toUpperCase()}${vul ? " vulnerable" : ""} taking ${tricks}: +${want}`, r.made && r.points === want, `${r.points}`);
	}
	const down = [
		["4s", false, 9, 50],
		["4s", false, 7, 150],
		["4s", true, 8, 200],
		["4sx", false, 9, 100],
		["4sx", false, 8, 300],
		["4sx", false, 7, 500],
		["4sx", false, 6, 800],
		["4sx", false, 5, 1100],
		["4sx", false, 4, 1400],
		["4sx", true, 9, 200],
		["4sx", true, 8, 500],
		["4sx", true, 7, 800],
		["4sx", true, 6, 1100],
		["4sx", true, 5, 1400],
		["4sxx", false, 9, 200],
		["4sxx", false, 8, 600],
		["4sxx", false, 7, 1000],
		["4sxx", false, 6, 1600],
		["4sxx", true, 9, 400],
		["4sxx", true, 8, 1000],
		["4sxx", true, 7, 1600],
		["4sxx", true, 6, 2200],
		["7ntx", false, 0, 3500],
		["7ntx", true, 0, 3800],
		["7ntxx", true, 0, 7600],
	];
	for (const [c, vul, tricks, want] of down) {
		const r = D(c, vul, tricks);
		check(`${c.toUpperCase()}${vul ? " vulnerable" : ""} down ${c.startsWith("7") ? 13 - tricks : +c[0] + 6 - tricks}: ${want} to the defenders`, !r.made && r.points === want, `${r.points}`);
	}
	check("trick points: ♣♦ 20, ♥♠ 30, NT 40 then 30; ×2 doubled, ×4 redoubled", contractPoints(1, "clubs") === 20 && contractPoints(3, "diamonds") === 60 && contractPoints(4, "hearts") === 120 && contractPoints(4, "spades") === 120 && contractPoints(3, "nt") === 100 && contractPoints(2, "hearts", 1) === 120 && contractPoints(1, "nt", 2) === 160);
	check("penalties: nothing for no undertricks", penalty(0, 1, true) === 0);
	const sc = scoreContract({ level: 6, strain: "hearts", doubled: 1, vul: true, tricks: 13 });
	check("the parts of 6♥ doubled vulnerable +1: 360 below, 200 over, 750 slam, 50 insult", sc.below === 360 && sc.overtricks === 200 && sc.slam === 750 && sc.insult === 50);
}

console.log("\nChicago: game and part-scores");
{
	const D = (o) => dealPoints(o);
	let r = D({ level: 2, strain: "spades", tricks: 8 });
	check("a part-score on deals 1–3 scores its trick points only, and carries", r.points === 60 && r.part === 0 && r.game === 0 && r.carried === 60);
	r = D({ level: 2, strain: "hearts", tricks: 8, carried: 60 });
	check("carried 60 + 60 = a game: 300 not vulnerable", r.isGame && r.points === 360 && r.carried === 0);
	r = D({ level: 1, strain: "nt", tricks: 7, carried: 60, vul: true, last: true });
	check("carried 60 + 1NT on deal 4 completes a game: 500 vulnerable, no 100", r.isGame && r.points === 540 && r.part === 0);
	r = D({ level: 1, strain: "clubs", tricks: 7, carried: 40, vul: true, last: true });
	check("a part-score on deal 4 that does not complete a game: 100", !r.isGame && r.part === 100 && r.points === 120);
	r = D({ level: 2, strain: "clubs", tricks: 10, last: true });
	check("overtricks do not count toward game (2♣ +2 on deal 4: 40 + 40 + 100)", !r.isGame && r.points === 180 && r.carried === 40);
	r = D({ level: 4, strain: "hearts", tricks: 10 });
	check("a game in one deal: 120 + 300", r.points === 420);
	r = D({ level: 1, strain: "clubs", doubled: 1, tricks: 7 });
	check("1♣ doubled made: 40 + 50, no part-score bonus on deal 1", r.points === 90 && r.carried === 40);
	r = D({ level: 2, strain: "hearts", doubled: 1, tricks: 8 });
	check("2♥ doubled made: a game by itself (470)", r.isGame && r.points === 470);
	r = D({ level: 4, strain: "spades", tricks: 9, carried: 60, vul: true });
	check("a contract that fails: penalty, part-score unchanged", !r.made && r.points === 100 && r.carried === 60);
}

console.log("\nChicago: vulnerability, the deal going round, the round's total");
{
	check("vulnerability: deal 1 none; deals 2 and 3 the dealer's side; deal 4 both", JSON.stringify([0, 1, 2, 3].map((k) => vulnerable(k, k))) === "[[false,false],[false,true],[true,false],[true,true]]" && JSON.stringify(vulnerable(1, 0)) === "[true,false]" && JSON.stringify(vulnerable(2, 3)) === "[false,true]");
	const g = table();
	const seen = [];
	// Deal 1 (N deals): N–S 2♠ just made, 60 carried.
	seen.push(v(g));
	scoreDeal(g, { level: 2, strain: "spades", declarer: 0, won: 7, winner: 0 });
	let w = v(g);
	check("deal 1: 60 to North–South, carried as a part-score", w.phase === "deal-over" && JSON.stringify(w.score) === "[60,0]" && JSON.stringify(w.partials) === "[60,0]" && w.outcome.points[0] === 60 && w.deal === 1);
	check("between deals the view still says deal 1 and its vulnerability", w.inRound === 1 && JSON.stringify(w.vul) === "[false,false]");
	g.apply({ action: { next: w.hand }, by: "p1" });
	seen.push(v(g));
	// Deal 2 (E deals, E–W vulnerable): E–W 4♥ made, a game: N–S's 60 is wiped out.
	scoreDeal(g, { level: 4, strain: "hearts", declarer: 1, won: 9, winner: 1 });
	w = v(g);
	check("deal 2: E–W vulnerable game 4♥: 620; both part-scores wiped out", JSON.stringify(w.score) === "[60,620]" && JSON.stringify(w.partials) === "[0,0]" && w.outcome.isGame);
	g.apply({ action: { next: w.hand }, by: "p0" });
	seen.push(v(g));
	// Deal 3 (S deals, N–S vulnerable): N–S 2♠ made: 60, not a game (the old 60 is gone).
	scoreDeal(g, { level: 2, strain: "spades", declarer: 2, won: 7, winner: 2 });
	w = v(g);
	check("deal 3: N–S 2♠ again: 60 and a part-score of 60 (the old one does not count)", JSON.stringify(w.score) === "[120,620]" && JSON.stringify(w.partials) === "[60,0]" && !w.outcome.isGame);
	g.apply({ action: { next: w.hand }, by: "p0" });
	seen.push(v(g));
	// Deal 4 (W deals, both vulnerable): N–S 1♣ completes 60 + 20 = 80: not a game: 100.
	scoreDeal(g, { level: 1, strain: "clubs", declarer: 0, won: 6, winner: 0 });
	w = v(g);
	check("deal 4: N–S 1♣ made, 80 in all: not a game, 100 for a fourth-deal part-score", JSON.stringify(w.score) === "[240,620]" && w.outcome.part === 100);
	check("the dealer moved round N E S W; vulnerability none, E–W, N–S, both", JSON.stringify(seen.map((x) => x.dealer)) === "[0,1,2,3]" && JSON.stringify(seen.map((x) => x.vul)) === "[[false,false],[false,true],[true,false],[true,true]]" && JSON.stringify(seen.map((x) => x.inRound)) === "[1,2,3,4]");
	check("after four deals the match is over (one Chicago)", w.phase === "over" && g.turn().length === 0 && g.apply({ action: { next: w.hand }, by: "p0" }) === "the game is over");
	check("the history: four deals, each with its contract, result and points", w.history.length === 4 && w.history[1].contract.strain === "hearts" && w.history[1].made && w.history[1].points[1] === 620 && w.history[0].result === 0);
	const r = g.result();
	check("the result: East–West win on the higher total", r?.kind === "teams" && JSON.stringify(r.ranking) === '[["p1","p3"],["p0","p2"]]' && r.scores.p1 === 620 && r.scores.p0 === 240, JSON.stringify(r));
	// A draw.
	const d = table();
	// N–S 420 (deal 1, nobody vulnerable) + 620 (deal 4, both); E–W 620 (deal 2, vulnerable) + 420 (deal 3, not).
	for (const [k, side] of [0, 1, 1, 0].entries()) {
		scoreDeal(d, { level: 4, strain: "spades", declarer: side, won: 9, winner: side, deal: k, dealer: k });
		if (v(d).phase === "deal-over") d.apply({ action: { next: v(d).hand }, by: "p0" });
	}
	const dr = d.result();
	check("equal totals are a draw: everyone in one place", v(d).phase === "over" && v(d).score[0] === v(d).score[1] && dr.ranking.length === 1 && dr.ranking[0].length === 4, JSON.stringify(v(d).score));
	// Two Chicagos: the part-scores start clear and the vulnerability starts again.
	const two = table(null, { rounds: 2 });
	scoreDeal(two, { level: 2, strain: "spades", declarer: 0, won: 7, winner: 0, deal: 3, dealer: 3 });
	w = v(two);
	check("after deal 4 of two Chicagos: deal-over, and the part-scores are cleared", w.phase === "deal-over" && JSON.stringify(w.partials) === "[0,0]" && w.inRound === 4);
	two.apply({ action: { next: w.hand }, by: "p0" });
	w = v(two);
	check("deal 5: the second Chicago, its first deal, nobody vulnerable, the next dealer", w.deal === 5 && w.round === 2 && w.inRound === 1 && JSON.stringify(w.vul) === "[false,false]" && w.dealer === 0);
}

console.log("\nsecrecy");
{
	const g = table();
	const hands = g.snapshot().s.hands;
	const keys = "match phase house seats bots gone you dealer hand deal round inRound deals vul turn actor cards counts auction contract declarer dummy dummyCards canCall minBid canDouble canRedouble legal playFrom trick lastTrick trickNo tricks score partials outcome history log";
	check("a view has exactly the known fields (a new one must be checked here)", Object.keys(v(g)).join(" ") === keys, Object.keys(v(g)).join(" "));
	check("each phone sees its own hand only; a spectator none", [0, 1, 2, 3].every((i) => JSON.stringify(v(g, `p${i}`).cards) === JSON.stringify(hands[i])) && v(g, null).cards.length === 0 && v(g, "stranger").cards.length === 0);
	check("the counts are numbers, not cards", v(g, "p1").counts.every((n) => n === 13));
	// Every card id in a view, wherever it is (fields named card, cards, dummyCards, legal), must be one
	// this phone may know: its own hand, the dummy once it is down, or a card already played.
	const cardIds = (x, out = []) => {
		if (Array.isArray(x)) for (const y of x) cardIds(y, out);
		else if (x && typeof x === "object")
			for (const [k, y] of Object.entries(x)) {
				if (k === "card" && typeof y === "number") out.push(y);
				else if ((k === "cards" || k === "dummyCards" || k === "legal") && Array.isArray(y)) out.push(...y.filter((n) => typeof n === "number"), ...y.filter((n) => typeof n === "object").map((n) => n.card));
				else cardIds(y, out);
			}
		return out;
	};
	const allowed = (game, i) => {
		const st = game.snapshot().s;
		const ok = new Set([...(i >= 0 ? st.hands[i] : []), ...(st.played ?? [])]);
		if (st.exposed && st.dummy >= 0) for (const c of st.hands[st.dummy]) ok.add(c);
		return ok;
	};
	const secret = (game) => [-1, 0, 1, 2, 3].every((i) => {
		const ok = allowed(game, i);
		const w = game.view({ seat: i < 0 ? null : `p${i}` });
		// The log runs on across deals: a play before this deal's "deal" event was public then, and is history now.
		const from = w.log.map((e) => e.kind).lastIndexOf("deal");
		return cardIds({ ...w, log: from >= 0 ? w.log.slice(from) : w.log }).every((c) => ok.has(c));
	});
	check("in the auction, every card in a view is the phone's own", secret(g));
	// The play: nobody sees the dummy until the opening lead.
	calls(g, ["1nt", "p", "p", "p"]);
	check("the auction over, the lead not made: no dummy in any view", ["p0", "p1", "p2", "p3", null].every((seat) => g.view({ seat }).dummyCards === null && g.view({ seat }).legal.every((c) => g.view({ seat }).cards.includes(c))));
	const lead = v(g, "p1").legal[0];
	g.apply({ action: { play: lead }, by: "p1" });
	const s = g.snapshot().s;
	check("after it: the dummy's hand and no other", ["p0", "p1", "p3", null].every((seat) => JSON.stringify(g.view({ seat }).dummyCards) === JSON.stringify(s.hands[2])));
	check("the declarer's legal cards on the dummy's turn are the dummy's", v(g, "p0").legal.every((c) => s.hands[2].includes(c)) && v(g, "p0").legal.length > 0);
	check("a defender's view holds its own hand, the dummy, the trick: nothing of the declarer's or partner's hand", ["p1", "p3"].every((seat) => {
		const w = g.view({ seat });
		const me = +seat[1];
		const others = [0, 1, 2, 3].filter((i) => i !== me && i !== 2).flatMap((i) => s.hands[i]);
		const shownCards = [...w.cards, ...(w.dummyCards ?? []), ...w.legal];
		return others.every((c) => !shownCards.includes(c));
	}) && secret(g));
	// And all through bot games: after every move, every phone's view.
	let leaks = 0;
	for (let seed = 1; seed <= 6; seed++) {
		const b = game();
		b.init({ seats: seatsOf(true), seed: seed * 101, match: 0 });
		for (let k = 0; k < 3000 && !b.result(); k++) {
			if (!secret(b)) leaks++;
			const w = b.view({ seat: null });
			if (w.phase === "deal-over") {
				b.apply({ action: { next: w.hand }, by: "p0" });
				continue;
			}
			const [who] = b.turn();
			b.apply({ action: b.bot({ seat: who }), by: who });
		}
	}
	check("six bot Chicagos, every view after every move: no card a phone may not know", leaks === 0, `${leaks}`);
}

console.log("\nsnapshot and restore (a handover mid-deal)");
{
	const g = game();
	g.init({ seats: seatsOf(true), seed: 77, match: 0, first: "p2" });
	g.apply({ action: { start: true }, by: "p0" });
	for (let k = 0; k < 400 && !(v(g).phase === "play" && v(g).trickNo >= 3); k++) {
		const w = v(g, null);
		if (w.phase === "deal-over") {
			g.apply({ action: { next: w.hand }, by: "p0" });
			continue;
		}
		const [who] = g.turn();
		g.apply({ action: g.bot({ seat: who }), by: who });
	}
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(g.snapshot())) });
	check("mid-play: the heir's views equal the host's, every phone and a spectator", ["p0", "p1", "p2", "p3", null].every((seat) => JSON.stringify(heir.view({ seat })) === JSON.stringify(g.view({ seat }))) && heir.view({ seat: "p1" }).phase === "play");
	check("…and its turn and bot answers too", JSON.stringify(heir.turn()) === JSON.stringify(g.turn()) && JSON.stringify(heir.bot({ seat: heir.turn()[0] })) === JSON.stringify(g.bot({ seat: g.turn()[0] })));
	let refused = 0;
	for (let k = 0; k < 3000 && !heir.result(); k++) {
		const w = heir.view({ seat: null });
		if (w.phase === "deal-over") {
			heir.apply({ action: { next: w.hand }, by: "p0" });
			continue;
		}
		const [who] = heir.turn();
		if (heir.apply({ action: heir.bot({ seat: who }), by: who }) != null) refused++;
	}
	check("…and plays the Chicago on to its end", !!heir.result() && refused === 0);
	const round = game();
	round.restore({ snapshot: heir.snapshot() });
	check("a snapshot round-trips unchanged", JSON.stringify(round.snapshot()) === JSON.stringify(heir.snapshot()) && JSON.stringify(round.result()) === JSON.stringify(heir.result()));
}

console.log("\na person beside the host (a local seat)");
{
	// docs/sdk-v2.md "People on the host's phone": a PERSON is a bot id marked
	// local, played on the host's phone. Not a bot here, so a turn it is left
	// on by its own move (leading again after taking a trick) waits for them.
	const g = game();
	g.init({ seats: [{ id: "p0" }, { id: "p1", bot: true, local: true }, { id: "p2", bot: true }, { id: "p3", bot: true }], seed: 5, match: 0, first: "p0" });
	check("the local seat is not counted a bot; the others still are", g.view({ seat: "p0" }).bots.join() === "false,false,true,true", g.view({ seat: "p0" }).bots.join());
}

console.log("\nthe bots bid");
{
	const bidFor = (hand, auction = [], dealer = 0) => {
		const g = table((s) => {
			s.hands[(dealer + auction.length) % 4] = H(hand);
			s.dealer = dealer;
			s.auction = auction.map((c, k) => {
				const seat = (dealer + k) % 4;
				if (c === "p") return { seat, call: "pass" };
				if (c === "x") return { seat, call: "double" };
				const m = /^([1-7])(c|d|h|s|nt)$/.exec(c);
				return { seat, call: "bid", level: +m[1], strain: { c: "clubs", d: "diamonds", h: "hearts", s: "spades", nt: "nt" }[m[2]] };
			});
			s.turn = (dealer + auction.length) % 4;
		});
		const a = g.bot({ seat: `p${(dealer + auction.length) % 4}` });
		return a.pass ? "p" : a.double ? "x" : a.redouble ? "xx" : `${a.bid.level}${{ clubs: "c", diamonds: "d", hearts: "h", spades: "s", nt: "nt" }[a.bid.strain]}`;
	};
	check("16 balanced: 1NT", bidFor("As Kd Qh Js 10c 9s 8h 7d Ac Kc 2s 3h 4d") === "1nt", bidFor("As Kd Qh Js 10c 9s 8h 7d Ac Kc 2s 3h 4d"));
	check("20 balanced: 2NT", bidFor("As Ks 5s Qh Jh 6h Ad Kd Qd Jd 2c 3c 4c") === "2nt");
	check("23: 2♣", bidFor("As Ks Qs Ah Kh Qh Ad 2d 3d 2c 3c 4c Js") === "2c");
	check("13 with five spades: 1♠", bidFor("As Ks 9s 8s 7s Ah 2h 3h Qd 2d 3d 2c 3c") === "1s");
	check("13 with five hearts and five spades: 1♠", bidFor("As Ks 9s 8s 7s Ah Qh 5h 4h 3h 2d 3d 2c") === "1s");
	check("13 with four diamonds and four clubs, no five-card major: 1♦", bidFor("As Kh 9s 8h Ad Qd 2d 3d Jc 2c 3c 4c 5h") === "1d");
	check("13 with three and three in the minors: 1♣", bidFor("As Js 9s 8s Ah Qh 5h Jd 2d 3d Jc 2c 3c") === "1c");
	check("10 points: pass", bidFor("As Ks 9s 8s 7s Jh 2h 3h 2d 3d 4d 2c 3c") === "p");
	check("over partner's 1NT with 10 and four hearts: Stayman 2♣", bidFor("Ah Kh 9h 8h Qs 2s Jd 2d 3d 4d 2c 3c 4c", ["1nt", "p"]) === "2c");
	check("…but not with 4-3-3-3: 3NT", bidFor("Ah Kh 9h 8h Qs 2s 3s Jd 2d 3d 2c 3c 4c", ["1nt", "p"]) === "3nt");
	check("Stayman answered: four hearts → 2♥", bidFor("Ah Kh 9h 8h Qs Js 3s Ad Kd 3d 2c 3c 4c", ["1nt", "p", "2c", "p"]) === "2h");
	check("over partner's 1NT with 11 balanced, no major: 3NT", bidFor("As 2s 3s Kh 2h 3h Ad Qd 2d Jc 2c 3c 4c", ["1nt", "p"]) === "3nt");
	check("over partner's 1NT with 3 points: pass", bidFor("Js 2s 3s Qh 2h 3h 4d 5d 2d 6c 2c 3c 4c", ["1nt", "p"]) === "p");
	check("over partner's 1♥ with three hearts and 8: 2♥", bidFor("Ks 2s 3s Kh 2h 3h Qd 5d 2d 6c 2c 3c 4c", ["1h", "p"]) === "2h");
	check("over partner's 1♥ with four hearts and 14: 4♥", bidFor("As Ks 3s Kh Qh 3h 2h Qd 5d 2d 6c 2c 3c", ["1h", "p"]) === "4h");
	check("over partner's 1♣ with four spades and 7: 1♠", bidFor("Ks Qs 3s 2s 4h 3h 2h Qd 5d 2d 6c 7c 3c", ["1c", "p"]) === "1s");
	check("over partner's 1♠ with 8, no fit, no four-card suit at the one level: 1NT", bidFor("2s Ah 4h 3h Kd 5d 2d 9d 6c 7c 3c 8c 4d", ["1s", "p"]) === "1nt");
	check("their 1♥, a good five-card spade suit and 10: 1♠", bidFor("As Ks Js 9s 7s 2h 3h Qd 5d 2d 6c 7c 3c", ["1h"]) === "1s");
	check("their 1♥, 13 with short hearts and the rest: a takeout double", bidFor("As Ks 3s 2s 2h Qd 5d 4d 2d Ac 7c 3c 4c", ["1h"]) === "x");
	check("their 1♥, 6 points: pass", bidFor("Qs 9s 3s 2s 2h 3h 5d 4d 2d Jc 7c 3c 4c", ["1h"]) === "p");
	check("partner doubled their 1♥: bid the best unbid suit, even with nothing", bidFor("9s 8s 3s 2s 4h 3h 5d 4d 2d 7c 6c 5c 2c", ["1h", "x", "p"]) === "1s");
	check("their 1♠–2♠, five spades to two honours and 10: a penalty double", bidFor("Ks Qs 9s 8s 7s 2h 3h Ad 4d 2d Jc 7c 3c", ["1s", "p", "2s"], 1) === "x");
	// Never an illegal call, from any position the auction reaches (a sweep of random positions).
	let bad = 0;
	for (let seed = 1; seed <= 120; seed++) {
		const g = game();
		g.init({ seats: seatsOf(true), seed: seed * 31, match: 0 });
		for (let k = 0; k < 30 && v(g, null).phase === "auction"; k++) {
			const [who] = g.turn();
			const a = g.bot({ seat: who });
			if (g.apply({ action: a, by: who }) != null) bad++;
		}
	}
	check("never an illegal call (120 auctions)", bad === 0, `${bad}`);
}

console.log("\nthe bots play");
{
	const playFor = (hands, opts, trick = [], extra = {}) => {
		const g = table((s) => {
			inPlay(s, hands, opts);
			s.trick = trick.map(([seat, c]) => ({ seat, card: C(c) }));
			s.played = s.trick.map((x) => x.card);
			if (s.trick.length || s.trickNo) s.exposed = true;
			if (extra.rest) {
				// Every card not in a hand has been played.
				const held = new Set(s.hands.flat());
				s.played = Array.from({ length: 52 }, (_, i) => i).filter((c) => !held.has(c));
				delete extra.rest;
			}
			Object.assign(s, extra);
		});
		const w = v(g, null);
		const a = g.bot({ seat: `p${w.actor}` });
		return nameOf(a.play);
	};
	// South declares 4♠; West leads.
	const lead = (west, strain = "spades", auction = null) =>
		playFor(["Ks Qs", "Js 10s", "9s 8s", west], { level: 4, strain, declarer: 2, turn: 3 }, [], auction ? { auction } : {});
	check("the opening lead: top of a sequence (K from K Q J)", lead("Kh Qh Jh 4h 7d 6d 2c 8c 9c 10c 2s 3s Jd") === "K♥");
	check("against NT: fourth best of the longest suit", lead("Kh 9h 7h 5h 3h 7d 6d 2c 8c 9c 10c 2s 3s", "nt") === "5♥");
	check("partner's suit first (top of a doubleton)", lead("Kh 9h 7h 5h 3h 6d Qd 2c 8c 9c 10c 2s 3s", "spades", [{ seat: 1, call: "bid", level: 1, strain: "diamonds" }, { seat: 2, call: "bid", level: 4, strain: "spades" }]) === "Q♦");
	check("against a suit, not away from an ace", !["A♥", "4♥", "3♥"].includes(lead("Ah 4h 3h 9d 8d 7d 6d 2c 8c 9c 10c 2s 3s")));
	// The play: East (seat 1) defending South's 4♠, North the dummy.
	check("second hand low", playFor(["2c 3c", "Ah Qh 4h 5c", "6c 7c", "8c 9c"], { level: 4, strain: "spades", declarer: 2, turn: 1, exposed: true, trickNo: 1 }, [[0, "3h"]]) === "4♥");
	check("third hand high over partner's low lead: the king", playFor(["3c 4c", "Kh 9h 4h 5c", "Ah 7c", "8c 9c"], { level: 4, strain: "spades", declarer: 2, turn: 1, exposed: true, trickNo: 1 }, [[3, "3h"], [0, "2h"]]) === "K♥");
	check("fourth hand: win as cheaply as possible", playFor(["2c 3c", "Ah Qh Jh 5c", "6c 7c", "8c 9c"], { level: 4, strain: "spades", declarer: 0, turn: 1, exposed: true, trickNo: 1 }, [[2, "10h"], [3, "2h"], [0, "9h"]]) === "J♥");
	check("never trump partner's winner (discard instead)", playFor(["2c 3c", "2s 5c 6c", "6c 7c", "8c 9c"], { level: 4, strain: "spades", declarer: 0, turn: 1, exposed: true, trickNo: 1 }, [[2, "10h"], [3, "Ah"], [0, "9h"]]) === "5♣");
	check("ruff an opponent's winner when void", playFor(["2c 3c", "2s 5c 6c", "6c 7c", "8c 9c"], { level: 4, strain: "spades", declarer: 0, turn: 1, exposed: true, trickNo: 1 }, [[2, "Ah"], [3, "3h"], [0, "9h"]]) === "2♠");
	check("partner's winner on the last card: play low", playFor(["2c 3c", "Kh Qh 4h", "6c 7c", "8c 9c"], { level: 4, strain: "spades", declarer: 0, turn: 1, exposed: true, trickNo: 1 }, [[2, "10h"], [3, "Ah"], [0, "9h"]]) === "4♥");
	check("the declarer draws trumps with a master", playFor(["As Ks Qs 2h 3h", "4s 5s 4h 5h 6h", "2s 3s 7h 8h 9h", "6s 7s 10h Jh Qh"], { level: 4, strain: "spades", declarer: 0, turn: 0, exposed: true, trickNo: 8 }, [], { rest: true }) === "A♠");
	check("the declarer ruffs a loser in the short trump hand first", playFor(["As Ks Qs 4d 3d", "4s 5s 4h 5h 6h", "2s 7c 7h 8h 9h", "6s Kd 10h Jh Qh"], { level: 4, strain: "spades", declarer: 0, turn: 0, exposed: true, trickNo: 8 }, [], { rest: true }) === "3♦");
}

console.log("\nnever vulnerable (a host's option)");
{
	// The same four deals as Chicago above, with vulnerability off: every deal scores not vulnerable.
	const g = table(null, { vul: "never" });
	const seen = [];
	const results = [
		{ level: 2, strain: "spades", declarer: 0, won: 7, winner: 0 },
		{ level: 4, strain: "hearts", declarer: 1, won: 9, winner: 1 },
		{ level: 3, strain: "nt", declarer: 2, won: 6, winner: 3 }, // N–S 3NT down 3: 150, not 300
		{ level: 1, strain: "clubs", declarer: 0, won: 6, winner: 0 },
	];
	for (const r of results) {
		seen.push(v(g));
		scoreDeal(g, r);
		if (v(g).phase === "deal-over") g.apply({ action: { next: v(g).hand }, by: "p0" });
	}
	const w = v(g);
	check("never vulnerable: nobody vulnerable on any deal, in the view and the history", seen.every((x) => JSON.stringify(x.vul) === "[false,false]") && w.history.every((h) => JSON.stringify(h.vul) === "[false,false]"));
	check("deal 2: E–W 4♥ made is a game at 300, not 500: 420", w.history[1].points[1] === 420 && w.history[1].points[0] === 0, JSON.stringify(w.history[1].points));
	check("deal 3: N–S 3NT down 3 undoubled: 150 to E–W, not 300", w.history[2].points[1] === 150, JSON.stringify(w.history[2].points));
	check("deal 4: the fourth deal's part-score 100 still counts (Chicago otherwise unchanged)", w.history[3].points[0] === 20 + 100 || w.history[3].points[0] === 120, JSON.stringify(w.history[3].points));
	check("the total: N–S 60 + 120, E–W 420 + 150", JSON.stringify(w.score) === "[180,570]" && w.phase === "over", JSON.stringify(w.score));
	check("the result says never vulnerable", g.result()?.details?.some((d) => d.label === "Vulnerability" && d.value === "never"));
}

console.log("\nmany bot-only Chicagos");
{
	let finished = 0;
	let refused = 0;
	let errors = 0;
	let deals = 0;
	let made = 0;
	let slams = 0;
	let passouts = 0;
	let dummyNamed = 0;
	let totalsOk = 0;
	let vulOk = 0;
	let dealerOk = 0;
	const runs = [];
	for (let seed = 1; seed <= 200; seed++) runs.push({ seed, house: { rounds: 1 } });
	for (let seed = 201; seed <= 230; seed++) runs.push({ seed, house: { rounds: 3 } });
	for (let seed = 231; seed <= 260; seed++) runs.push({ seed, house: { rounds: 2 } });
	for (let seed = 261; seed <= 300; seed++) runs.push({ seed, house: { rounds: 1, vul: "never" } });
	for (const { seed, house } of runs) {
		const g = game({ last: () => house });
		g.init({ seats: seatsOf(true), seed: seed * 7919, match: 0 });
		try {
			for (let k = 0; k < 20000 && !g.result(); k++) {
				const w = g.view({ seat: null });
				if (w.phase === "deal-over") {
					if (w.outcome.passedOut) passouts++;
					g.apply({ action: { next: w.hand }, by: "p0" });
					continue;
				}
				const [who] = g.turn();
				if (w.phase === "play" && w.turn === w.dummy && who === w.seats[w.dummy]) dummyNamed++;
				const a = g.bot({ seat: who });
				if (g.apply({ action: a, by: who }) != null) refused++;
			}
		} catch (e) {
			errors++;
			console.log(e);
		}
		const r = g.result();
		if (!r) continue;
		finished++;
		const w = g.view({ seat: null });
		deals += w.history.length;
		made += w.history.filter((h) => h.made).length;
		slams += w.history.filter((h) => h.contract.level >= 6).length;
		const sum = w.history.reduce((t, h) => [t[0] + h.points[0], t[1] + h.points[1]], [0, 0]);
		if (w.history.length === house.rounds * 4 && sum[0] === w.score[0] && sum[1] === w.score[1] && r.scores.p0 === w.score[0] && r.scores.p1 === w.score[1]) totalsOk++;
		if (w.history.every((h, k) => JSON.stringify(h.vul) === JSON.stringify(house.vul === "never" ? [false, false] : vulnerable(k % 4, h.dealer)))) vulOk++;
		if (w.history.every((h, k) => k === 0 || h.dealer === (w.history[k - 1].dealer + 1) % 4)) dealerOk++;
		const want = w.score[0] === w.score[1] ? 1 : 2;
		if (r.ranking.length !== want) errors++;
	}
	check(`${finished} of ${runs.length} matches finished (1, 2 and 3 Chicagos; never vulnerable)`, finished === runs.length);
	check("no bot call or play was refused", refused === 0, `${refused}`);
	check("no exception", errors === 0, `${errors}`);
	check("turn() never names the dummy's own seat", dummyNamed === 0, `${dummyNamed}`);
	check("every match: four deals a Chicago, totals equal the deals' points and the result's scores", totalsOk === finished, `${totalsOk}`);
	check("every deal: the vulnerability of its place and dealer", vulOk === finished);
	check("every deal: the next dealer, a seat to the left", dealerOk === finished);
	check(`contracts made ${(made / deals * 100).toFixed(0)}% (sensible: 45–85%)`, made / deals >= 0.45 && made / deals <= 0.85);
	check(`slams bid in ${(slams / deals * 100).toFixed(1)}% of deals (under 6%)`, slams / deals < 0.06);
	check(`some deals are passed out and dealt again (${passouts})`, passouts > 0);
}

console.log("\nbots left on turn by their own move, and seats that leave");
{
	const g = game();
	g.init({ seats: seatsOf(true), seed: 3, match: 0, first: "p1" });
	g.apply({ action: { start: true }, by: "p0" });
	const snap = g.snapshot();
	inPlay(snap.s, ["2c 2d", "3c 3d", "4c 4d", "Ac Ad"], { strain: "nt", declarer: 1, turn: 3, exposed: true, trickNo: 11, tricks: [5, 6] });
	snap.s.trick = [{ seat: 0, card: C("Kh") }, { seat: 1, card: C("2h") }, { seat: 2, card: C("3h") }];
	snap.s.hands[0] = H("2c");
	snap.s.hands[1] = H("3c");
	snap.s.hands[2] = H("4c");
	snap.s.hands[3] = H("Ah Ac");
	g.restore({ snapshot: snap });
	g.apply({ action: { play: C("Ah") }, by: "p1" }); // the declarer (p1) plays the dummy's (p3) ace
	let w = v(g);
	check("the declarer's bot takes a trick with the dummy and leads from it at once", w.lastTrick?.winner === 3 && w.trick.length === 1 && w.trick[0].seat === 3 && w.turn === 0, JSON.stringify({ last: w.lastTrick, trick: w.trick, turn: w.turn }));
	const h = game();
	h.init({ seats: seatsOf(), seed: 8, match: 0, first: "p0" });
	h.apply({ action: { start: true }, by: "p0" });
	h.leave({ seat: "p1" });
	h.apply({ action: P, by: "p0" });
	w = v(h);
	check("a seat that left plays itself: it called on its own", w.auction.length === 2 && w.auction[1].seat === 1 && w.turn === 2);
	check("SKIP TURN makes the move for them", h.skip({ seat: "p2" }) === true && v(h).auction.length === 3);
	check("leaving twice does nothing", h.leave({ seat: "p1" }) === false);
}

console.log("\nthe rules: only the first time");
{
	let g = game();
	g.init({ seats: seatsOf(true), seed: 1, match: 0, first: "p0" });
	let w = v(g);
	check("one person and three bots, nothing kept: straight into the auction, one Chicago", w.phase === "auction" && w.house.rounds === 1 && w.counts.every((n) => n === 13));
	g = game({ last: () => ({ rounds: 3, scoring: "duplicate" }) }); // an old phone's kept "scoring" is dropped
	g.init({ seats: seatsOf(true), seed: 1, match: 0 });
	check("…with the rules last played on this device", v(g).phase === "auction" && JSON.stringify(v(g).house) === '{"rounds":3,"vul":"chicago"}');
	for (const [label, kept, want] of [
		["junk", 42, { rounds: 1, vul: "chicago" }],
		["rounds not offered", { rounds: 9 }, { rounds: 1, vul: "chicago" }],
		["wrong types", { rounds: "2" }, { rounds: 1, vul: "chicago" }],
		["never vulnerable", { rounds: 2, vul: "never" }, { rounds: 2, vul: "never" }],
		["a vulnerability not offered", { rounds: 2, vul: "sometimes" }, { rounds: 2, vul: "chicago" }],
	]) {
		const k = game({ last: () => kept });
		k.init({ seats: seatsOf(true), seed: 1, match: 0 });
		check(`kept rules that are ${label}: the defaults where they are wrong`, JSON.stringify(v(k).house) === JSON.stringify(want), JSON.stringify(v(k).house));
	}
	const broken = game({
		last: () => {
			throw new Error("gone");
		},
	});
	broken.init({ seats: seatsOf(true), seed: 1, match: 0 });
	check("kept rules that cannot be read: the defaults", v(broken).phase === "auction" && v(broken).house.rounds === 1);
	g = game({ last: () => ({ rounds: 2 }) });
	g.init({ seats: seatsOf(), seed: 1, match: 0, first: "p0" });
	check("four people, a first game: the setup, the last rules picked", v(g).phase === "setup" && v(g).house.rounds === 2);
	const three = game();
	three.init({ seats: seatsOf(true).slice(0, 3), seed: 1, match: 0 });
	check("not four seats: the setup, and it cannot deal", v(three).phase === "setup" && three.apply({ action: { start: true }, by: "p0" }) === "bridge needs four players");
	g = game();
	g.init({ seats: seatsOf(), seed: 1, match: 0, first: "p0" });
	g.apply({ action: { start: true }, by: "p0" });
	check("setNext is refused while playing", g.setNext({ rounds: 2 }) === "only once the game is over");
	for (let k = 0; k < 4; k++) {
		scoreDeal(g, { level: 2, strain: "spades", declarer: 0, won: 7, winner: 0, deal: k, dealer: k });
		if (v(g).phase === "deal-over") g.apply({ action: { next: v(g).hand }, by: "p0" });
	}
	check("(the match is over: one Chicago)", v(g).phase === "over");
	check("at the end, the next game is this one's rules", JSON.stringify(g.nextGame().house) === '{"rounds":1,"vul":"chicago"}');
	check("setNext refuses what is not offered", g.setNext({ rounds: 5 }) === "no such rule" && g.setNext({ scoring: "duplicate" }) === "no such rule" && g.setNext([]) === "no such rule");
	check("setNext (CHANGE at the end) takes the number of Chicagos and the vulnerability", g.setNext({ rounds: 3 }) == null && g.setNext({ rounds: 2 }) == null && g.setNext({ vul: "never" }) == null && JSON.stringify(g.nextGame().house) === '{"rounds":2,"vul":"never"}');
	g.init({ seats: seatsOf(), seed: 2, match: 1, first: "p1" });
	w = v(g);
	check("PLAY AGAIN: straight into the auction with the rules picked at the end (four people too)", w.phase === "auction" && w.house.rounds === 2 && w.dealer === 1 && JSON.stringify(w.score) === "[0,0]" && w.history.length === 0);
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(g.snapshot())) });
	heir.init({ seats: seatsOf(), seed: 3, match: 2, first: "p2" });
	check("an heir's PLAY AGAIN keeps them too", v(heir).phase === "auction" && v(heir).house.rounds === 2);
}

console.log("\nwho deals goes round");
{
	const g = game();
	const seats = seatsOf();
	const starts = [];
	for (const [k, first] of ["p2", "p3", "p0"].entries()) {
		g.init({ seats, seed: 5, match: k, first });
		if (v(g).phase === "setup") g.apply({ action: { start: true }, by: "p0" });
		starts.push([v(g).dealer, v(g).turn]);
	}
	check("`first` deals and calls first each game", JSON.stringify(starts) === "[[2,2],[3,3],[0,0]]");
	const old = game();
	old.init({ seats, seed: 9, match: 0 });
	const d0 = v(old).dealer;
	old.init({ seats, seed: 9, match: 1 });
	check("without `first` (an older shell): the next seat deals first each PLAY AGAIN", v(old).dealer === (d0 + 1) % 4);
}

console.log("\nthe page: cards are opaque at rest");
{
	// Lokesh, 2026-12-08: "cards are transparent in bridge, cards should be
	// opaque". No rule in the page's style dims a card, a face, a trick's slot
	// or a picture tile with opacity (one that fades in a motion's keyframes may).
	const src = readFileSync(new URL("./bridge.js", import.meta.url), "utf8");
	const at = src.indexOf("style.textContent = `");
	const css = src.slice(at, src.indexOf("`;", at)).replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "");
	const see = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel, body]) => /face|card|slot|tile/.test(sel) && /(^|[;\s{])opacity\s*:\s*(?!1\b)/.test(body)).map(([, sel]) => sel.trim());
	check("no card is see-through at rest (dimmed by a filter or a tint instead)", css.length > 1000 && !see.length, see.join(" | "));
}

console.log("\nthe bot levels");
{
	const mk = (opts, level) => {
		const g = game({ level });
		g.init({ seats: seatsOf(true), seed: 9, match: 0, first: "p0", opts });
		return g;
	};
	check("no level is medium; opts.botLevel picks it for the match; an unknown one changes nothing", mk(undefined).snapshot().s.level === "medium" && mk({ botLevel: "hard" }).snapshot().s.level === "hard" && mk({ botLevel: "easy" }, "hard").snapshot().s.level === "easy" && mk({ botLevel: "nonsense" }, "hard").snapshot().s.level === "hard");
	const h = mk(undefined, "hard");
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(h.snapshot())) });
	check("a restored snapshot keeps the level", heir.snapshot().s.level === "hard");

	// A rematch after a handover: the heir (restored, level hard) inits the next match with no opts.
	{
		const rematch = (opts) => {
			const h = game();
			h.restore({ snapshot: JSON.parse(JSON.stringify(mk(undefined, "hard").snapshot())) });
			h.init({ seats: seatsOf(true), seed: 10, match: 1, first: "p1", opts });
			return h.snapshot().s.level;
		};
		check("a rematch init after restore keeps the level (hard stays hard)", rematch(undefined) === "hard" && rematch({}) === "hard" && rematch({ botLevel: "nonsense" }) === "hard");
		check("a valid opts.botLevel still overrides the restored level on a rematch", rematch({ botLevel: "easy" }) === "easy");
	}
	// A level against a level over seeded Chicagos (bench-bridge.mjs): the stronger takes more points a deal.
	const he = bench(30, "hard", "easy");
	check(`hard beats easy over 30 Chicagos (${he.perDeal.toFixed(0)} points a deal, won ${he.wins}/30)`, he.perDeal > 0 && he.wins > 15 && he.refused === 0 && he.stuck === 0, JSON.stringify(he));
	check(`a hard bot's move takes under 30 ms (max ${he.max.toFixed(1)}, p95 ${he.p95.toFixed(1)})`, he.max < 30);
	const me = bench(40, "medium", "easy");
	check(`medium beats easy over 40 Chicagos (${me.perDeal.toFixed(0)} points a deal, won ${me.wins}/40)`, me.perDeal > 0 && me.wins > 18 && me.refused === 0 && me.stuck === 0, JSON.stringify(me));
}

console.log(failures ? `\n${failures} failing` : "\nall passing");
process.exit(failures ? 1 : 0);
