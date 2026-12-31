#!/usr/bin/env node
/**
 * test-twenty-nine.mjs — 29's pack, bidding, hidden trump, the seventh card, tricks, pair rule,
 * scoring, the bots, the deal going round and a handover mid-hand.
 *
 *   node twenty-nine/test-twenty-nine.mjs
 *
 * Plays the managed rules the platform runs on the host (SDK v2). A position
 * is set up by editing a snapshot and restoring it, as an heir would.
 */
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("./twenty-nine-rules.js", import.meta.url), "utf8"))();
const { SUITS, RANKS, pointsOf, cardOf, trickWinner, game } = globalThis.twentyNineRules;
const { bench } = await import("./bench-twenty-nine.mjs");

let failures = 0;
const check = (label, ok, detail = "") => {
	console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${ok || !detail ? "" : ` — ${detail}`}`);
	if (!ok) failures++;
};
const seatsOf = (bots = false) => [0, 1, 2, 3].map((i) => ({ id: `p${i}`, bot: bots && i > 0 }));
const C = (txt) => {
	const m = /^(10|[J9AKQ87])([shdc])$/.exec(txt);
	return cardOf({ s: "spades", h: "hearts", d: "diamonds", c: "clubs" }[m[2]], m[1]);
};
const v = (g, seat = "p0") => g.view({ seat });

/** A game dealt and edited by `edit(s)` (dealer 3, so seat 0 bids and leads first). */
function table(edit, house = {}, bots = false, level, opts) {
	const g = game({ level });
	g.init({ seats: seatsOf(bots), seed: 11, match: 0, first: "p0", opts });
	g.apply({ action: { house }, by: "p0" });
	g.apply({ action: { start: true }, by: "p0" });
	if (edit) {
		const snap = g.snapshot();
		edit(snap.s);
		g.restore({ snapshot: snap });
	}
	return g;
}
/** Straight to the play: hands (text), bidder, bid and trump suit, the trump card laid aside. */
function inPlay(s, hands, { bidder = 0, bid = 16, trump = "hearts", aside = null, turn = 0 } = {}) {
	s.hands = hands.map((h) => h.map(C));
	s.phase = "play";
	s.bidder = bidder;
	s.bid = bid;
	s.trump = trump;
	s.aside = aside ? C(aside) : null;
	s.revealed = false;
	s.turn = turn;
	s.trick = [];
	s.trickNo = 0;
	s.points = [0, 0];
	s.tricks = [0, 0];
}

console.log("\nthe pack");
check("32 cards ranked J 9 A 10 K Q 8 7", RANKS.join(" ") === "J 9 A 10 K Q 8 7" && SUITS.length === 4);
check("J 3, 9 2, A 1, 10 1, the rest 0: 28 in all", pointsOf(C("Js")) === 3 && pointsOf(C("9s")) === 2 && pointsOf(C("As")) === 1 && pointsOf(C("10s")) === 1 && pointsOf(C("Ks")) === 0 && Array.from({ length: 32 }, (_, i) => pointsOf(i)).reduce((a, b) => a + b) === 28);
check("a trick: the highest of the suit led", trickWinner([{ seat: 0, card: C("10s") }, { seat: 1, card: C("9s") }, { seat: 2, card: C("Jh") }, { seat: 3, card: C("As") }], null) === 1);
check("…or the highest trump", trickWinner([{ seat: 0, card: C("Js") }, { seat: 1, card: C("7h") }, { seat: 2, card: C("8h") }, { seat: 3, card: C("9s") }], "hearts") === 2);

console.log("\nsetup and bidding");
{
	const g = game({ isHost: (id) => id === "p0" });
	g.init({ seats: seatsOf(), seed: 4, match: 0, first: "p1" });
	check("it opens on setup: pair rule on, three hands to win, the seventh card on", v(g).phase === "setup" && v(g).house.pair === true && v(g).house.goal === 3 && v(g).house.seventh === true);
	check("the host can turn the seventh card off, and on", g.apply({ action: { house: { seventh: false } }, by: "p0" }) == null && v(g, "p2").house.seventh === false && g.apply({ action: { house: { seventh: true } }, by: "p0" }) == null && v(g).house.seventh === true);
	check("…only with true or false", g.apply({ action: { house: { seventh: "no" } }, by: "p0" }) === "no such rule");
	check("only the host sets the rules", g.apply({ action: { house: { goal: 1 } }, by: "p2" }) === "the host sets the rules");
	check("a target that is not offered is refused", g.apply({ action: { house: { goal: 4 } }, by: "p0" }) === "no such rule");
	g.apply({ action: { house: { goal: 1, pair: false } }, by: "p0" });
	g.apply({ action: { start: true }, by: "p0" });
	let w = v(g, "p1");
	check("four cards each; `first` bids first (the dealer sits before them)", w.phase === "bid" && w.counts.every((n) => n === 4) && w.turn === 1 && w.dealer === 0);
	check("a bid under 16 is refused", g.apply({ action: { bid: 15 }, by: "p1" }) === "bid 16 to 28");
	check("out of turn is refused", g.apply({ action: { bid: 17 }, by: "p2" }) === "not your turn");
	g.apply({ action: { bid: 16 }, by: "p1" });
	check("a bid must beat the last", g.apply({ action: { bid: 16 }, by: "p2" }) === "bid 17 to 28" && g.apply({ action: { bid: 29 }, by: "p2" }) === "bid 17 to 28");
	g.apply({ action: { bid: 18 }, by: "p2" });
	g.apply({ action: { pass: true }, by: "p3" });
	g.apply({ action: { pass: true }, by: "p0" });
	w = v(g, "p1");
	check("passed players are out of the auction: back to the 16", w.turn === 1 && w.high === 18 && w.highBy === 2 && w.passed[3] && w.passed[0]);
	g.apply({ action: { pass: true }, by: "p1" });
	w = v(g, "p2");
	check("the last left wins the bid and picks the trump", w.phase === "trump" && w.bidder === 2 && w.bid === 18 && w.turn === 2);
	check("only the bidder picks", g.apply({ action: { trump: v(g, "p1").cards[0] }, by: "p1" }) === "the bidder is picking the trump");
	const pick = w.cards[0];
	g.apply({ action: { trump: pick }, by: "p2" });
	w = v(g, "p2");
	check("the trump card is laid aside; four more each", w.phase === "play" && w.aside === pick && w.cards.length === 7 && v(g, "p1").cards.length === 8 && w.counts[2] === 7);
	check("only the bidder knows the trump", w.trump === SUITS[pick >> 3] && v(g, "p1").trump === null && v(g, "p1").aside === -1);
	check("the player after the dealer leads", w.turn === 1);

	const f = game();
	f.init({ seats: seatsOf(), seed: 4, match: 0, first: "p0" });
	f.apply({ action: { start: true }, by: "p0" });
	for (const p of ["p0", "p1", "p2"]) f.apply({ action: { pass: true }, by: p });
	check("three passes: the fourth must bid 16", v(f, "p3").mustBid && f.apply({ action: { pass: true }, by: "p3" }) === "everyone else passed: bid at least 16");
	f.apply({ action: { bid: 16 }, by: "p3" });
	check("…and wins it at 16", v(f).phase === "trump" && v(f).bidder === 3 && v(f).bid === 16);
}

console.log("\nfollowing suit and the hidden trump");
{
	const hands = [
		["Ks", "8d", "7c", "Qc", "9c", "Ac", "10c", "Jc"],
		["As", "Jd", "9d", "Ad", "10d", "Kd", "Qd", "8c"],
		["7s", "7d", "7h", "8h", "9h", "Ah", "10h", "Kc"],
		["Js", "9s", "10s", "Qs", "8s", "Jh", "Qh", "Kh"],
	];
	const g = table((s) => inPlay(s, hands, { bidder: 3, bid: 18, trump: "hearts", aside: "Kh", turn: 0 }));
	// The aside card is out of the bidder's hand until shown.
	const snap = g.snapshot();
	snap.s.hands[3] = snap.s.hands[3].filter((c) => c !== C("Kh"));
	g.restore({ snapshot: snap });
	g.apply({ action: { play: C("Ks") }, by: "p0" });
	check("must follow suit when able", g.apply({ action: { play: C("Jd") }, by: "p1" }) === "follow suit" && JSON.stringify(v(g, "p1").legal) === JSON.stringify([C("As")]));
	check("the trump cannot be asked for by someone who can follow", g.apply({ action: { reveal: true }, by: "p1" }) === "you can follow suit");
	g.apply({ action: { play: C("As") }, by: "p1" });
	check("unable to follow: anything plays, and the trump may be asked for", v(g, "p2").legal.length === 1 && v(g, "p2").canReveal === false);
	g.apply({ action: { play: C("7s") }, by: "p2" });
	g.apply({ action: { play: C("Js") }, by: "p3" });
	let w = v(g);
	check("the J takes it: 4 points to seats 2 and 4", w.lastTrick.winner === 3 && w.points[1] === 4 && w.tricks[1] === 1 && w.turn === 3);
	g.apply({ action: { play: C("9s") }, by: "p3" });
	// Seat 0 has no spade: it plays a club, unshown trump stays hidden.
	check("can't follow: the trump may be asked for", v(g).canReveal === true);
	g.apply({ action: { play: C("7c") }, by: "p0" });
	g.apply({ action: { reveal: true }, by: "p1" });
	w = v(g, "p1");
	check("asking shows the trump to everyone; the card goes back to the bidder", w.revealed && w.trump === "hearts" && v(g, "p0").trump === "hearts" && w.counts[3] === 5 + 1 && v(g, "p3").aside === null);
	check("the asker has no trump: anything plays", w.mustTrump === -1 && w.legal.length === 7);
	g.apply({ action: { play: C("8c") }, by: "p1" });
	w = v(g, "p2");
	check("the next player, unable to follow, may trump now", w.legal.length === 7 && w.legal.includes(C("7h")));
	g.apply({ action: { play: C("7h") }, by: "p2" });
	g.apply({ action: { play: C("8s") }, by: "p3" });
	w = v(g);
	check("a trump shown takes the trick over the suit led", w.lastTrick.winner === 2 && w.turn === 2);
}

console.log("\nasking for the trump when you hold one; trumps before it is shown");
{
	const hands = [["Kd", "7c"], ["7d", "8c"], ["Jh", "Ac"], ["9d", "Qc"]];
	const g = table((s) => inPlay(s, hands, { bidder: 1, bid: 16, trump: "hearts", aside: null, turn: 0 }));
	g.apply({ action: { play: C("Kd") }, by: "p0" });
	g.apply({ action: { play: C("7d") }, by: "p1" });
	g.apply({ action: { reveal: true }, by: "p2" });
	check("the asker holds a trump: they must play one", v(g, "p2").mustTrump === 2 && JSON.stringify(v(g, "p2").legal) === JSON.stringify([C("Jh")]) && g.apply({ action: { play: C("Ac") }, by: "p2" }) === "you asked for the trump: play one");
	const h2 = [["Kd", "7c"], ["7d", "8c"], ["Jh", "Ac"], ["9d", "Qc"]];
	const u = table((s) => inPlay(s, h2, { bidder: 1, bid: 16, trump: "hearts", aside: null, turn: 0 }));
	u.apply({ action: { play: C("Kd") }, by: "p0" });
	u.apply({ action: { play: C("7d") }, by: "p1" });
	u.apply({ action: { play: C("Jh") }, by: "p2" });
	u.apply({ action: { play: C("9d") }, by: "p3" });
	check("a trump played before it is shown does not count", v(u).lastTrick.winner === 3);
}

console.log("\nthe bidder's last card is the one laid aside");
{
	const g = table((s) => {
		inPlay(s, [["Ks"], ["7s"], ["8s"], []], { bidder: 3, bid: 16, trump: "hearts", aside: "9h", turn: 0 });
		s.trickNo = 7;
	});
	g.apply({ action: { play: C("Ks") }, by: "p0" });
	g.apply({ action: { play: C("7s") }, by: "p1" });
	g.apply({ action: { play: C("8s") }, by: "p2" });
	check("it is the bidder's only play", JSON.stringify(v(g, "p3").legal) === JSON.stringify([C("9h")]));
	g.apply({ action: { play: C("9h") }, by: "p3" });
	const w = v(g);
	check("playing it shows the trump, and it counts in that trick", w.revealed && w.history[0]?.trump === "hearts" && w.tricks[1] === 1);
}

console.log("\nthe seventh card");
{
	/** At the trump pick: `bidder` won at 18 holding `four`; the second four come off the stock's end. */
	const picking = (bidder, four, stock) =>
		table((s) => {
			const used = new Set([...four, ...stock].map(C));
			const rest = Array.from({ length: 32 }, (_, i) => i).filter((c) => !used.has(c));
			s.hands = [0, 1, 2, 3].map((i) => (i === bidder ? four.map(C) : rest.splice(0, 4)));
			s.stock = stock.map(C);
			s.phase = "trump";
			s.bidder = bidder;
			s.bid = 18;
			s.turn = bidder;
		});
	// Dealer 3: the second four go round from seat 0, one card each, popped from
	// the stock's end; seat 2's are the 3rd, 7th, 11th and 15th from the end.
	const stock = ["7s", "8s", "Qs", "Ks", "10s", "As", "9s", "Js", "7d", "8d", "Qd", "Kd", "10d", "Ad", "9d", "Jd"];
	const four = ["Jh", "9h", "Ah", "10h"];
	const seventh = C(stock[16 - 11]); // the 3rd of seat 2's second four: A♠
	const g = picking(2, four, stock);
	check("only the bidder may choose it", g.apply({ action: { seventh: true }, by: "p0" }) === "the bidder is picking the trump");
	check("the bidder chooses the seventh card", g.apply({ action: { seventh: true }, by: "p2" }) == null && v(g).phase === "play");
	const s = g.snapshot().s;
	check("the seventh card is laid aside: the 3rd of the bidder's second four", s.aside === seventh && s.trump === "spades" && !s.hands[2].includes(seventh) && s.hands.every((h, i) => h.length === (i === 2 ? 7 : 8)));
	let me = v(g, "p2");
	check("…unseen by the bidder: no trump, no card, a face-down -1", me.trump === null && me.aside === -1 && me.seventh === true && !me.cards.includes(seventh) && !me.legal.includes(seventh));
	check("…and by everyone else", [0, 1, 3].every((i) => v(g, `p${i}`).trump === null && v(g, `p${i}`).aside === -1));
	check("the log says the seventh card was chosen", v(g).log.at(-1).kind === "trump" && v(g).log.at(-1).seventh === true);

	const n = picking(2, four, stock);
	check("the normal pick still works", n.apply({ action: { trump: C("10h") }, by: "p2" }) == null && n.snapshot().s.aside === C("10h") && v(n, "p2").trump === "hearts" && v(n, "p2").aside === C("10h") && v(n, "p2").seventh === false);

	// In play: seat 1 bid on the seventh card, the 9 of hearts; nobody knows it.
	const seventhIn = (hands, o) => table((st) => {
		inPlay(st, hands, { bid: 16, trump: "hearts", aside: "9h", turn: 0, ...o });
		st.seventh = true;
	});
	const u = seventhIn([["Kd", "7c"], ["7d", "8c"], ["Jh", "Ac"], ["9d", "Qc"]], { bidder: 1 });
	u.apply({ action: { play: C("Kd") }, by: "p0" });
	u.apply({ action: { play: C("7d") }, by: "p1" });
	u.apply({ action: { play: C("Jh") }, by: "p2" });
	u.apply({ action: { play: C("9d") }, by: "p3" });
	check("a trump before the seventh card is shown does not count", v(u).lastTrick.winner === 3 && v(u, "p1").trump === null);
	const w = seventhIn([["Kd", "7c"], ["7d", "8c"], ["Ac", "Jh"], ["9d", "Qc"]], { bidder: 1 });
	w.apply({ action: { play: C("Kd") }, by: "p0" });
	w.apply({ action: { play: C("7d") }, by: "p1" });
	w.apply({ action: { reveal: true }, by: "p2" });
	me = v(w, "p1");
	check("SHOW TRUMP: shown to all, and back in the bidder's hand", me.revealed && me.trump === "hearts" && me.cards.includes(C("9h")) && me.aside === null && v(w, "p2").trump === "hearts");
	check("…and the asker who holds one must play a trump", v(w, "p2").mustTrump === 2 && JSON.stringify(v(w, "p2").legal) === JSON.stringify([C("Jh")]));
	const b = seventhIn([["Kd", "7c"], ["Qc", "8c"], ["7d", "Ac"], ["9d", "Qd"]], { bidder: 1 });
	b.apply({ action: { play: C("Kd") }, by: "p0" });
	check("the bidder who can't follow may ask for it too", v(b, "p1").canReveal && b.apply({ action: { reveal: true }, by: "p1" }) == null && v(b, "p1").cards.includes(C("9h")) && v(b, "p1").mustTrump === 1);

	// The bidder's last card is the seventh card: played unseen (-1), it shows the trump.
	const e = table((st) => {
		inPlay(st, [["Ks"], ["7s"], ["8s"], []], { bidder: 3, bid: 16, trump: "hearts", aside: "9h", turn: 0 });
		st.seventh = true;
		st.trickNo = 7;
	});
	e.apply({ action: { play: C("Ks") }, by: "p0" });
	e.apply({ action: { play: C("7s") }, by: "p1" });
	e.apply({ action: { play: C("8s") }, by: "p2" });
	check("the bidder's last card is the seventh card, unseen: -1", JSON.stringify(v(e, "p3").legal) === JSON.stringify([-1]) && v(e, "p3").trump === null);
	check("playing it shows the trump, and it counts in that trick", e.apply({ action: { play: -1 }, by: "p3" }) == null && v(e).revealed && v(e).history[0]?.trump === "hearts" && v(e).tricks[1] === 1);

	// The bots: a flat four takes the seventh card; a long strong suit lays a card aside.
	// The seventh card off (a host's option, 2026-12-10): not offered, and the bot lays a card aside instead.
	const off = picking(2, ["Jh", "9s", "Ad", "Kc"], stock);
	const snap = off.snapshot();
	snap.s.house.seventh = false;
	off.restore({ snapshot: snap });
	check("seventh card off: the view says so", v(off, "p2").house.seventh === false);
	check("seventh card off: choosing it is refused", off.apply({ action: { seventh: true }, by: "p2" }) === "the seventh card is off at this table" && v(off).phase === "trump");
	const ob = off.bot({ seat: "p2" });
	check("seventh card off: a bot with no clear suit lays a card aside", Number.isInteger(ob?.trump) && off.apply({ action: ob, by: "p2" }) == null && v(off).phase === "play", JSON.stringify(ob));
	check("a bot with no clear suit chooses the seventh card", JSON.stringify(picking(2, ["Jh", "9s", "Ad", "Kc"], stock).bot({ seat: "p2" })) === JSON.stringify({ seventh: true }));
	check("…as with two small cards of one suit", picking(2, ["7h", "8h", "Ad", "Kc"], stock).bot({ seat: "p2" })?.seventh === true);
	check("a bot with a strong suit lays a card aside", Number.isInteger(picking(2, four, stock).bot({ seat: "p2" })?.trump));
	// A 1-point trick: a bidder who knows it holds a trump asks; on the seventh card it can't know.
	const knows = (sev) =>
		table((st) => {
			inPlay(st, [["Kd", "7c"], ["7d", "8c"], ["Ad", "Ac"], ["Kh", "Qc"]], { bidder: 3, bid: 16, trump: "hearts", aside: "9h", turn: 3 });
			st.trick = [{ seat: 0, card: C("Kd") }, { seat: 1, card: C("7d") }, { seat: 2, card: C("Ad") }];
			st.hands[0] = [C("7c")];
			st.hands[1] = [C("8c")];
			st.hands[2] = [C("Ac")];
			st.seventh = sev;
		}).bot({ seat: "p3" });
	check("a bidder bot on the seventh card does not play as if it knew the trump", knows(false)?.reveal === true && knows(true)?.reveal !== true);
}

console.log("\nthe pair");
{
	const hands = [["Kh", "Qh", "7c"], ["8h", "8c"], ["7h", "9c"], ["Jh", "Jc"]];
	const mk = (pair, bidder) =>
		table(
			(s) => {
				inPlay(s, hands, { bidder, bid: 20, trump: "hearts", turn: 0 });
				s.revealed = true;
				s.tricks = [1, 0];
			},
			{ pair },
		);
	let g = mk(true, 2);
	check("K and Q of trump, trump shown, a trick won: the pair may be shown", v(g).canPair === true);
	g.apply({ action: { pair: true }, by: "p0" });
	check("shown by the bidding side: the bid drops by 4", v(g).bid === 16 && v(g).pair.from === 20);
	check("once a hand", g.apply({ action: { pair: true }, by: "p0" }) === "no pair to show now");
	g = mk(true, 1);
	g.apply({ action: { pair: true }, by: "p0" });
	check("shown against the bidders: the bid rises by 4", v(g).bid === 24);
	g = mk(false, 1);
	check("with the pair rule off, no pair", v(g).canPair === false && g.apply({ action: { pair: true }, by: "p0" }) === "no pair to show now");
	g = table((s) => {
		inPlay(s, hands, { bidder: 1, bid: 20, trump: "hearts", turn: 0 });
		s.revealed = false;
		s.tricks = [1, 0];
	});
	check("not before the trump is shown", v(g).canPair === false);
	g = table((s) => {
		inPlay(s, hands, { bidder: 1, bid: 26, trump: "hearts", turn: 0 });
		s.revealed = true;
		s.tricks = [0, 1];
	});
	check("not before your side has won a trick", v(g).canPair === false);
	g = table((s) => {
		inPlay(s, hands, { bidder: 1, bid: 26, trump: "hearts", turn: 0 });
		s.revealed = true;
		s.tricks = [1, 0];
	});
	g.apply({ action: { pair: true }, by: "p0" });
	check("never over 28", v(g).bid === 28);
}

console.log("\nscoring a hand and the game");
{
	const g = table((s) => {
		inPlay(s, [["Js"], ["7s"], ["9s"], ["As"]], { bidder: 0, bid: 16, trump: "hearts", turn: 0 });
		s.trickNo = 7;
		s.points = [10, 12];
	});
	for (const [p, c] of [["p0", "Js"], ["p1", "7s"], ["p2", "9s"], ["p3", "As"]]) g.apply({ action: { play: C(c) }, by: p });
	let w = v(g);
	check("16 made (10 + 6): the bidders score a game point", w.phase === "hand-over" && w.score[0] === 1 && w.outcome.made && w.outcome.points === 16);
	check("no moves but the next hand", g.apply({ action: { play: 0 }, by: "p1" }) === "the hand is over" && g.turn().length === 0);
	check("a stale next is refused", g.apply({ action: { next: w.hand - 1 }, by: "p1" }) === "stale");
	const dealer = w.dealer;
	g.apply({ action: { next: w.hand }, by: "p2" });
	w = v(g);
	check("the next hand: the deal moves on one seat", w.phase === "bid" && w.dealer === (dealer + 1) % 4 && w.turn === (dealer + 2) % 4 && w.hand === 2);
	const f = table((s) => {
		inPlay(s, [["Js"], ["7s"], ["9s"], ["As"]], { bidder: 0, bid: 20, trump: "hearts", turn: 0 });
		s.trickNo = 7;
		s.points = [10, 12];
		s.score = [0, 2];
	});
	for (const [p, c] of [["p0", "Js"], ["p1", "7s"], ["p2", "9s"], ["p3", "As"]]) f.apply({ action: { play: C(c) }, by: p });
	w = v(f);
	check("20 missed (16): the point goes to the other side, who reach 3 and win", w.phase === "over" && w.score[1] === 3 && !w.outcome.made);
	const r = f.result();
	check("the result: the two sides, the winners first", r?.kind === "teams" && JSON.stringify(r.ranking) === '[["p1","p3"],["p0","p2"]]' && r.scores.p1 === 3, JSON.stringify(r));
}

console.log("\nthe facts the arcade's achievements read (seatFacts)");
{
	// Trailing 0–2, a hand won: the deficit is remembered for the side.
	const g = table((s) => {
		inPlay(s, [["Js"], ["7s"], ["9s"], ["As"]], { bidder: 0, bid: 16, trump: "hearts", turn: 0 });
		s.trickNo = 7;
		s.points = [10, 12];
		s.score = [0, 2];
	});
	for (const [p, c] of [["p0", "Js"], ["p1", "7s"], ["p2", "9s"], ["p3", "As"]]) g.apply({ action: { play: C(c) }, by: p });
	check("a side's largest deficit is kept as hands are scored", JSON.stringify(g.snapshot().s.behind) === "[2,0]", JSON.stringify(g.snapshot().s.behind));
	// To 6, having trailed by 2: a comeback; the goal reported too.
	const f = table(
		(s) => {
			inPlay(s, [["Js"], ["7s"], ["9s"], ["As"]], { bidder: 0, bid: 16, trump: "hearts", turn: 0 });
			s.trickNo = 7;
			s.points = [10, 12];
			s.score = [5, 5];
			s.behind = [2, 1];
		},
		{ goal: 6 },
	);
	for (const [p, c] of [["p0", "Js"], ["p1", "7s"], ["p2", "9s"], ["p3", "As"]]) f.apply({ action: { play: C(c) }, by: p });
	const r = f.result();
	check("the result: each player's side's points, the other's, its largest deficit and the goal", JSON.stringify(r?.seatFacts?.p0) === '{"ours":6,"theirs":5,"behind":2,"goal":6}' && r.seatFacts.p1.behind === 1, JSON.stringify(r?.seatFacts));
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

console.log("\nthe bots bid and play sensibly, and finish games");
{
	let finished = 0;
	let refused = 0;
	let bids = 0;
	let made = 0;
	let hands = 0;
	let reveals = 0;
	let sevenths = 0;
	const games = 40;
	for (let seed = 1; seed <= games; seed++) {
		const g = game();
		g.init({ seats: seatsOf(true), seed: seed * 7919, match: 0 });
		g.apply({ action: { start: true, house: { pair: true } }, by: "p0" });
		for (let k = 0; k < 2000 && !g.result(); k++) {
			const w = g.view({ seat: null });
			if (w.phase === "hand-over") {
				hands++;
				if (w.outcome.made) made++;
				g.apply({ action: { next: w.hand }, by: "p0" });
				continue;
			}
			const [who] = g.turn();
			const a = g.bot({ seat: who });
			if (a?.reveal) reveals++;
			if (a?.seventh) sevenths++;
			if (g.apply({ action: a, by: who }) != null) refused++;
		}
		if (g.result()) {
			finished++;
			const h = g.view({ seat: null }).history;
			bids += h.reduce((t, x) => t + x.bid, 0) / h.length;
		}
	}
	check(`${finished} of ${games} games finished`, finished === games);
	check("no bot move was refused", refused === 0, `${refused}`);
	check(`bids average between 16 and 22 (${(bids / finished).toFixed(1)})`, bids / finished >= 16 && bids / finished <= 22);
	check(`bidders make their bid at least 40% of the time (${made}/${hands})`, made / hands >= 0.4);
	check(`the trump gets asked for (${reveals} times)`, reveals > 0);
	check(`bots choose the seventh card sometimes (${sevenths} times)`, sevenths > 0);
	// The seventh card off: the bots never choose it, and still finish.
	let offDone = 0;
	let offSevenths = 0;
	let offRefused = 0;
	for (let seed = 1; seed <= 10; seed++) {
		// One person and three bots deal straight away with the rules last played on this phone.
		const g = game({ last: () => ({ seventh: false }) });
		g.init({ seats: seatsOf(true), seed: seed * 104729, match: 0 });
		if (g.view({ seat: null }).house.seventh !== false) offRefused += 100;
		for (let k = 0; k < 2000 && !g.result(); k++) {
			const w = g.view({ seat: null });
			if (w.phase === "hand-over") {
				g.apply({ action: { next: w.hand }, by: "p0" });
				continue;
			}
			const [who] = g.turn();
			const a = g.bot({ seat: who });
			if (a?.seventh) offSevenths++;
			if (g.apply({ action: a, by: who }) != null) offRefused++;
		}
		if (g.result()) offDone++;
	}
	check(`seventh card off: ${offDone} of 10 bot games finished, none refused, no seventh card`, offDone === 10 && offRefused === 0 && offSevenths === 0, JSON.stringify({ offRefused, offSevenths }));
	// A strong four bids; a weak one passes.
	const strong = table((s) => {
		s.hands[0] = ["Jh", "9h", "Ah", "Js"].map(C);
	}, {}, true);
	const sb = strong.bot({ seat: "p0" });
	check("a strong hand (J 9 A of a suit and a J) bids", sb?.bid === 16, JSON.stringify(sb));
	const weak = table((s) => {
		s.hands[0] = ["7h", "8s", "Qd", "Kc"].map(C);
		s.high = 17;
		s.highBy = 3;
	}, {}, true);
	check("a weak hand passes over 17", weak.bot({ seat: "p0" })?.pass === true);
	const tr = table((s) => {
		s.phase = "trump";
		s.bidder = 0;
		s.turn = 0;
		s.hands[0] = ["Jh", "9h", "7h", "As"].map(C);
	});
	check("the bidder makes trump its long suit, laying aside its lowest card", tr.bot({ seat: "p0" })?.trump === C("7h"));
	// Partner winning on the last card: throw points.
	const pts = table((s) => {
		inPlay(s, [["Kd", "7c"], ["8d", "9c"], ["Jd", "Ac"], ["Ad", "Qd"]], { bidder: 0, bid: 16, trump: "hearts", turn: 3 });
		s.hands[0] = ["7c"].map(C);
		s.trick = [{ seat: 0, card: C("Kd") }, { seat: 1, card: C("Jd") }, { seat: 2, card: C("8d") }];
		s.hands[1] = ["9c"].map(C);
		s.hands[2] = ["Ac"].map(C);
	});
	check("last to play, partner winning: give them the points", pts.bot({ seat: "p3" })?.play === C("Ad"));
	const bidder = table((s) => {
		inPlay(s, [["Ks", "7c"], ["Js", "9c"], ["8s", "Ac"], ["Qh", "Kd"]], { bidder: 3, bid: 16, trump: "hearts", aside: "7h", turn: 3 });
		s.hands[3] = ["Qh", "Kd"].map(C);
		s.trick = [{ seat: 0, card: C("Js") }, { seat: 1, card: C("Ks") }, { seat: 2, card: C("8s") }];
		s.hands[0] = ["7c"].map(C);
		s.hands[1] = ["9c"].map(C);
		s.hands[2] = ["Ac"].map(C);
	});
	check("the bidder who can't follow a trick with points shows its trump", bidder.bot({ seat: "p3" })?.reveal === true);
}

console.log("\nthe bots count the cards, and beat the easy bot");
{
	// Full deals (every card in someone's hand), so the hard bot's search applies.
	const aPos = (st) => {
		inPlay(st, [["7c"], ["9c"], ["Ac"], ["7h", "Kd"]], { bidder: 1, bid: 16, trump: "hearts", turn: 3 });
		st.revealed = true;
		st.trick = [{ seat: 0, card: C("Ks") }, { seat: 1, card: C("8s") }, { seat: 2, card: C("7s") }];
	};
	const cardsAre32 = (hands, extra) => new Set([...hands.flat(), ...extra]).size === 32;
	for (const level of ["medium", "hard"]) {
		// (a) Void, an opponent winning a trick with no points, the trump shown: ruff with the lowest trump.
		// (A position with too few cards for the search to deal, so this is the rules of thumb alone.)
		const a = table(aPos, {}, true, level);
		const pa = a.bot({ seat: "p3" });
		check(`${level}: void, an opponent winning a trick with no points, the trump shown: ruffs with the lowest trump`, pa?.play === C("7h"), JSON.stringify(pa));

		// (b) The bidder with the J and 9 of the trump leads them (the J first).
		const bHands = [["Jh", "9h", "Ah", "10h", "Ks", "Qs", "8d"], ["Js", "As", "8s", "Qh", "Jd", "Ad", "9c", "Kc"], ["9s", "10s", "7s", "Kh", "8h", "9d", "Qd", "Jc"], ["Ac", "10d", "Kd", "7d", "10c", "Qc", "8c", "7c"]];
		const b = table(
			(st) => {
				inPlay(st, bHands, { bidder: 0, bid: 20, trump: "hearts", aside: "7h", turn: 0 });
			},
			{},
			true,
			level,
		);
		check(`${level}: the pack in the test is whole (b)`, cardsAre32(bHands, ["7h"]));
		const pb = b.bot({ seat: "p0" });
		check(`${level}: the bidder with J and 9 of the trump leads the J`, pb?.play === C("Jh"), JSON.stringify(pb));

		// (c) Void, the bidding side winning a trick with points, the trump hidden: ask for it.
		const cHands = [["Jh", "Kh", "Js", "9d", "Ad", "Jc"], ["Ks", "Qs", "8s", "9h", "7h", "Ac", "Kc", "Qc"], ["9s", "As", "10s", "Ah", "10h", "Qh", "Kd", "Qd"], ["7s", "10d", "8d", "7d", "9c", "10c", "8c", "7c"]];
		const c = table(
			(st) => {
				inPlay(st, cHands, { bidder: 0, bid: 18, trump: "hearts", aside: "8h", turn: 1 });
				st.trick = [{ seat: 0, card: C("Jd") }];
			},
			{},
			true,
			level,
		);
		check(`${level}: the pack in the test is whole (c)`, cardsAre32(cHands, ["Jd", "8h"]));
		const pc = c.bot({ seat: "p1" });
		check(`${level}: void, opponents winning a trick with points, the trump hidden: asks for it`, pc?.reveal === true, JSON.stringify(pc));
	}
	// Played out, the counting bots finish every hand without a move refused.
	let refused = 0;
	for (const level of ["medium", "hard"]) {
		for (let seed = 1; seed <= 6; seed++) {
			const g = game({ level });
			g.init({ seats: seatsOf(true), seed: seed * 6007, match: 0 });
			for (let k = 0; k < 2000 && !g.result(); k++) {
				const w = g.view({ seat: null });
				if (w.phase === "hand-over") {
					g.apply({ action: { next: w.hand }, by: "p0" });
					continue;
				}
				const [who] = g.turn();
				if (g.apply({ action: g.bot({ seat: who }), by: who }) != null) refused++;
			}
			if (!g.result()) refused += 1000;
		}
	}
	check("medium and hard bot games finish with no refused move", refused === 0, `${refused}`);
	// The level: medium unless told; the platform's opts.botLevel picks it for the match.
	const levelMove = (level, opts) => table(aPos, {}, true, level, opts).bot({ seat: "p3" })?.play;
	check("no level given is medium (it ruffs the empty trick like an explicit medium)", levelMove(undefined) === C("7h") && levelMove("medium") === C("7h"));
	check("opts.botLevel \"easy\" makes the bots easy (it does not ruff an empty trick)", levelMove(undefined, { botLevel: "easy" }) !== C("7h") && levelMove("hard", { botLevel: "easy" }) !== C("7h"));
	check("an unknown or missing opts.botLevel leaves the level as made", levelMove(undefined, { botLevel: "nonsense" }) === C("7h") && levelMove("easy", {}) !== C("7h") && levelMove("easy", { botLevel: "hard" }) === C("7h"));
	// The level is in the state: an heir restoring a snapshot plays at the level the host chose.
	{
		const h = game({ level: "hard" });
		h.init({ seats: seatsOf(true), seed: 5, match: 0, first: "p0" });
		const snap = JSON.parse(JSON.stringify(h.snapshot()));
		const heir = game(); // would be medium if the level were not saved
		heir.restore({ snapshot: snap });
		check("a restored snapshot keeps the level (hard stays hard)", heir.snapshot().s.level === "hard");
		{
			const rematch = (opts) => {
				const r = game();
				r.restore({ snapshot: JSON.parse(JSON.stringify(h.snapshot())) });
				r.init({ seats: seatsOf(true), seed: 6, match: 1, first: "p1", opts });
				return r.snapshot().s.level;
			};
			check("a rematch init after restore keeps the level (hard stays hard)", rematch(undefined) === "hard" && rematch({ botLevel: "nonsense" }) === "hard");
			check("a valid opts.botLevel still overrides the restored level on a rematch", rematch({ botLevel: "easy" }) === "easy");
		}
		const o = game();
		o.init({ seats: seatsOf(true), seed: 5, match: 0, first: "p0", opts: { botLevel: "easy" } });
		check("opts.botLevel is kept in the state too", o.snapshot().s.level === "easy");
		const g = table(aPos, {}, true, "easy");
		const old = JSON.parse(JSON.stringify(g.snapshot()));
		delete old.s.level;
		const o2 = game({ level: "easy" });
		o2.restore({ snapshot: old });
		check("an old snapshot with no level plays medium (it ruffs the empty trick)", o2.bot({ seat: "p3" })?.play === C("7h"));
	}
	// A finished game is never level (one side scores a hand), so there is no draw to rank.
	{
		let level = 0;
		for (let seed = 1; seed <= 12; seed++) {
			const g = game({ level: "easy" });
			g.init({ seats: seatsOf(true), seed: seed * 313, match: 0 });
			for (let k = 0; k < 2000 && !g.result(); k++) {
				const w = g.view({ seat: null });
				if (w.phase === "hand-over") {
					g.apply({ action: { next: w.hand }, by: "p0" });
					continue;
				}
				const [who] = g.turn();
				g.apply({ action: g.bot({ seat: who }), by: who });
			}
			const sc = g.view({ seat: null }).score;
			if (sc[0] === sc[1]) level++;
		}
		check("no game ends level on game points", level === 0);
		const tie = game();
		tie.init({ seats: seatsOf(true), seed: 3, match: 0 });
		const snap = tie.snapshot();
		snap.s.phase = "over";
		snap.s.score = [3, 3];
		tie.restore({ snapshot: snap });
		check("…and were one reached, it would be a draw (one ranking slot), not a win for the second side", tie.result()?.ranking.length === 1 && tie.result().ranking[0].length === 4);
	}
	// The strength benchmark (twenty-nine/bench-twenty-nine.mjs: a level against the easy bot, seats swapped).
	// Over thousands of hands: medium ~58%, hard ~62%; 400 hands wobble by a couple of points, so these leave a margin.
	const rm = bench(400, "medium");
	check(`the medium bot takes over 51% of the game points against the easy one (${(rm.win * 100).toFixed(1)}% of 400 hands)`, rm.win > 0.51 && rm.refused === 0 && rm.stuck === 0, JSON.stringify(rm));
	const r = bench(400, "hard");
	check(`the hard bot takes over 54% of the game points against the easy one (${(r.win * 100).toFixed(1)}% of 400 hands)`, r.win > 0.54 && r.refused === 0 && r.stuck === 0, JSON.stringify(r));
}

console.log("\nbots left on turn by their own move, and seats that leave");
{
	const g = game();
	g.init({ seats: seatsOf(true), seed: 3, match: 0, first: "p1" });
	g.apply({ action: { start: true }, by: "p0" });
	// A bot that wins a trick leads the next at once (the platform asks a bot once per turn).
	const snap = g.snapshot();
	inPlay(snap.s, [["8c"], ["9c"], ["10c"], ["Jd", "Ac"]], { bidder: 0, bid: 16, trump: "hearts", turn: 3 });
	snap.s.trick = [{ seat: 0, card: C("Kd") }, { seat: 1, card: C("7d") }, { seat: 2, card: C("8d") }];
	g.restore({ snapshot: snap });
	g.apply({ action: g.bot({ seat: "p3" }), by: "p3" });
	let w = v(g);
	check("a bot that takes a trick with the last card has led the next at once", w.lastTrick?.winner === 3 && w.trick.length === 1 && w.trick[0].seat === 3 && w.turn === 0, JSON.stringify({ last: w.lastTrick, trick: w.trick, turn: w.turn }));
	const h = game();
	h.init({ seats: seatsOf(), seed: 8, match: 0, first: "p0" });
	h.apply({ action: { start: true }, by: "p0" });
	h.leave({ seat: "p1" });
	h.apply({ action: { bid: 16 }, by: "p0" });
	w = v(h);
	check("a seat that left plays itself: it bid or passed on its own", w.bids.length === 2 && w.bids[1].seat === 1 && w.turn === 2);
	check("SKIP TURN makes the move for them", h.skip({ seat: "p2" }) === true && v(h).bids.length >= 3);
}

console.log("\nthe rules: only the first time");
{
	// Lokesh, 2026-11-23 ("only the first time", as Ludo).
	let g = game();
	g.init({ seats: seatsOf(true), seed: 1, match: 0, first: "p0" });
	let w = v(g);
	check("one person and three bots, nothing kept: straight into the bidding, pair on, three hands", w.phase === "bid" && w.house.pair === true && w.house.goal === 3 && w.counts.every((n) => n === 4));
	g = game({ last: () => ({ pair: false, goal: 6 }) });
	g.init({ seats: seatsOf(true), seed: 1, match: 0 });
	check("…with the rules last played on this device", v(g).phase === "bid" && v(g).house.pair === false && v(g).house.goal === 6);
	for (const [label, kept, want] of [
		["junk", 42, { pair: true, goal: 3 }],
		["a goal not offered", { pair: false, goal: 4 }, { pair: false, goal: 3 }],
		["wrong types", { pair: "no", goal: "6" }, { pair: true, goal: 3 }],
	]) {
		const k = game({ last: () => kept });
		k.init({ seats: seatsOf(true), seed: 1, match: 0 });
		check(`kept rules that are ${label}: the defaults where they are wrong`, v(k).phase === "bid" && v(k).house.pair === want.pair && v(k).house.goal === want.goal, JSON.stringify(v(k).house));
	}
	const broken = game({
		last: () => {
			throw new Error("gone");
		},
	});
	broken.init({ seats: seatsOf(true), seed: 1, match: 0 });
	check("kept rules that cannot be read: the defaults", v(broken).phase === "bid" && v(broken).house.goal === 3);
	g = game({ last: () => ({ goal: 1 }) });
	g.init({ seats: seatsOf(), seed: 1, match: 0, first: "p0" });
	check("four people, a first game: the setup, the last rules picked", v(g).phase === "setup" && v(g).house.goal === 1);
	const three = game();
	three.init({ seats: seatsOf(true).slice(0, 3), seed: 1, match: 0 });
	check("not four seats: the setup (it cannot deal)", v(three).phase === "setup");
	g.apply({ action: { start: true }, by: "p0" });
	check("setNext is refused while playing", g.setNext({ goal: 6 }) === "only once the game is over");
	const snap = g.snapshot();
	inPlay(snap.s, [["Js"], ["7s"], ["9s"], ["As"]], { bidder: 0, bid: 16, trump: "hearts", turn: 0 });
	snap.s.trickNo = 7;
	snap.s.points = [10, 12];
	g.restore({ snapshot: snap });
	for (const [p, c] of [["p0", "Js"], ["p1", "7s"], ["p2", "9s"], ["p3", "As"]]) g.apply({ action: { play: C(c) }, by: p });
	check("(the game is over: one hand to win)", v(g).phase === "over");
	check("at the end, the next game is this one's rules", g.nextGame().house.goal === 1 && g.nextGame().house.pair === true);
	check("setNext refuses a target not offered, and an unknown rule", g.setNext({ goal: 4 }) === "no such rule" && g.setNext({ trumps: 2 }) === "no such rule" && g.setNext({ pair: 1 }) === "no such rule");
	check("setNext (CHANGE at the end) takes the target and the pair", g.setNext({ goal: 6 }) == null && g.setNext({ pair: false }) == null && g.nextGame().house.goal === 6 && !g.nextGame().house.pair);
	g.init({ seats: seatsOf(), seed: 2, match: 1, first: "p1" });
	w = v(g);
	check("PLAY AGAIN: straight into the bidding with the rules picked at the end (four people too)", w.phase === "bid" && w.house.goal === 6 && w.house.pair === false && w.turn === 1);
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(g.snapshot())) });
	heir.init({ seats: seatsOf(), seed: 3, match: 2, first: "p2" });
	check("an heir's PLAY AGAIN keeps them too", v(heir).phase === "bid" && v(heir).house.goal === 6 && v(heir).house.pair === false);
}

console.log("\nwho deals goes round");
{
	const g = game();
	const seats = seatsOf();
	const starts = [];
	for (const [k, first] of ["p2", "p3", "p0"].entries()) {
		g.init({ seats, seed: 5, match: k, first });
		g.apply({ action: { start: true }, by: "p0" });
		starts.push(v(g).turn);
	}
	check("`first` bids first each game, the dealer before them", JSON.stringify(starts) === "[2,3,0]");
	const old = game();
	old.init({ seats, seed: 9, match: 0 });
	const d0 = v(old).dealer;
	old.init({ seats, seed: 9, match: 1 });
	const d1 = v(old).dealer;
	check("without `first` (an older shell): the next seat deals first each PLAY AGAIN", d1 === (d0 + 1) % 4, JSON.stringify([d0, d1]));
	const h = game();
	h.init({ seats, seed: 5, match: 0, first: "p1" });
	h.apply({ action: { house: { goal: 6 } }, by: "p0" });
	h.apply({ action: { start: true }, by: "p0" });
	h.init({ seats, seed: 5, match: 1, first: "p2" });
	check("PLAY AGAIN keeps the host's rules", v(h).house.goal === 6 && v(h).phase === "bid");
}

console.log("\nhandover mid-hand");
{
	const g = game();
	g.init({ seats: seatsOf(true), seed: 77, match: 0, first: "p2" });
	g.apply({ action: { start: true }, by: "p0" });
	for (let k = 0; k < 12; k++) {
		const [who] = g.turn();
		g.apply({ action: g.bot({ seat: who }), by: who });
	}
	const heir = game();
	heir.restore({ snapshot: JSON.parse(JSON.stringify(g.snapshot())) });
	check("the heir's views equal the host's, the hidden trump included", ["p0", "p1", "p2", "p3", null].every((seat) => JSON.stringify(heir.view({ seat })) === JSON.stringify(g.view({ seat }))) && heir.view({ seat: "p1" }).phase === "play");
	for (let k = 0; k < 2000 && !heir.result(); k++) {
		const w = heir.view({ seat: null });
		if (w.phase === "hand-over") {
			heir.apply({ action: { next: w.hand }, by: "p0" });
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
	const src = readFileSync(new URL("./twenty-nine.js", import.meta.url), "utf8");
	const at = src.indexOf("style.textContent = `");
	const css = src.slice(at, src.indexOf("`;", at)).replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "");
	const see = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel, body]) => /face|card|slot|tile/.test(sel) && /(^|[;\s{])opacity\s*:\s*(?!1\b)/.test(body)).map(([, sel]) => sel.trim());
	check("no card is see-through at rest (dimmed by a filter or a tint instead)", css.length > 1000 && !see.length, see.join(" | "));
}

console.log(failures ? `\n${failures} failing` : "\nall passing");
process.exit(failures ? 1 : 0);
