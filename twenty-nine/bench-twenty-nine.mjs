#!/usr/bin/env node
/**
 * bench-twenty-nine.mjs — how much better the counting bots (medium, hard) play than the easy one (or than each other).
 *
 *   node twenty-nine/bench-twenty-nine.mjs [hands] [level] [versus]    (400 hands, "hard", "easy")
 *
 * Bot-only one-hand games: `level` on one partnership, "easy" on the other,
 * the two swapped every hand and the deal moving round to cancel seat bias.
 * Prints the share of game points (a hand is one) and the bids made.
 */
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("./twenty-nine-rules.js", import.meta.url), "utf8"))();
const { game } = globalThis.twentyNineRules;

/** `hands` hands of `level` against easy: { win: share of game points, … }. */
export function bench(hands = 400, level = "hard", versus = "easy") {
	const seats = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, bot: true }));
	let points = 0;
	let refused = 0;
	let stuck = 0;
	const bids = { us: [0, 0], them: [0, 0] }; // [made, bid]
	for (let n = 0; n < hands; n++) {
		const mine = n % 2; // the side playing `level`
		const g = game({ level: [0, 1, 2, 3].map((i) => (i % 2 === mine ? level : versus)) });
		g.init({ seats, seed: 1000 + n * 7919, match: 0, first: `p${n % 4}` });
		g.apply({ action: { house: { goal: 1 }, start: true }, by: "p0" });
		for (let k = 0; k < 200 && !g.result(); k++) {
			const [who] = g.turn();
			if (!who) break;
			if (g.apply({ action: g.bot({ seat: who }), by: who }) != null) refused++;
		}
		const w = g.view({ seat: null });
		if (!g.result()) {
			stuck++;
			continue;
		}
		if (w.outcome.to === mine) points++;
		const b = bids[w.outcome.side === mine ? "us" : "them"];
		b[1]++;
		if (w.outcome.made) b[0]++;
	}
	return { hands, level, versus, win: points / hands, points, refused, stuck, bids };
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const r = bench(Number(process.argv[2]) || 400, process.argv[3] || "hard", process.argv[4] || "easy");
	console.log(`${r.level} vs ${r.versus} over ${r.hands} hands: ${(r.win * 100).toFixed(1)}% of game points (${r.points}/${r.hands}); refused ${r.refused}, stuck ${r.stuck}`);
	console.log(`  ${r.level} bidding: made ${r.bids.us[0]}/${r.bids.us[1]}; ${r.versus} bidding: made ${r.bids.them[0]}/${r.bids.them[1]}`);
}
