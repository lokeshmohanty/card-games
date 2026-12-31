#!/usr/bin/env node
/**
 * bench-rummy.mjs — how much better a bot level plays than another.
 *
 *   node rummy/bench-rummy.mjs [deals] [level] [versus]    (200, "hard", "easy")
 *
 * One-deal games of four bots: `level` in two seats, `versus` in the other two
 * (alternating round the table), the two swapped every game. Prints each side's
 * mean count a deal (lower is better) and how often `level` went out first.
 */
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("./rummy-rules.js", import.meta.url), "utf8"))();
const { game } = globalThis.rummyRules;

export function bench(deals = 200, level = "hard", versus = "easy") {
	const seats = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, bot: true }));
	let ours = 0;
	let theirs = 0;
	let wins = 0;
	let played = 0;
	let refused = 0;
	let stuck = 0;
	const ms = [];
	for (let n = 0; n < deals; n++) {
		const mine = n % 2;
		const g = game({ level: [0, 1, 2, 3].map((i) => (i % 2 === mine ? level : versus)) });
		g.init({ seats, seed: 9000 + n * 7919, match: 0, first: `p${n % 4}` });
		g.apply({ action: { house: { mode: "points" }, start: true }, by: "p0" });
		for (let k = 0; k < 1500 && !g.result(); k++) {
			const [who] = g.turn();
			if (!who) break;
			const t0 = performance.now();
			const a = g.bot({ seat: who });
			ms.push(performance.now() - t0);
			if (g.apply({ action: a, by: who }) != null) refused++;
		}
		const w = g.view({ seat: null });
		if (!g.result()) {
			stuck++;
			continue;
		}
		const pts = w.outcome.points;
		for (let i = 0; i < 4; i++) if (i % 2 === mine) ours += pts[i];
		else theirs += pts[i];
		if (w.outcome.winner >= 0 && w.outcome.winner % 2 === mine) wins++;
		played++;
	}
	ms.sort((a, b) => a - b);
	const q = (p) => ms[Math.floor(p * (ms.length - 1))] ?? 0;
	return { deals, played, level, versus, ours: ours / (2 * Math.max(1, played)), theirs: theirs / (2 * Math.max(1, played)), wins, refused, stuck, moves: ms.length, median: q(0.5), p95: q(0.95), max: q(1) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const r = bench(Number(process.argv[2]) || 200, process.argv[3] || "hard", process.argv[4] || "easy");
	console.log(`${r.level} vs ${r.versus} over ${r.deals} deals: mean count ${r.ours.toFixed(1)} against ${r.theirs.toFixed(1)}, went out first ${r.wins}/${r.played}; refused ${r.refused}, stuck ${r.stuck}`);
	console.log(`  bot move time: median ${r.median.toFixed(2)} ms, p95 ${r.p95.toFixed(1)}, max ${r.max.toFixed(1)} (${r.moves} moves)`);
}
