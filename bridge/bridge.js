// bridge/bridge.js — Bridge, scored as Chicago. An SDK v2 managed game.
//
// The rules are bridge-rules.js `game()`: the platform runs them on the host,
// sends each phone its view (its own hand, the dummy once the opening lead is
// down), plays the bot seats, shows the turn-wait banner, reports the result,
// draws the end card with PLAY AGAIN and hands the game to the heir if the
// host leaves. This file is the table.
//
// ## The table
//
// You sit at the bottom, your partner at the top, the other side left and
// right, in the order play goes round. Each seat says its name, its compass
// point, whether it dealt and whether its side is vulnerable.
//
// In the auction the middle of the table is the auction itself, a grid of
// four columns N E S W (each headed by its player), and under it the bidding
// box: a level 1–7, then a strain ♣ ♦ ♥ ♠ NT, or PASS, X (double), XX
// (redouble). Calls that are not allowed are greyed out.
//
// In the play the middle is the trick. The dummy, once it is down, lies face
// up across the top of the table, saying whose it is and who plays it. When
// you are the declarer, the hand you are playing from now — yours or the
// dummy's — is outlined, and the status says which.
//
// The cards are drawn here in markup and SVG from the theme, as in 29: the
// suits' shapes, hearts and diamonds in the theme's first player colour,
// spades and clubs in ink, and a hand sorted ♠ ♥ ♣ ♦ so the colours
// alternate.
//
// Picking cards up (cards.js, a copy of shared/cards.js; Lokesh, 2026-12-06):
// drag a card along your hand to put it where you like, or onto the trick to
// play it; as the declarer, drag the dummy's card onto the trick on the
// dummy's turn. A tap still plays. Your order is this phone's own, kept for
// the deal; cards it has not placed go in by suit.
//
// The table at a glance, as in 29 (Lokesh, 2026-12-07): the trick on a felt
// (`cd-felt`), each played card edged in its player's colour, the winner
// glowing before the sweep to its taker; a ring round the seat whose turn it
// is; a round D on the dealer, the contract as a chip on the declarer and
// large at the top left, DUMMY on the dummy, a VUL badge for each vulnerable
// side; other seats' cards as a back (`cd-back`) and a count. The hand and
// the dummy are fanned (`cardDrag.fan`), what does not play now sitting
// lower, and a tap on such a card says why from this phone's view. SORT and
// LAST TRICK sit in the table's bottom corners in the play.
//
// The rules (how many Chicagos) are asked only before the first game
// (Lokesh, 2026-11-23, as Ludo and 29): PLAY AGAIN deals straight away with
// them; at the end the host's phone says "Next game: … · CHANGE"; and they
// are kept on the host's phone ("house" in the game's storage), so a one-tap
// start with bots deals with them straight away.

const BR = bridgeRules;
// The host's last rules, from this phone's storage (cleaned by the rules).
let lastHouse = null;
arcade.init.then((m) => {
	const h = m?.storage?.house;
	if (h && typeof h === "object") lastHouse = h;
});
const rules = BR.game({ isHost: (id) => id === arcade.party?.host, last: () => lastHouse });
arcade.managed(rules);

const style = document.createElement("style");
style.textContent = `
	.g-stage { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; gap: 5px;
		padding: calc(env(safe-area-inset-top) + 56px) max(8px, env(safe-area-inset-right))
			max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left)); box-sizing: border-box; overflow: hidden; }
	.br-status { font-family: var(--font-display); font-size: clamp(0.95rem, 3.6vw, 1.2rem); color: var(--accent); text-shadow: 0 0 8px var(--glow);
		text-align: center; line-height: 1.25; min-height: 1.3em; flex: none; }
	.br-status small { display: block; font-family: var(--font-body); font-size: 0.8rem; color: var(--ink-2); text-shadow: none; }
	.br-board { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 12px; font-size: 0.8rem; color: var(--ink-2); max-width: 640px; flex: none; }
	.br-board b { color: var(--ink); font-family: var(--font-mono); }
	.br-board .vul { display: inline-block; margin-left: 3px; padding: 2px 7px; border-radius: 999px; background: var(--accent-2); color: var(--on-accent-2); font: 700 0.75rem/1.35 var(--font-mono); }
	.br-mid { flex: 1 1 auto; min-height: 0; width: 100%; max-width: 640px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; }
	.br-table { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; justify-items: center; gap: 4px; width: 100%; max-width: 520px; }
	.br-seat { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 3px 6px; border-radius: 10px; border: 1px solid var(--rule);
		background: var(--surface); font-size: 0.75rem; color: var(--ink-2); max-width: 100%; box-sizing: border-box; min-width: 0; }
	.br-seat .nm { display: inline-flex; align-items: center; gap: 4px; color: var(--ink); font-weight: 600; max-width: 100%; font-size: 0.8rem; }
	.br-seat .nm span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 6.5em; }
	.br-seat .nm svg { width: 16px; height: 16px; flex: none; }
	.br-seat .tags { display: flex; gap: 3px; flex-wrap: wrap; justify-content: center; }
	/* A number in a box has room round it (Lokesh, 2026-12-08: "increase the padding for the numbers and the box around it"): centred, never squeezed. */
	.br-tag { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; box-sizing: border-box; font-family: var(--font-mono); font-size: 0.75rem;
		padding: 3px 7px; border-radius: 5px; border: 1px solid var(--rule); color: var(--ink-2); line-height: 1.2; font-variant-numeric: tabular-nums; }
	.br-tag.vul { border-color: var(--accent-2); background: var(--accent-2); color: var(--on-accent-2); font-weight: 700; border-radius: 999px; }
	.br-tag.role { border-color: var(--accent); color: var(--ink); border-radius: 999px; font-weight: 700; }
	.br-tag.contract { border-color: var(--accent-2); background: var(--accent-2); color: var(--on-accent-2); font-weight: 700; border-radius: 999px; padding: 3px 9px; }
	.br-tag.n { gap: 4px; }
	.br-mini.cd-back { display: inline-block; width: 10px; height: 14px; border-width: 1px; border-radius: 2px; box-shadow: none; box-sizing: border-box; flex: none; }
	/* Whose turn: a ring round the seat, breathing out (still under reduced motion). */
	.br-seat.on { border: 2px solid var(--accent); box-shadow: 0 0 0 3px color-mix(in oklch, var(--accent) 35%, transparent), 0 0 14px var(--glow); padding: 2px 5px; }
	.br-seat.on::after, .br-dummy.turn::after { content: ""; position: absolute; inset: -7px; border-radius: 15px; border: 2px solid var(--accent); pointer-events: none; animation: br-ring 1.4s ease-out infinite; }
	@keyframes br-ring { from { opacity: 0.9; transform: scale(0.97); } to { opacity: 0; transform: scale(1.1); } }
	.br-seat.on .nm::before { content: "▸"; color: var(--accent); }
	.br-seat.gone { opacity: 0.6; }
	/* The dealer's button, as on a poker table. */
	.br-d { position: absolute; left: -8px; top: -8px; width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; border: 2px solid var(--ink);
		background: var(--surface); color: var(--ink); font: 800 12px/16px var(--font-display); text-align: center; box-shadow: 0 1px 3px var(--scrim); z-index: 1; }
	.br-auction .hd .br-d { position: static; display: inline-block; vertical-align: middle; margin-left: 3px; box-shadow: none; }
	.br-trick { position: relative; width: var(--tw); height: var(--th); --pad: 4px; }
	.br-trick[role="button"] { cursor: pointer; }
	.br-trick:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
	.br-slot { position: absolute; width: var(--cw); height: var(--ch); }
	.br-slot.s0 { left: calc(50% - var(--cw) / 2); bottom: var(--pad); }
	.br-slot.s2 { left: calc(50% - var(--cw) / 2); top: var(--pad); }
	.br-slot.s1 { left: var(--pad); top: calc(50% - var(--ch) / 2); }
	.br-slot.s3 { right: var(--pad); top: calc(50% - var(--ch) / 2); }
	/* A played card carries its player's colour as its edge. */
	/* No pop of its own: a card comes in flying from its player (cardDrag.arrive), and the others already down stay still. */
	.br-slot .br-face { width: 100%; height: 100%; border: 2.5px solid var(--seat, var(--rule)); }
	.br-slot.win .br-face { box-shadow: 0 0 0 3px var(--accent), 0 0 16px var(--glow); }
	.br-trick.held .br-slot.win .br-face { animation: br-win 0.45s ease-in-out 3 alternate; }
	@keyframes br-win { from { box-shadow: 0 0 0 2px var(--accent), 0 0 6px var(--glow); transform: none; } to { box-shadow: 0 0 0 4px var(--accent), 0 0 26px 6px var(--glow); transform: scale(1.07); } }
	@media (prefers-reduced-motion: reduce) { .br-trick.held .br-slot.win .br-face, .br-seat.on::after, .br-dummy.turn::after { animation: none; } }
	.br-trick.peek .br-slot { filter: saturate(0.7) brightness(0.93); }
	/* The corners of the table: the contract (top left), SORT and LAST TRICK (bottom). */
	.br-con { display: flex; align-items: center; gap: 5px; padding: 3px 7px; min-height: 44px; max-width: 100%; box-sizing: border-box; border-radius: 10px;
		border: 1px solid var(--accent-2); background: var(--surface); color: var(--ink-2); font: 700 0.75rem/1.1 var(--font-display); }
	.br-con .big { display: inline-flex; align-items: center; gap: 1px; font: 800 1.35rem var(--font-display); color: var(--ink); }
	.br-con .big svg { width: 24px; height: 24px; }
	.br-tool { min-width: 44px; min-height: 44px; max-width: 100%; padding: 2px 8px; border-radius: 10px; border: 2px solid var(--rule); background: var(--surface);
		color: var(--ink); font: 700 0.75rem/1.15 var(--font-display); cursor: pointer; box-sizing: border-box; }
	.br-tool[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
	.br-took { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: 0.8rem; color: var(--ink); background: var(--surface);
		border: 1px solid var(--accent); border-radius: 8px; padding: 3px 8px; white-space: nowrap; z-index: 2; font-variant-numeric: tabular-nums; }
	/* The auction: four columns, N E S W, each headed by its player. */
	.br-auction { display: grid; grid-template-columns: repeat(4, minmax(60px, 1fr)); width: 100%; max-width: 360px; border: 1px solid var(--rule); border-radius: 10px;
		background: var(--surface); overflow: hidden; font-size: 0.85rem; }
	.br-auction .hd { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 3px 2px; background: var(--surface-2); border-bottom: 1px solid var(--rule);
		min-width: 0; font-size: 0.75rem; color: var(--ink-2); }
	.br-auction .hd b { font: 700 0.85rem var(--font-display); color: var(--ink); }
	.br-auction .hd span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.br-auction .hd.vul b { color: var(--accent-2); }
	.br-auction .hd.on { box-shadow: inset 0 0 0 2px var(--accent), inset 0 -4px 0 var(--accent); background: color-mix(in oklch, var(--accent) 14%, var(--surface-2)); }
	.br-auction .c { text-align: center; padding: 2px 0; font: 600 0.9rem var(--font-mono); color: var(--ink); min-height: 1.3em; }
	.br-auction .c.pass { color: var(--ink-2); font-weight: 400; font-size: 0.8rem; }
	.br-auction .c.dbl { color: var(--accent-2); }
	.br-auction .c.ask { color: var(--accent); }
	.br-red { color: var(--p1); }
	/* The bidding box. */
	.br-box { display: flex; flex-direction: column; gap: 5px; align-items: center; width: 100%; }
	.br-row { display: flex; gap: 4px; justify-content: center; flex-wrap: nowrap; }
	.br-btn { min-width: 44px; min-height: 44px; padding: 0 10px; border-radius: 10px; border: 2px solid var(--accent); background: var(--surface);
		color: var(--ink); font: 700 0.9rem var(--font-display); cursor: pointer; }
	.br-btn.go { background: var(--accent-2); border-color: var(--accent-2); color: var(--on-accent-2); }
	.br-btn:disabled { opacity: 0.35; cursor: default; border-color: var(--rule); }
	.br-btn[aria-pressed="true"] { background: var(--accent); color: var(--on-accent); }
	.br-lv { width: 44px; padding: 0; font-family: var(--font-mono); font-size: 1rem; }
	.br-st { width: 56px; padding: 0; font-size: 1rem; display: inline-flex; align-items: center; justify-content: center; gap: 2px; }
	.br-st svg { width: 18px; height: 18px; }
	.br-said { font-size: 0.8rem; color: var(--ink-2); text-align: center; min-height: 1.25em; max-width: 520px; flex: none; }
	.br-said.why { color: var(--ink); font-weight: 700; animation: br-why 0.3s ease-out; }
	@keyframes br-why { from { transform: scale(1.08); } }
	@media (prefers-reduced-motion: reduce) { .br-said.why { animation: none; } }
	.br-bar { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; align-items: center; max-width: 520px; flex: none; }
	.br-bar:empty { display: none; }
	/* The dummy, face up across the top. */
	.br-dummy { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; width: 100%; flex: none; border-radius: 12px; border: 1px solid transparent; padding: 2px 0 8px; box-sizing: border-box; }
	.br-dummy[hidden] { display: none; }
	.br-dummy.live { border-color: var(--accent); box-shadow: 0 0 12px var(--glow); }
	.br-dummy .lbl { font-size: 0.75rem; color: var(--ink-2); display: inline-flex; align-items: center; gap: 4px; }
	.br-dummy .lbl b { color: var(--ink); }
	.br-dummy .lbl svg { width: 14px; height: 14px; }
	.br-dummy-cards { display: flex; flex-direction: column; align-items: center; gap: 4px; }
	.br-hand { width: 100%; max-width: 640px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 0 10px; border-radius: 12px; border: 1px solid transparent; box-sizing: border-box; }
	.br-hand.live { border-color: var(--accent); }
	.br-cards { display: flex; flex-direction: column; align-items: center; gap: 4px; }
	.br-cardrow { display: flex; justify-content: center; }
	.br-card { position: relative; flex: none; padding: 0; border: 0; background: none; cursor: pointer; height: var(--hh); }
	.br-card .br-face { position: absolute; left: 0; top: 0; width: var(--hw); height: var(--hh); transition: transform 0.12s; }
	.br-card.ok .br-face { transform: translateY(-6px); box-shadow: 0 0 0 2px var(--accent), 0 0 14px var(--glow); }
	.br-card[aria-disabled="true"] { cursor: grab; }
	/* A card that does not play now is dimmed, never see-through (Lokesh, 2026-12-08: "cards are transparent in bridge, cards should be opaque"). */
	.br-card[aria-disabled="true"] .br-face { filter: saturate(0.55) brightness(0.9); }
	.br-dim .br-card[aria-disabled="true"] .br-face { filter: saturate(0.35) brightness(0.8); }
	.br-card:focus-visible { outline: none; }
	.br-card:focus-visible .br-face { outline: 3px solid var(--accent); outline-offset: 2px; }
	.br-face { position: relative; box-sizing: border-box; border-radius: 7px; border: 1.5px solid var(--rule); background: var(--surface); color: var(--suit);
		box-shadow: 0 1px 3px var(--scrim); overflow: hidden; }
	/* Indices in two corners: rank and suit top left, and turned round bottom right. */
	.br-face .ix { position: absolute; left: 4px; top: 3px; display: flex; flex-direction: column; align-items: center; line-height: 1; font: 700 15px var(--font-display); color: var(--suit); }
	.br-face .ix.end { left: auto; top: auto; right: 4px; bottom: 3px; transform: rotate(180deg); }
	.br-face .ix svg { width: 13px; height: 13px; margin-top: 2px; }
	.br-face .mid { position: absolute; inset: 24% 20%; display: grid; place-items: center; }
	.br-face .mid svg { width: 80%; height: auto; max-height: 100%; }
	/* A deal scored. */
	.br-sum { display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; border-radius: 12px; border: 2px solid var(--accent); background: var(--surface);
		font-size: 0.85rem; color: var(--ink-2); min-width: 200px; max-width: 320px; box-sizing: border-box; }
	.br-sum h3 { margin: 0 0 2px; font: 700 1rem var(--font-display); color: var(--accent); text-align: center; }
	.br-sum .ln { display: flex; justify-content: space-between; gap: 12px; }
	.br-sum .ln b { font-family: var(--font-mono); color: var(--ink); }
	.br-sum .ln.tot { border-top: 1px solid var(--rule); padding-top: 2px; margin-top: 2px; }
	.br-sheet { position: absolute; inset: 0; display: grid; place-items: center; background: var(--scrim); z-index: 5; padding: 64px 12px 12px; }
	.br-panel { background: var(--surface); border: 2px solid var(--accent); border-radius: 14px; padding: 16px; width: min(100%, 360px); box-shadow: 0 0 24px var(--glow);
		display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; max-height: 100%; overflow: auto; }
	.br-panel h2 { margin: 0; font: 700 1.1rem var(--font-display); color: var(--accent); text-align: center; }
	.br-panel p { margin: 0; font-size: 0.85rem; color: var(--ink-2); text-align: center; }
	.br-goals { display: flex; gap: 8px; justify-content: center; align-items: center; flex-wrap: wrap; font-size: 0.85rem; color: var(--ink); }
	.br-goal { min-width: 52px; min-height: 44px; border-radius: 10px; border: 2px solid var(--rule); background: var(--surface-2); color: var(--ink);
		font: 700 1rem var(--font-mono); cursor: pointer; }
	.br-goal[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
	.br-goal:disabled { cursor: default; opacity: 0.85; }
	/* The end: what the next game will be, and CHANGE (the host's), at the top, clear of the shell's tucked end card. */
	.br-next { position: absolute; left: max(8px, env(safe-area-inset-left)); right: max(8px, env(safe-area-inset-right)); top: calc(env(safe-area-inset-top) + 56px);
		z-index: 4; display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; border-radius: 12px; border: 2px solid var(--accent);
		background: var(--surface); box-shadow: 0 0 18px var(--glow); font-size: 0.85rem; color: var(--ink-2); max-width: 520px; margin: 0 auto; box-sizing: border-box; }
	.br-next[hidden] { display: none; }
	.br-next-line { display: flex; align-items: center; justify-content: space-between; gap: 6px 10px; flex-wrap: wrap; }
	.br-next-line b { color: var(--ink); font-weight: 600; }
`;
document.head.append(style);

const el = (tag, className, text) => {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text != null) node.textContent = text;
	return node;
};
const NS = "http://www.w3.org/2000/svg";
function svg(inner, box = "0 0 24 24") {
	const node = document.createElementNS(NS, "svg");
	node.setAttribute("viewBox", box);
	node.setAttribute("aria-hidden", "true");
	node.innerHTML = inner;
	return node;
}
const SUIT_ART = {
	spades: '<path d="M12 2C9 6.5 3.5 9.5 3.5 14a4.3 4.3 0 0 0 7.3 3.1L9.5 22h5l-1.3-4.9A4.3 4.3 0 0 0 20.5 14C20.5 9.5 15 6.5 12 2z" fill="currentColor"/>',
	hearts: '<path d="M12 21.5S2.5 15 2.5 8.6A4.9 4.9 0 0 1 12 6.3a4.9 4.9 0 0 1 9.5 2.3C21.5 15 12 21.5 12 21.5z" fill="currentColor"/>',
	diamonds: '<path d="M12 1.5l8 10.5-8 10.5-8-10.5z" fill="currentColor"/>',
	clubs: '<circle cx="12" cy="7" r="4.3" fill="currentColor"/><circle cx="6.8" cy="13.3" r="4.3" fill="currentColor"/><circle cx="17.2" cy="13.3" r="4.3" fill="currentColor"/><path d="M10.8 13h2.4l1.3 9h-5z" fill="currentColor"/>',
};
const SUIT_VAR = { spades: "var(--ink)", hearts: "var(--p1)", diamonds: "var(--p1)", clubs: "var(--ink)" };
const red = (strain) => strain === "hearts" || strain === "diamonds";

function face(id) {
	const suit = BR.suitOf(id);
	const f = el("div", "br-face");
	f.style.setProperty("--suit", SUIT_VAR[suit]);
	const ix = el("span", "ix", BR.rankOf(id));
	ix.append(svg(SUIT_ART[suit]));
	const end = ix.cloneNode(true);
	end.classList.add("end");
	const mid = el("div", "mid");
	mid.append(svg(SUIT_ART[suit]));
	f.append(mid, ix, end);
	f.setAttribute("aria-hidden", "true");
	return f;
}
const MARKS = [
	'<circle cx="8" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/>',
	'<path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
	'<path d="M8 3.5l4.5 8h-9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
	'<path d="M8 3l5 5-5 5-5-5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
];
let cols = [];
const seatVar = (seat) => `var(--p${(cols[seat] ?? seat) + 1})`;
function seatMark(seat) {
	const m = svg(`<circle cx="8" cy="8" r="7.5" fill="var(--p${(cols[seat] ?? seat) + 1})"/><g style="color: var(--bg)">${MARKS[seat % 4]}</g>`, "0 0 16 16");
	m.dataset.mark = String(seat);
	return m;
}
/** A call as text and a class: "1♥", "Pass", "X", "XX". */
function callText(c) {
	if (c.call === "pass") return { text: "Pass", cls: "pass" };
	if (c.call === "double") return { text: "X", cls: "dbl" };
	if (c.call === "redouble") return { text: "XX", cls: "dbl" };
	return { text: BR.bidName(c.level, c.strain), cls: red(c.strain) ? "br-red" : "" };
}
const contractText = (c) => `${BR.bidName(c.level, c.strain)}${["", "×", "××"][c.doubled]}`;

// ------------------------------------------------------------- the page

const stage = el("div", "g-stage");
const statusEl = el("div", "br-status");
statusEl.setAttribute("role", "status");
const board = el("div", "br-board");
const mid = el("div", "br-mid");
const dummyEl = el("div", "br-dummy");
dummyEl.hidden = true;
const dummyLbl = el("div", "lbl");
const dummyCards = el("div", "br-dummy-cards");
dummyCards.setAttribute("aria-label", "The dummy");
dummyEl.append(dummyLbl, dummyCards);
const tableEl = el("div", "br-table");
const trickEl = el("div", "br-trick cd-felt");
trickEl.setAttribute("aria-label", "The trick");
const said = el("div", "br-said");
said.setAttribute("aria-live", "polite");
const bar = el("div", "br-bar");
mid.append(dummyEl, tableEl, said, bar);
const handEl = el("div", "br-hand");
const handCards = el("div", "br-cards");
handCards.setAttribute("aria-label", "Your cards");
handEl.append(handCards);
const nextEl = el("div", "br-next");
nextEl.hidden = true;
nextEl.setAttribute("aria-label", "The next game");
stage.append(statusEl, board, mid, handEl, nextEl);
document.body.append(stage);

let view = null;
let handOrder = null;
const handOrders = new Map(); // on a shared phone, each seat's own order while another holds it
let late = false; // a re-render held while a card is in the air
const canPlay = (from, id) => !!view && view.phase === "play" && view.playFrom === from && view.legal.includes(Number(id));
const toTrick = (from) => () => [{ el: trickEl, name: "trick", accepts: (id) => canPlay(from(), id) }];
const play = (id) => {
	droppedKey = `${view.hand}:${view.turn}:${Number(id)}`;
	arcade.act({ play: Number(id) });
	return true;
};
const held = () => drag.busy || dummyDrag.busy;
const settle = () => {
	if (held()) return;
	late = false;
	render();
};
// Your hand: rearrange it, or drop a card on the trick.
const drag = cardDrag({
	hand: handCards,
	card: ".br-card",
	group: ".br-cardrow",
	targets: toTrick(() => view?.you),
	onDrop: play,
	onArrange: (groups) => {
		handOrder = groups.flat().map(Number);
	},
	onEnd: settle,
});
// The dummy: the declarer drops its cards on the trick on its turn. Its order stays by suit.
const dummyDrag = cardDrag({
	hand: dummyCards,
	card: ".br-card",
	group: ".br-cardrow",
	targets: toTrick(() => view?.dummy),
	onDrop: play,
	onArrange: () => {},
	onEnd: settle,
});
let sheet = null;

let shownLog = 0;
let holdTrick = null; // the trick just taken, shown a moment
let holdTimer = 0;
let nextTimer = 0;
let level = null; // the level picked in the bidding box
const HOLD_MS = 1500;
const NEXT_MS = 8000;

const amHost = () => arcade.party?.host === arcade.party?.self;
const me = () => (view && view.you >= 0 ? view.you : 0);
/** Where seat `i` sits on this phone: 0 bottom (you), 1 left, 2 top, 3 right. */
const place = (i) => (i - me() + 4) % 4;
// People beside you (docs/sdk-v2.md "People on the host's phone"; Lokesh,
// 2026-12-08): with "sameDevice": "private" the platform plays this phone's
// seats in turn, sends the view of the seat whose hands the phone is in, and
// puts its pass cover up between two people. "You" is that seat: the table
// names it ("Player 2's call") while the phone is shared. The dummy needs
// nothing of its own: it is face up for everyone once the lead is down, and
// the declarer (a person here or not) plays it from the declarer's view.
const sharing = () => (arcade.shared?.length ?? 0) > 1;
const seatName = (i) => {
	const id = view?.seats[i];
	return arcade.party?.members?.find((p) => p.id === id)?.name || BR.SEAT_NAMES[i];
};
const nameOf = (i) => (view && i === view.you && !sharing() ? "You" : seatName(i));
/** "YOUR CARD", or "PLAYER 2'S CARD" on a shared phone. */
const yours = (what) => (sharing() ? `${seatName(view.you).toUpperCase()}'S ${what}` : `YOUR ${what}`);
const sideName = (side) => (view && view.you >= 0 && !sharing() ? (side === BR.sideOf(view.you) ? "Us" : "Them") : BR.SIDE_NAMES[side]);
const playing = () => view.phase === "auction" || view.phase === "play";
/** Whether this phone acts now: its own call or card, or the dummy's card as the declarer. */
const myMove = () => !!view && view.you >= 0 && playing() && view.actor === view.you;
const vulWord = (v) => (v[0] && v[1] ? "Both" : v[0] ? "N–S" : v[1] ? "E–W" : "None");

function tell(e) {
	const who = nameOf(e.seat);
	if (e.kind === "deal") return `Deal ${e.deal}: ${who} dealt.`;
	if (e.kind === "call") return e.call === "pass" ? `${who} passed.` : e.call === "double" ? `${who} doubled.` : e.call === "redouble" ? `${who} redoubled.` : `${who} bid ${BR.bidName(e.level, e.strain)}.`;
	if (e.kind === "passed-out") return "Passed out: the same dealer deals again.";
	if (e.kind === "contract") return `${who} declares ${BR.bidName(e.level, e.strain)}${["", " doubled", " redoubled"][e.doubled]}.`;
	if (e.kind === "play") return `${e.by !== e.seat ? `${nameOf(e.by)} (dummy)` : who} played ${BR.rankOf(e.card)}${BR.SUIT_MARKS[BR.suitOf(e.card)]}.`;
	if (e.kind === "trick") return `${who} took the trick.`;
	if (e.kind === "result") return e.made ? `Made with ${e.tricks} tricks: ${e.points}.` : `Down, with ${e.tricks} tricks: ${e.points} to the defenders.`;
	return "";
}

function renderStatus() {
	let main = "";
	let sub = "";
	const v = view;
	if (v.phase === "setup") {
		main = "BRIDGE";
		sub = amHost() ? "Pick how many Chicagos, then deal" : "The host is picking the rules";
	} else if (v.phase === "auction") {
		main = myMove() ? yours("CALL") : `${nameOf(v.turn)} to call`;
		sub = `${nameOf(v.dealer)} dealt · Vulnerable: ${vulWord(v.vul)}`;
	} else if (v.phase === "play") {
		const c = v.contract;
		if (myMove()) main = v.playFrom === v.dummy && v.dummy !== v.you ? (sharing() ? `${seatName(v.you).toUpperCase()}: PLAY FROM THE DUMMY` : "PLAY FROM THE DUMMY") : yours("CARD");
		else if (v.you >= 0 && v.you === v.dummy) main = `${sharing() ? `${seatName(v.you)} is` : "You are"} the dummy: ${nameOf(v.declarer)} plays`;
		else main = v.turn === v.dummy ? `${nameOf(v.declarer)} plays from the dummy` : `${nameOf(v.turn)} to play`;
		sub = `${contractText(c)} by ${nameOf(v.declarer)} · trick ${Math.min(13, v.trickNo + 1)} of 13`;
	} else if (v.phase === "deal-over" || v.phase === "over") {
		const o = v.outcome;
		if (o?.passedOut) {
			main = "PASSED OUT";
			sub = "Nobody bid: the same dealer deals again";
		} else if (o) {
			main = `${contractText(o.contract)} ${o.made ? (o.over ? `MADE +${o.over}` : "MADE") : `DOWN ${o.under}`}`;
			sub = `${nameOf(o.contract.declarer)} took ${o.tricks} trick${o.tricks === 1 ? "" : "s"} for ${sideName(o.side)}`;
		}
		if (v.phase === "over") {
			const w = v.score[0] === v.score[1] ? -1 : v.score[0] > v.score[1] ? 0 : 1;
			main = w < 0 ? "A DRAW" : v.you >= 0 && !sharing() && BR.sideOf(v.you) === w ? "YOUR SIDE WINS!" : `${BR.SIDE_NAMES[w].toUpperCase()} WIN`;
		}
	}
	statusEl.replaceChildren(document.createTextNode(main), el("small", "", sub));
}

function renderBoard() {
	const v = view;
	const parts = [];
	if (v.phase === "setup") return void board.replaceChildren();
	const mine = v.you >= 0 ? BR.sideOf(v.you) : 0;
	const side = (s) => {
		const t = el("span", "");
		t.dataset.side = String(s);
		t.append(document.createTextNode(`${sideName(s)} `), el("b", "", String(v.score[s])));
		if (v.partials[s]) t.append(document.createTextNode(` (part ${v.partials[s]})`));
		if (v.vul[s]) t.append(el("span", "vul", " VUL"));
		return t;
	};
	parts.push(side(mine), side(1 - mine));
	parts.push(el("span", "", `Deal ${v.inRound}/4${v.deals > 4 ? ` · Chicago ${v.round}/${v.deals / 4}` : ""}`));
	if (v.phase === "play" || (v.phase !== "auction" && v.contract && !v.outcome?.passedOut)) {
		const t = el("span", "");
		t.append(document.createTextNode("Tricks "), el("b", "", String(v.tricks[mine])), document.createTextNode("–"), el("b", "", String(v.tricks[1 - mine])));
		parts.push(t);
	}
	board.replaceChildren(...parts);
}

function seatBox(i) {
	const v = view;
	const box = el("div", `br-seat${v.turn === i && playing() ? " on" : ""}${v.gone[i] ? " gone" : ""}`);
	box.dataset.seat = String(i);
	const nm = el("div", "nm");
	nm.append(seatMark(i), el("span", "", nameOf(i)));
	const tags = el("div", "tags");
	tags.append(el("span", "br-tag", BR.SEAT_MARKS[i]));
	if (i !== v.you && v.dummy !== i) {
		// Its cards, face down: a back and how many.
		const n = el("span", "br-tag n");
		n.append(el("span", "br-mini cd-back"), document.createTextNode(String(v.counts[i])));
		tags.append(n);
	}
	if (v.vul[BR.sideOf(i)]) tags.append(el("span", "br-tag vul", "VUL"));
	if (v.declarer === i && v.contract) {
		const c = el("span", "br-tag contract", contractText(v.contract));
		c.dataset.contract = "1";
		tags.append(c);
	}
	if (v.dummy === i) tags.append(el("span", "br-tag role", "DUMMY"));
	if (v.dealer === i) box.append(dealerButton());
	box.append(nm, tags);
	box.title = `${nameOf(i)} — ${BR.SEAT_NAMES[i]}, ${BR.SIDE_NAMES[BR.sideOf(i)]}${i !== v.you && v.dummy !== i ? `, ${v.counts[i]} cards` : ""}${v.dealer === i ? ", the dealer" : ""}${v.declarer === i ? ", the declarer" : ""}`;
	return box;
}

/** The dealer's button, as on a poker table. */
function dealerButton() {
	const d = el("span", "br-d", "D");
	d.dataset.dealer = "1";
	return d;
}

function auctionGrid() {
	const v = view;
	const g = el("div", "br-auction");
	g.setAttribute("aria-label", "The auction");
	for (let i = 0; i < 4; i++) {
		const hd = el("div", `hd${v.vul[BR.sideOf(i)] ? " vul" : ""}${v.turn === i && v.phase === "auction" ? " on" : ""}`);
		hd.dataset.seat = String(i);
		const b = el("b", "", `${BR.SEAT_MARKS[i]}${v.vul[BR.sideOf(i)] ? " vul" : ""}`);
		if (v.dealer === i) b.append(dealerButton());
		hd.append(b, el("span", "", nameOf(i)));
		g.append(hd);
	}
	// The first row starts in the dealer's column.
	for (let k = 0; k < v.dealer; k++) g.append(el("div", "c"));
	for (const c of v.auction) {
		const t = callText(c);
		g.append(el("div", `c ${t.cls}`, t.text));
	}
	if (v.phase === "auction") g.append(el("div", "c ask", "?"));
	return g;
}

function summary() {
	const v = view;
	const o = v.outcome;
	const box = el("div", "br-sum");
	box.dataset.summary = "1";
	if (o.passedOut) {
		box.append(el("h3", "", "Passed out"), el("div", "", "Nobody bid. The same dealer deals again; this deal does not count."));
		return box;
	}
	box.append(el("h3", "", `${contractText(o.contract)} by ${nameOf(o.contract.declarer)}: ${o.made ? "made" : `down ${o.under}`}`));
	const line = (label, n, cls = "") => {
		if (!n) return;
		const ln = el("div", `ln ${cls}`);
		ln.append(el("span", "", label), el("b", "", String(n)));
		box.append(ln);
	};
	if (o.made) {
		line("Contract", o.below);
		line(`Overtricks (${o.over})`, o.overtricks);
		line(o.contract.level === 7 ? "Grand slam" : "Small slam", o.slam);
		line(o.contract.doubled === 2 ? "Redoubled, made" : "Doubled, made", o.insult);
		line(o.vul[o.side] ? "Game (vulnerable)" : "Game", o.game);
		line("Part-score on deal 4", o.part);
	} else line(`Undertricks (${o.under})`, o.penalty);
	line(`To ${sideName(o.to)}`, o.points[o.to], "tot");
	if (o.made && !o.isGame && o.carried) box.append(el("div", "", `${sideName(o.side)} carry ${o.carried} towards game.`));
	return box;
}

function renderTable() {
	const v = view;
	if (v.phase === "setup") return void tableEl.replaceChildren();
	const at = [0, 1, 2, 3].map((k) => (me() + k) % 4); // bottom, left, top, right
	const blank = () => el("div", "");
	if (v.phase === "auction") {
		// The auction stands in for the table: its column heads are the players.
		const g = auctionGrid();
		g.style.gridColumn = "1 / -1";
		return void tableEl.replaceChildren(g);
	}
	let centre = trickEl;
	arriving = [];
	if (!canPeek()) peek = false;
	if ((v.phase === "deal-over" || v.phase === "over") && !holdTrick && v.outcome) centre = summary();
	else {
		trickEl.replaceChildren();
		const peeking = peek && !holdTrick;
		const showing = holdTrick ?? (peeking ? v.lastTrick : { cards: v.trick, winner: null });
		trickEl.classList.toggle("held", !!holdTrick);
		trickEl.classList.toggle("peek", peeking);
		for (const p of showing.cards) {
			const slot = el("div", `br-slot s${place(p.seat)}${showing.winner === p.seat ? " win" : ""}`);
			slot.dataset.seat = String(p.seat);
			slot.dataset.card = String(p.card);
			slot.style.setProperty("--seat", seatVar(p.seat));
			slot.append(face(p.card));
			trickEl.append(slot);
			if (peeking) continue;
			// A card new to the trick flies in from where it was played (one dragged there already flew: cards.js).
			const key = `${v.hand}:${p.seat}:${p.card}`;
			if (!onTable.has(key)) {
				onTable.add(key);
				if (key !== droppedKey) arriving.push([slot, p.seat]);
			}
		}
		if (holdTrick) trickEl.append(el("div", "br-took", `${nameOf(holdTrick.winner)} took it`));
		else if (peeking) trickEl.append(el("div", "br-took", `Last: ${nameOf(v.lastTrick.winner)}`));
		// The trick is a button while there is a last trick to peek at.
		if (canPeek()) {
			trickEl.setAttribute("role", "button");
			trickEl.tabIndex = 0;
			trickEl.setAttribute("aria-label", peeking ? "The last trick: tap to close" : "The trick: tap to see the last one");
			trickEl.setAttribute("aria-pressed", String(peeking));
		} else {
			trickEl.removeAttribute("role");
			trickEl.removeAttribute("tabindex");
			trickEl.removeAttribute("aria-pressed");
			trickEl.setAttribute("aria-label", "The trick");
		}
	}
	// The dummy lies across the top: when it is the top seat its box is the dummy's label.
	const top = dummyShown() && v.dummy === at[2] ? blank() : seatBox(at[2]);
	tableEl.replaceChildren(contractBadge(), top, blank(), seatBox(at[1]), centre, seatBox(at[3]), sortTool(), seatBox(at[0]), peekTool());
}
/** Where seat `i`'s cards are on this phone, for a card to fly from or to: its box, or the dummy, or your hand. */
function seatEl(i) {
	if (i === view?.you) return tableEl.querySelector(`.br-seat[data-seat="${i}"]`) ?? handEl;
	return tableEl.querySelector(`.br-seat[data-seat="${i}"]`) ?? (i === view?.dummy && !dummyEl.hidden ? dummyEl : null) ?? tableEl.querySelector(`[data-seat="${i}"]`);
}
// The trick's cards already shown (so only a new one flies in), and the one this phone just dropped there.
const onTable = new Set();
let droppedKey = null;
let arriving = [];
/** The contract, top left, once the auction is over: level and strain, large, and who declares. */
function contractBadge() {
	const v = view;
	if (v.phase !== "play" || !v.contract) return el("div", "");
	const c = v.contract;
	const b = el("div", "br-con");
	b.dataset.contract = contractText(c);
	const big = el("span", "big", String(c.level));
	if (c.strain === "nt") big.append(document.createTextNode("NT"));
	else {
		const g = svg(SUIT_ART[c.strain]);
		g.style.color = SUIT_VAR[c.strain];
		big.append(g);
	}
	if (c.doubled) big.append(document.createTextNode(["", "×", "××"][c.doubled]));
	b.append(big, document.createTextNode(`BY ${BR.SEAT_MARKS[v.declarer]}`));
	b.title = `The contract: ${contractText(c)} by ${nameOf(v.declarer)}`;
	b.setAttribute("role", "img");
	b.setAttribute("aria-label", b.title);
	return b;
}
// SORT: the hand by suit (the colours alternating), then rank, forgetting how this phone arranged it.
function sortTool() {
	const v = view;
	if (v.phase !== "play" || v.you < 0 || v.cards.length < 2) return el("div", "");
	const b = el("button", "br-tool br-sort", "SORT");
	b.type = "button";
	b.setAttribute("aria-label", "Sort your cards by suit, then rank");
	b.addEventListener("click", () => {
		handOrder = null;
		glide(handCards, renderHand);
	});
	return b;
}
// LAST TRICK: the trick before this one, on the table until tapped again.
let peek = false;
const canPeek = () => !!view && view.phase === "play" && !!view.lastTrick && !holdTrick;
function togglePeek() {
	if (!canPeek()) return;
	peek = !peek;
	render();
}
function peekTool() {
	if (!canPeek()) return el("div", "");
	const b = el("button", "br-tool br-peek", peek ? "CLOSE" : "LAST TRICK");
	b.type = "button";
	b.setAttribute("aria-pressed", String(peek));
	b.setAttribute("aria-label", peek ? "Close the last trick" : "Show the last trick");
	b.addEventListener("click", togglePeek);
	return b;
}
trickEl.addEventListener("click", () => trickEl.getAttribute("role") === "button" && togglePeek());
trickEl.addEventListener("keydown", (e) => {
	if (trickEl.getAttribute("role") !== "button" || (e.key !== "Enter" && e.key !== " ")) return;
	e.preventDefault();
	togglePeek();
});
/** Redraw `box`'s cards with `change`, each card gliding from where it stood (its fan kept: the move is added to it). */
function glide(box, change) {
	const before = new Map([...box.querySelectorAll("[data-card]")].map((c) => [c.dataset.card, c.getBoundingClientRect()]));
	change();
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	for (const c of box.querySelectorAll("[data-card]")) {
		const a = before.get(c.dataset.card);
		if (!a) continue;
		const b = c.getBoundingClientRect();
		const dx = a.left - b.left;
		const dy = a.top - b.top;
		if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: 260, easing: "ease-out", composite: "add" });
	}
}
/** Why a card does not play now, from this phone's view (the host still decides): a line in the status, not silence. */
function whyNot(id, from) {
	const v = view;
	if (v.you < 0) return null;
	if (v.phase === "auction") return "The auction first: the cards play after it";
	if (v.phase !== "play") return null;
	if (v.you === v.dummy) return `You are the dummy: ${nameOf(v.declarer)} plays your cards`;
	if (from === v.dummy && v.declarer !== v.you) return `The dummy: ${nameOf(v.declarer)} plays it`;
	if (!myMove()) return v.turn === v.dummy ? `Not your turn: ${nameOf(v.declarer)} plays from the dummy` : `Not your turn: ${nameOf(v.turn)} to play`;
	if (v.playFrom !== from) return v.playFrom === v.dummy ? "Play from the dummy now" : "Play from your own hand now";
	const led = v.trick.length ? BR.suitOf(v.trick[0].card) : null;
	const hand = from === v.dummy ? v.dummyCards ?? [] : v.cards;
	if (led && hand.some((c) => BR.suitOf(c) === led)) return `Follow suit: ${BR.SUIT_MARKS[led]}`;
	return "That card does not play now";
}
let whyTimer = 0;
function explain(id, from) {
	const why = whyNot(id, from);
	if (!why) return;
	said.textContent = why;
	said.classList.remove("why");
	void said.offsetWidth; // the flash again on a second tap
	said.classList.add("why");
	arcade.haptic?.(8);
	clearTimeout(whyTimer);
	whyTimer = setTimeout(() => said.classList.remove("why"), 2500);
}

function renderBar() {
	const v = view;
	bar.replaceChildren();
	if (v.phase === "auction" && myMove()) {
		const lo = v.minBid;
		const loRank = lo ? BR.bidRank(lo.level, lo.strain) : 99;
		if (level == null || !lo || level < lo.level) level = lo ? lo.level : null;
		const box = el("div", "br-box");
		box.setAttribute("aria-label", "Bidding box");
		const levels = el("div", "br-row");
		for (let n = 1; n <= 7; n++) {
			const b = el("button", "br-btn br-lv", String(n));
			b.type = "button";
			b.dataset.level = String(n);
			b.disabled = !lo || n < lo.level;
			b.setAttribute("aria-pressed", String(level === n));
			b.setAttribute("aria-label", `Level ${n}`);
			b.addEventListener("click", () => {
				level = n;
				renderBar();
			});
			levels.append(b);
		}
		const strains = el("div", "br-row");
		for (const st of BR.STRAINS) {
			const b = el("button", "br-btn br-st");
			b.type = "button";
			b.dataset.strain = st;
			const ok = level != null && BR.bidRank(level, st) >= loRank;
			b.disabled = !ok;
			b.append(document.createTextNode(level ?? ""));
			if (st === "nt") b.append(document.createTextNode("NT"));
			else {
				const g = svg(SUIT_ART[st]);
				g.style.color = SUIT_VAR[st];
				b.append(g);
			}
			b.setAttribute("aria-label", level != null ? `Bid ${level} ${BR.SUIT_NAMES[st]}` : BR.SUIT_NAMES[st]);
			b.addEventListener("click", () => ok && arcade.act({ bid: { level, strain: st } }));
			strains.append(b);
		}
		const calls = el("div", "br-row");
		for (const [label, action, ok, name] of [
			["PASS", { pass: true }, true, "Pass"],
			["X", { double: true }, v.canDouble, "Double"],
			["XX", { redouble: true }, v.canRedouble, "Redouble"],
		]) {
			const b = el("button", `br-btn${label === "PASS" ? " go" : ""}`, label);
			b.type = "button";
			b.dataset.call = name.toLowerCase();
			b.style.minWidth = label === "PASS" ? "96px" : "64px";
			b.disabled = !ok;
			b.setAttribute("aria-label", name);
			b.addEventListener("click", () => ok && arcade.act(action));
			calls.append(b);
		}
		box.append(levels, strains, calls);
		bar.append(box);
		return;
	}
	if (v.phase === "deal-over") {
		const b = el("button", "br-btn go", "NEXT DEAL");
		b.type = "button";
		b.addEventListener("click", () => arcade.act({ next: v.hand }));
		bar.append(b);
	}
}

const dummyShown = () => view.phase === "play" && Array.isArray(view.dummyCards) && view.dummy !== view.you;

// The hand sorted ♠ ♥ ♣ ♦ (the colours alternate), each suit high to low.
const SUIT_ORDER = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
const bySuit = (a, b) => SUIT_ORDER[BR.suitOf(a)] - SUIT_ORDER[BR.suitOf(b)] || BR.order(b) - BR.order(a);

/**
 * How far a row of `n` cards, `rowW` of the hand's `width`, `h` tall, may
 * fan (degrees per card): its end cards turn about a point below them, so
 * their top corners swing out; no further than the room beside the row and
 * the stage's gutter.
 */
function fanSpread(n, rowW, width, h) {
	const mid = (n - 1) / 2;
	if (!mid) return 0;
	const room = Math.max(0, (width - rowW) / 2 + 6);
	return Math.min(2.2, (Math.asin(Math.min(1, room / (1.4 * h))) * 180) / Math.PI / mid);
}

/** Cards in rows, each card a button stepped by at least 44px (a whole tap target). */
function layCards(box, ids, { width, cw, ch, legal, label, from, low }) {
	const STEP = 44;
	const GAP = 5;
	const perRow = Math.max(1, Math.floor((width - cw) / STEP) + 1);
	const rowsN = Math.max(1, Math.ceil(ids.length / perRow));
	const per = Math.ceil(ids.length / rowsN);
	const rows = [];
	for (let i = 0; i < ids.length; i += per) rows.push(ids.slice(i, i + per));
	box.style.setProperty("--hw", `${cw}px`);
	box.style.setProperty("--hh", `${ch}px`);
	box.replaceChildren(
		...rows.map((row) => {
			const r = el("div", "br-cardrow");
			const step = row.length > 1 ? Math.max(STEP, Math.min(cw + GAP, (width - cw) / (row.length - 1))) : cw;
			row.forEach((id, k) => {
				const ok = legal.has(id);
				const b = el("button", `br-card${ok ? " ok" : ""}`);
				b.type = "button";
				b.dataset.card = String(id);
				b.style.width = `${k === row.length - 1 ? cw : Math.min(step, cw)}px`;
				if (k < row.length - 1 && step > cw) b.style.marginRight = `${step - cw}px`;
				// Not disabled: an unplayable card can still be picked up and moved.
				b.setAttribute("aria-disabled", String(!ok));
				b.setAttribute("aria-label", `${BR.rankOf(id)} of ${BR.SUIT_NAMES[BR.suitOf(id)]}${label}`);
				b.append(face(id));
				b.addEventListener("click", () => (ok ? arcade.act({ play: id }) : explain(id, from)));
				r.append(b);
			});
			// Held like a hand: in an arc; when this hand plays now, what does not play sits lower.
			cardDrag.fan(r, { card: ".br-card", low: (c) => low && !legal.has(Number(c.dataset.card)), spread: fanSpread(row.length, (row.length - 1) * step + cw, width, ch) });
			return r;
		}),
	);
	return rows.length;
}

/** Card sizes from the room there is: a 13-card hand in two rows, and the dummy's two. */
function cardSizes(n, width, share, min, max) {
	const perRow = n > 7 ? 7 : Math.max(1, n);
	const cw = Math.max(50, Math.min(max, Math.floor(width - (perRow - 1) * 44)));
	const rows = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((width - cw) / 44) + 1)));
	const ch = Math.round(Math.max(min, Math.min(cw * 1.42, (stage.clientHeight * share) / rows - 4)));
	return { cw, ch };
}

function renderHand() {
	const v = view;
	if (held()) return void (late = true);
	const ids = v.phase === "setup" ? [] : cardDrag.keepOrder(handOrder, [...v.cards], bySuit);
	const mine = v.phase === "play" && myMove() && v.playFrom === v.you;
	const legal = new Set(mine ? v.legal : []);
	const W = Math.min(handEl.clientWidth || stage.clientWidth - 16, 640);
	const { cw, ch } = cardSizes(ids.length, W, dummyShown() ? 0.2 : 0.24, 58, 72);
	handEl.classList.toggle("live", mine);
	handEl.classList.toggle("br-dim", v.phase === "play" && myMove() && !mine);
	layCards(handCards, ids, { width: W, cw, ch, legal, label: "", from: v.you, low: mine });
}

function renderDummy() {
	const v = view;
	if (held()) return void (late = true);
	const show = dummyShown();
	dummyEl.hidden = !show;
	if (!show) return void dummyCards.replaceChildren();
	const fromDummy = myMove() && v.playFrom === v.dummy;
	dummyEl.classList.toggle("live", fromDummy);
	dummyEl.classList.toggle("turn", v.turn === v.dummy);
	const lbl = [seatMark(v.dummy), document.createTextNode("Dummy: "), el("b", "", `${nameOf(v.dummy)} (${BR.SEAT_MARKS[v.dummy]})`)];
	const mine = sharing() ? `${seatName(v.you)}'s` : "your";
	lbl.push(document.createTextNode(v.declarer === v.you ? (fromDummy ? ` · ${mine} play from here` : sharing() ? ` · ${seatName(v.you)} plays it` : " · you play it") : ` · ${nameOf(v.declarer)} plays it`));
	dummyLbl.replaceChildren(...lbl);
	const ids = [...v.dummyCards].sort(bySuit);
	const W = Math.min(dummyEl.clientWidth || stage.clientWidth - 16, 640);
	const { cw, ch } = cardSizes(ids.length, W, 0.15, 52, 56);
	layCards(dummyCards, ids, { width: W, cw, ch, legal: new Set(fromDummy ? v.legal : []), label: " (dummy)", from: v.dummy, low: fromDummy });
}

/** The trick's cards fit the room left in the middle. */
function sizes() {
	const w = Math.max(40, Math.min(60, Math.floor(stage.clientWidth / 6.8)));
	stage.style.setProperty("--cw", `${w}px`);
	// The felt: the four cards and a margin of cloth round them.
	stage.style.setProperty("--tw", `${Math.round(w * 2.9) + 8}px`);
	let ch = Math.round(w * 1.42);
	if (view && view.phase !== "auction" && view.phase !== "setup") {
		const seats = [...tableEl.children].filter((c) => c.classList.contains("br-seat"));
		const topH = Math.max(0, ...seats.filter((c) => c.dataset.seat == String((me() + 2) % 4) || c.dataset.seat == String(me())).map((c) => c.offsetHeight));
		const room = mid.clientHeight - (dummyEl.hidden ? 0 : dummyEl.offsetHeight + 5) - said.offsetHeight - (bar.offsetHeight ? bar.offsetHeight + 5 : 0) - 2 * topH - 20 - 8;
		ch = Math.round(Math.max(44, Math.min(ch, room / 2.15)));
	}
	stage.style.setProperty("--ch", `${ch}px`);
	stage.style.setProperty("--th", `${Math.round(ch * 2.15) + 8}px`);
}

// ------------------------------------------------------------ the setup

function closeSheet() {
	sheet?.remove();
	sheet = null;
}
function roundsPicker(current, enabled, pick) {
	const goals = el("div", "br-goals");
	goals.setAttribute("role", "group");
	goals.setAttribute("aria-label", "Chicagos to play");
	goals.append(el("span", "", "Chicagos (4 deals each):"));
	for (const g of BR.ROUNDS) {
		const b = el("button", "br-goal", String(g));
		b.type = "button";
		b.dataset.rounds = String(g);
		b.setAttribute("aria-pressed", String(current === g));
		b.disabled = !enabled;
		b.addEventListener("click", () => pick(g));
		goals.append(b);
	}
	return goals;
}
/** Vulnerability: Chicago's rotation, or never vulnerable. */
function vulPicker(current, enabled, pick) {
	const row = el("div", "br-goals");
	row.setAttribute("role", "group");
	row.setAttribute("aria-label", "Vulnerability");
	row.append(el("span", "", "Vulnerable:"));
	for (const [vul, label] of [["chicago", "CHICAGO"], ["never", "NEVER"]]) {
		const b = el("button", "br-goal", label);
		b.type = "button";
		b.dataset.vul = vul;
		b.setAttribute("aria-pressed", String(current === vul));
		b.disabled = !enabled;
		b.style.padding = "0 10px";
		b.style.fontSize = "0.85rem";
		b.addEventListener("click", () => pick(vul));
		row.append(b);
	}
	return row;
}
function renderSetup() {
	if (view.phase !== "setup") return closeSheet();
	const host = amHost();
	closeSheet();
	sheet = el("div", "br-sheet");
	const panel = el("div", "br-panel");
	panel.append(el("h2", "", "Bridge"), el("p", "", view.house.vul === "never" ? "North and South play against East and West. Chicago scoring: four deals, nobody vulnerable." : "North and South play against East and West. Chicago scoring: four deals, the vulnerability changing each deal."));
	const go = el("button", "br-btn go", host ? "DEAL" : "WAITING FOR THE HOST");
	go.type = "button";
	go.disabled = !host;
	go.addEventListener("click", () => arcade.act({ start: true }));
	panel.append(roundsPicker(view.house.rounds, host, (g) => arcade.act({ house: { rounds: g } })), vulPicker(view.house.vul, host, (vul) => arcade.act({ house: { vul } })), go);
	sheet.append(panel);
	stage.append(sheet);
}

// ------------------------------------------------------------ next game

let choosingNext = false;
const houseWords = (h) => `${h.rounds} Chicago${h.rounds === 1 ? "" : "s"} (${h.rounds * 4} deals)${h.vul === "never" ? ", never vulnerable" : ""}`;
/** The next game's rules, as the host's own rules have them; null where there is none to change. */
function nextGame() {
	if (!view || view.phase !== "over" || !amHost()) return null;
	try {
		return rules.nextGame();
	} catch {
		return null;
	}
}
/** Kept on this phone: the rules a one-tap start deals with next time. */
function keepHouse(h) {
	if (JSON.stringify(h) === JSON.stringify(lastHouse)) return;
	lastHouse = { ...h };
	arcade.send("store.set", { key: "house", value: lastHouse });
}
function pickNext(patch) {
	if (rules.setNext(patch) !== undefined) return;
	keepHouse(rules.nextGame().house);
	renderNext();
}
let lastNext = "";
function renderNext() {
	const n = nextGame();
	if (!n) choosingNext = false;
	const key = JSON.stringify([n, choosingNext]);
	if (key === lastNext) return;
	lastNext = key;
	nextEl.hidden = !n;
	if (!n) return void nextEl.replaceChildren();
	const change = el("button", "br-btn br-next-change", choosingNext ? "DONE" : "CHANGE");
	change.type = "button";
	change.setAttribute("aria-label", choosingNext ? "Done choosing the next game's rules" : "Change the next game's rules");
	change.addEventListener("click", () => {
		choosingNext = !choosingNext;
		renderNext();
	});
	const what = el("span");
	what.append(document.createTextNode("Next game: "), el("b", "", houseWords(n.house)));
	const line = el("div", "br-next-line");
	line.append(what, change);
	if (!choosingNext) return void nextEl.replaceChildren(line);
	nextEl.replaceChildren(line, roundsPicker(n.house.rounds, true, (g) => pickNext({ rounds: g })), vulPicker(n.house.vul, true, (vul) => pickNext({ vul })));
}

function render() {
	if (!view) return;
	if (held()) return void (late = true);
	cols = arcade.seatColors?.(view.seats) ?? [];
	renderStatus();
	renderBoard();
	renderTable();
	renderBar();
	renderDummy();
	renderHand();
	sizes();
	renderNext();
	// Yours from where it stood in your hand, the dummy's from its place in the
	// dummy (both face up); the others' face down from their seats, turned
	// face up on the way.
	// Several at once (played while the last trick was still on show): one after another, in the order played.
	arriving.forEach(([slot, seat], k) => {
		const card = Number(slot.dataset.card);
		const from = seat === view.you ? (handWas.get(card) ?? handCards) : seat === view.dummy && (dummyWas.has(card) || !dummyEl.hidden) ? (dummyWas.get(card) ?? dummyCards) : handSpot(seat);
		const open = seat === view.you || seat === view.dummy;
		noted("play", seat, seat === view.you ? "hand" : seat === view.dummy ? "dummy" : "seat", "trick", cardDrag.arrive(slot, from, { flip: !open, ms: 360, delay: k * 300 }));
	});
	arriving = [];
	// The dummy going down: its cards laid out from its seat, face up one after another, once the opening lead has landed.
	if (dummyDown && !dummyEl.hidden) {
		const cards = dummyCards.querySelectorAll(".br-card");
		cardDrag.deal(cards, dummyDown, { gap: 40, flip: true, delay: 360 });
		noted("dummy", view.dummy, "seat", "dummy", cards.length);
	}
	dummyDown = null;
	if (dealing && view.phase !== "setup") {
		dealing = false;
		const fresh = [...handCards.querySelectorAll(".br-card")].filter((c) => !dealt.has(`${view.hand}:${c.dataset.card}`));
		cardDrag.deal(fresh, seatEl(view.dealer) ?? tableEl);
	}
	for (const c of handCards.querySelectorAll(".br-card")) dealt.add(`${view.hand}:${c.dataset.card}`);
}
let dealing = false; // the next hand drawn is dealt in
// Where your cards and the dummy's stood before this view (a card played by a tap flies from there), and the dummy's seat as it went down.
let handWas = new Map();
let dummyWas = new Map();
let dummyDown = null;
/** Where seat `i` holds its cards: the little back by its count, else its box. */
const handSpot = (i) => seatEl(i)?.querySelector(".br-tag.n .br-mini") ?? seatEl(i);
// For the tests: what was set moving, newest last ({ kind, seat, from, to, ran }).
const motions = [];
function noted(kind, seat, from, to, ran) {
	motions.push({ kind, seat, from, to, ran: !!ran });
	if (motions.length > 60) motions.shift();
}
const dealt = new Set(); // cards already dealt in, per deal

arcade.on("view", cardDrag.paced(({ state }) => {
	const before = view;
	const rects = (box) => new Map([...box.querySelectorAll(".br-card")].map((c) => [Number(c.dataset.card), c.getBoundingClientRect()]));
	handWas = rects(handCards);
	dummyWas = dummyEl.hidden ? new Map() : rects(dummyCards);
	// The dummy just put down (not yours): it comes from where its seat was.
	if (before && before.hand === state.hand && before.match === state.match && !Array.isArray(before.dummyCards) && Array.isArray(state.dummyCards) && state.dummy !== state.you) {
		dummyDown = seatEl(state.dummy)?.getBoundingClientRect() ?? null;
	}
	view = state;
	if (!before || before.match !== state.match || before.hand !== state.hand) {
		handOrder = null; // a new deal: by suit, and dealt (the cards fly from the dealer's seat)
		dealing = !!before;
	}
	// The phone has changed hands (people beside you, the platform's cover
	// between them): the new hand simply appears. Nothing of the last
	// person's hand moves, and each keeps their own order.
	if (before && before.you !== state.you) {
		handOrders.set(before.you, handOrder);
		handOrder = handOrders.get(state.you) ?? null;
		handWas = new Map();
		dealing = false;
		peek = false;
	}
	if (!before || before.match !== state.match) {
		shownLog = 0;
		holdTrick = null;
	}
	if (state.phase !== "auction" || before?.turn !== state.turn) level = null;
	// A trick just taken stays on the table a moment, saying who took it.
	if (state.lastTrick && (!before?.lastTrick || before.lastTrick.n !== state.lastTrick.n || before.hand !== state.hand) && before && before.match === state.match && state.phase !== "setup") {
		holdTrick = state.lastTrick;
		clearTimeout(holdTimer);
		holdTimer = setTimeout(() => {
			// The trick is gathered and goes to whoever took it.
			const taker = holdTrick && !held() && seatEl(holdTrick.winner);
			if (taker) cardDrag.sweep(trickEl.querySelectorAll(".br-slot"), taker);
			trickEl.classList.remove("held");
			// Only this trick's hold ends: one taken meanwhile is on show now, for its own while.
			const was = holdTrick;
			setTimeout(() => {
				if (holdTrick !== was) return;
				holdTrick = null;
				render();
				arcade.idle?.();
			}, taker ? 380 : 0);
		}, HOLD_MS);
	}
	if (state.phase === "auction") holdTrick = null;
	// The last trick closes when the table moves on.
	if (peek && (!before || before.trick.length !== state.trick.length || holdTrick || state.phase !== "play")) peek = false;
	const fresh = state.log.filter((e) => e.n > shownLog);
	if (fresh.length) {
		said.classList.remove("why");
		said.textContent = fresh.slice(-2).map(tell).join(" ");
		shownLog = fresh.at(-1).n;
	}
	if (state.phase === "setup") said.textContent = "";
	// The host moves the table on to the next deal if nobody taps NEXT DEAL.
	clearTimeout(nextTimer);
	if (state.phase === "deal-over" && amHost()) nextTimer = setTimeout(() => arcade.act({ next: state.hand }), NEXT_MS);
	// The rules played, kept on the host's phone for its next one-tap start.
	if (playing() && amHost()) keepHouse(state.house);
	renderSetup();
	render();
	if (!holdTrick) setTimeout(() => arcade.idle?.(), cardDrag.flying);
}));
arcade.on("rejected", (m) => {
	said.textContent = m.reason;
});
arcade.on("roster", () => view && (renderSetup(), render()));
addEventListener("resize", render);
new ResizeObserver(() => render()).observe(stage);

/** For the tests: the view, whether this phone acts now, and the trick held on the table. */
arcade.debug = () => ({ ...(view ?? { seats: [], cards: [], legal: [] }), seat: arcade.seat ?? null, shared: arcade.shared ?? null, motions: motions.map((m) => ({ ...m })), myMove: myMove(), holding: !!holdTrick, host: amHost(), kept: lastHouse && { ...lastHouse }, busy: held(), late });
