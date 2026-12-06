#!/usr/bin/env node
/**
 * shared/sync.mjs — copy shared/cards.js into each card game that drags cards.
 *
 *   node shared/sync.mjs           write the copies
 *   node shared/sync.mjs --check   exit 1 if any copy differs from shared/cards.js
 *
 * The arcade copies only a game's own folder, so a game cannot load
 * ../shared/cards.js: each carries a copy, checked in, with a first line
 * saying where it comes from. Edit shared/cards.js, then run this. A game
 * listed here whose folder is not in this checkout (a branch without it) is
 * skipped.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const GAMES = ["twenty-nine", "glowdown", "bridge", "rummy"];
const HEADER = "// generated from shared/cards.js — edit there, then: node shared/sync.mjs\n";

const source = HEADER + readFileSync(new URL("./cards.js", import.meta.url), "utf8");
const check = process.argv.includes("--check");
let drift = 0;
let copies = 0;
for (const game of GAMES) {
	if (!existsSync(new URL(`../${game}/`, import.meta.url))) continue;
	copies++;
	const file = new URL(`../${game}/cards.js`, import.meta.url);
	let now = null;
	try {
		now = readFileSync(file, "utf8");
	} catch {}
	if (now === source) continue;
	if (check) {
		console.error(`${game}/cards.js ${now == null ? "is missing" : "differs from shared/cards.js"} — run: node shared/sync.mjs`);
		drift++;
	} else {
		writeFileSync(file, source);
		console.log(`wrote ${game}/cards.js`);
	}
}
if (check) {
	if (drift) process.exit(1);
	console.log(`cards.js: ${copies} cop${copies === 1 ? "y matches" : "ies match"} shared/cards.js`);
}
