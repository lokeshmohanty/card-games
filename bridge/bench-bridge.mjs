#!/usr/bin/env node
/**
 * bench-bridge.mjs — how much better a bot level plays than another.
 *
 *   node bridge/bench-bridge.mjs [chicagos] [level] [versus]    (20, "hard", "easy")
 *
 * Bot-only Chicagos (four deals each): `level` on one partnership, `versus`
 * on the other, the sides swapped every game and the dealer rotated. Prints
 * the mean score per deal in `level`'s favour and how many Chicagos it won.
 */
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("./bridge-rules.js", import.meta.url), "utf8"))();
const { game } = globalThis.bridgeRules;

export function bench(chicagos = 20, level = "hard", versus = "easy") {
	const seats = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, bot: true }));
	let diff = 0;
	let wins = 0;
	let deals = 0;
	let refused = 0;
	let stuck = 0;
	const ms = [];
	for (let n = 0; n < chicagos; n++) {
		const mine = n % 2; // the side playing `level`
		const g = game({ level: [0, 1, 2, 3].map((i) => (i % 2 === mine ? level : versus)) });
		g.init({ seats, seed: 4000 + n * 7919, match: 0, first: `p${n % 4}` });
		g.apply({ action: { house: { rounds: 1 }, start: true }, by: "p0" });
		for (let k = 0; k < 400 && !g.result(); k++) {
			const w = g.view({ seat: null });
			if (w.phase === "deal-over") {
				g.apply({ action: { next: w.hand }, by: "p0" });
				continue;
			}
			const [who] = g.turn();
			if (!who) break;
			const t0 = performance.now();
			const a = g.bot({ seat: who });
			ms.push(performance.now() - t0);
			if (g.apply({ action: a, by: who }) != null) refused++;
		}
		if (!g.result()) {
			stuck++;
			continue;
		}
		const sc = g.view({ seat: null }).score;
		diff += sc[mine] - sc[1 - mine];
		if (sc[mine] > sc[1 - mine]) wins++;
		deals += 4;
	}
	ms.sort((a, b) => a - b);
	const q = (p) => ms[Math.floor(p * (ms.length - 1))] ?? 0;
	return { chicagos, level, versus, perDeal: diff / Math.max(1, deals), wins, refused, stuck, moves: ms.length, median: q(0.5), p95: q(0.95), max: q(1) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const r = bench(Number(process.argv[2]) || 20, process.argv[3] || "hard", process.argv[4] || "easy");
	console.log(`${r.level} vs ${r.versus} over ${r.chicagos} Chicagos: ${r.perDeal.toFixed(0)} points a deal, won ${r.wins}/${r.chicagos}; refused ${r.refused}, stuck ${r.stuck}`);
	console.log(`  bot move time: median ${r.median.toFixed(2)} ms, p95 ${r.p95.toFixed(1)}, max ${r.max.toFixed(1)} (${r.moves} moves)`);
}
