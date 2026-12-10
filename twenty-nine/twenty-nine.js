// twenty-nine/twenty-nine.js — 29. An SDK v2 managed game.
//
// The rules are twenty-nine-rules.js `game()`: the platform runs them on the
// host, sends each phone its view (its own cards, the trump only to the
// bidder until it is shown), plays the bot seats, shows the turn-wait banner,
// reports the result, draws the end card with PLAY AGAIN and hands the game
// to the heir if the host leaves. This file is the table.
//
// ## The table
//
// You sit at the bottom, your partner at the top, the other side left and
// right, in the order play goes round. Each seat says its name, its mark, its
// side, how many cards it holds, and whether it dealt or bid. The trick is in
// the middle; a finished trick stays a moment, saying who took it. The bid,
// the trump (or that it is still hidden) and the score are above the table.
//
// The cards are drawn here in markup and SVG from the theme: the four suits'
// shapes, hearts and diamonds in the theme's first player colour, spades and
// clubs in ink, so a suit reads by its shape first; an index in two corners.
//
// The table at a glance (Lokesh, 2026-12-07: "improvise the ui/ux of card
// games"): the trick on a felt (cards.js `cd-felt`), each played card edged
// in its player's colour, the winner glowing before the sweep; a ring round
// the seat whose turn it is; a round D on the dealer, a "bid 18" chip on the
// bidder; the trump at the top left, its suit once this phone knows it, a
// face-down card (`cd-back`) until then, a SHOW TRUMP button when it may be
// asked for. Your hand is fanned (`cardDrag.fan`), what does not play now
// sitting lower, and a tap on such a card says why ("Follow suit: ♠") from
// this phone's view (the host still decides). SORT and LAST TRICK sit in the
// table's bottom corners; a tap on the trick also shows the last one.
//
// The seventh card (Lokesh, 2026-12-08; a house rule, on unless the host
// turns it off, 2026-12-10): the bidder picks the trump by
// tapping a card to lay aside, or SEVENTH CARD under the hand; then the
// trump is hidden from the bidder too: the badge shows a face-down card for
// everyone, and the bidder holds the seventh card face down (-1 in the view).

//
// The rules (the pair, the seventh card, the hands to win) are asked only before the first
// game (Lokesh, 2026-11-23, as Ludo): PLAY AGAIN deals straight away with
// them; at the end the host's phone says "Next game: … · CHANGE"; and they are
// kept on the host's phone ("house" in the game's storage), so a one-tap
// start with bots deals with them straight away.

const TN = twentyNineRules;
// The host's last rules, from this phone's storage (cleaned by the rules).
let lastHouse = null;
arcade.init.then((m) => {
	const h = m?.storage?.house;
	if (h && typeof h === "object") lastHouse = h;
});
const rules = TN.game({ isHost: (id) => id === arcade.party?.host, last: () => lastHouse });
arcade.managed(rules);

const style = document.createElement("style");
style.textContent = `
	.g-stage { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; gap: 6px;
		padding: calc(env(safe-area-inset-top) + 56px) max(8px, env(safe-area-inset-right))
			max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left)); box-sizing: border-box; overflow: hidden; }
	.tn-status { font-family: var(--font-display); font-size: clamp(0.95rem, 3.6vw, 1.2rem); color: var(--accent); text-shadow: 0 0 8px var(--glow);
		text-align: center; line-height: 1.3; min-height: 1.4em; }
	.tn-status small { display: block; font-family: var(--font-body); font-size: 0.8rem; color: var(--ink-2); text-shadow: none; }
	.tn-board { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; font-size: 0.8rem; color: var(--ink-2); max-width: 640px; }
	.tn-board b { color: var(--ink); font-family: var(--font-mono); }
	.tn-mid { flex: 1 1 auto; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; }
	.tn-table { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows: auto auto auto; align-items: center;
		justify-items: center; gap: 4px; width: 100%; max-width: 520px; }
	.tn-seat { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 6px; border-radius: 10px; border: 1px solid var(--rule);
		background: var(--surface); font-size: 0.8rem; color: var(--ink-2); max-width: 100%; box-sizing: border-box; min-width: 0; }
	.tn-seat .nm { display: inline-flex; align-items: center; gap: 4px; color: var(--ink); font-weight: 600; max-width: 100%; }
	.tn-seat .nm span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 6.5em; }
	.tn-seat .nm svg { width: 16px; height: 16px; flex: none; }
	.tn-seat .tags { display: flex; gap: 4px; flex-wrap: wrap; justify-content: center; }
	/* A number in a box has room round it (Lokesh, 2026-12-08: "increase the padding for the numbers and the box around it"): centred, never squeezed. */
	.tn-seat .tag { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; box-sizing: border-box; font-family: var(--font-mono); font-size: 0.75rem;
		line-height: 1.2; padding: 3px 7px; border-radius: 5px; border: 1px solid var(--rule); color: var(--ink-2); font-variant-numeric: tabular-nums; }
	.tn-seat .tag.bid { border-color: var(--accent-2); background: var(--accent-2); color: var(--on-accent-2); font-weight: 700; border-radius: 999px; padding: 3px 9px; }
	.tn-seat .tag.n { gap: 4px; }
	.tn-mini.cd-back { display: inline-block; width: 10px; height: 14px; border-width: 1px; border-radius: 2px; box-shadow: none; box-sizing: border-box; flex: none; }
	/* Whose turn: a ring round the seat, breathing out (still under reduced motion). */
	.tn-seat.on { border: 2px solid var(--accent); box-shadow: 0 0 0 3px color-mix(in oklch, var(--accent) 35%, transparent), 0 0 14px var(--glow); padding: 3px 5px; }
	.tn-seat.on::after { content: ""; position: absolute; inset: -7px; border-radius: 15px; border: 2px solid var(--accent); pointer-events: none; animation: tn-ring 1.4s ease-out infinite; }
	@keyframes tn-ring { from { opacity: 0.9; transform: scale(0.97); } to { opacity: 0; transform: scale(1.1); } }
	.tn-seat.on .nm::before { content: "▸"; color: var(--accent); }
	.tn-seat.gone { opacity: 0.6; }
	/* The dealer's button, as on a poker table. */
	.tn-d { position: absolute; left: -8px; top: -8px; width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; border: 2px solid var(--ink);
		background: var(--surface); color: var(--ink); font: 800 12px/16px var(--font-display); text-align: center; box-shadow: 0 1px 3px var(--scrim); z-index: 1; }
	.tn-trick { position: relative; width: var(--tw); height: var(--th); --pad: 4px; }
	.tn-trick[role="button"] { cursor: pointer; }
	.tn-trick:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
	.tn-slot { position: absolute; width: var(--cw); height: var(--ch); }
	.tn-slot.s0 { left: calc(50% - var(--cw) / 2); bottom: var(--pad); }
	.tn-slot.s2 { left: calc(50% - var(--cw) / 2); top: var(--pad); }
	.tn-slot.s1 { left: var(--pad); top: calc(50% - var(--ch) / 2); }
	.tn-slot.s3 { right: var(--pad); top: calc(50% - var(--ch) / 2); }
	/* A played card carries its player's colour as its edge. */
	/* No pop of its own: a card comes in flying from its player (cardDrag.arrive), and the others already down stay still. */
	.tn-slot .tn-face { width: 100%; height: 100%; border: 2.5px solid var(--seat, var(--rule)); }
	.tn-slot.win .tn-face { box-shadow: 0 0 0 3px var(--accent), 0 0 16px var(--glow); }
	.tn-trick.held .tn-slot.win .tn-face { animation: tn-win 0.45s ease-in-out 3 alternate; }
	@keyframes tn-win { from { box-shadow: 0 0 0 2px var(--accent), 0 0 6px var(--glow); transform: none; } to { box-shadow: 0 0 0 4px var(--accent), 0 0 26px 6px var(--glow); transform: scale(1.07); } }
	@media (prefers-reduced-motion: reduce) { .tn-trick.held .tn-slot.win .tn-face, .tn-seat.on::after { animation: none; } }
	.tn-trick.peek .tn-slot { filter: saturate(0.7) brightness(0.93); }
	.tn-took { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: 0.8rem; color: var(--ink); background: var(--surface);
		border: 1px solid var(--accent); border-radius: 8px; padding: 3px 8px; font-variant-numeric: tabular-nums; white-space: nowrap; z-index: 2; }
	.tn-aside { display: inline-flex; align-items: center; gap: 4px; font-size: 0.75rem; color: var(--ink-2); }
	.tn-aside .mini.cd-back { width: 14px; height: 20px; border-width: 1px; border-radius: 3px; box-shadow: none; box-sizing: border-box; }
	/* The corners of the table: the trump (top left), SORT and LAST TRICK (bottom). */
	.tn-trump { display: flex; align-items: center; gap: 5px; padding: 3px 7px; min-width: 44px; min-height: 44px; max-width: 100%; box-sizing: border-box;
		border-radius: 10px; border: 1px solid var(--rule); background: var(--surface); color: var(--ink-2); font: 700 0.75rem/1.1 var(--font-display); text-align: left; }
	.tn-trump svg { width: 28px; height: 28px; flex: none; }
	.tn-trump .back { position: relative; width: 24px; height: 34px; flex: none; display: grid; place-items: center; box-sizing: border-box; }
	.tn-trump .back b { font: 800 14px/18px var(--font-display); color: var(--ink); background: var(--surface); border-radius: 50%; width: 18px; height: 18px; text-align: center; }
	.tn-trump .face { position: relative; display: grid; place-items: center; }
	.tn-trump .lock { position: absolute; right: -6px; bottom: -3px; width: 14px; height: 14px; color: var(--ink-2); background: var(--surface); border-radius: 50%; }
	.tn-trump.known { border-color: var(--accent-2); }
	button.tn-trump { cursor: pointer; border: 2px solid var(--accent); color: var(--ink); position: relative; }
	button.tn-trump::after { content: ""; position: absolute; inset: -5px; border-radius: 13px; border: 2px solid var(--accent); pointer-events: none; animation: tn-ring 1.4s ease-out infinite; }
	@media (prefers-reduced-motion: reduce) { button.tn-trump::after { animation: none; } }
	.tn-tool { min-width: 44px; min-height: 44px; max-width: 100%; padding: 2px 8px; border-radius: 10px; border: 2px solid var(--rule); background: var(--surface);
		color: var(--ink); font: 700 0.75rem/1.15 var(--font-display); cursor: pointer; box-sizing: border-box; }
	.tn-tool[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
	.tn-said { font-size: 0.85rem; color: var(--ink-2); text-align: center; min-height: 1.3em; max-width: 520px; }
	.tn-said.why { color: var(--ink); font-weight: 700; animation: tn-why 0.3s ease-out; }
	@keyframes tn-why { from { transform: scale(1.08); } }
	@media (prefers-reduced-motion: reduce) { .tn-said.why { animation: none; } }
	.tn-bar { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; align-items: center; min-height: 44px; max-width: 520px; }
	.tn-btn { min-width: 64px; min-height: 44px; padding: 0 14px; border-radius: 10px; border: 2px solid var(--accent); background: var(--surface);
		color: var(--ink); font: 700 0.9rem var(--font-display); cursor: pointer; }
	.tn-btn.go { background: var(--accent-2); border-color: var(--accent-2); color: var(--on-accent-2); }
	.tn-btn:disabled { opacity: 0.5; cursor: default; }
	.tn-bids { display: grid; grid-template-columns: repeat(auto-fill, 44px); gap: 5px; justify-content: center; width: 100%; max-width: 360px; }
	.tn-bids .tn-btn { min-width: 44px; width: 44px; padding: 0; font-family: var(--font-mono); }
	.tn-hand { width: 100%; max-width: 640px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 0 10px; }
	.tn-row { display: flex; justify-content: center; }
	.tn-card { position: relative; flex: none; padding: 0; border: 0; background: none; cursor: pointer; height: var(--hh); }
	.tn-card .tn-face { position: absolute; left: 0; top: 0; width: var(--hw); height: var(--hh); transition: transform 0.12s; }
	.tn-card.ok .tn-face { transform: translateY(-7px); box-shadow: 0 0 0 2px var(--accent), 0 0 14px var(--glow); }
	.tn-card[aria-disabled="true"] { cursor: grab; }
	/* A card that does not play now is dimmed, never see-through (Lokesh, 2026-12-08: "cards should be opaque"). */
	.tn-card[aria-disabled="true"] .tn-face { filter: saturate(0.5) brightness(0.88); }
	.tn-card:focus-visible { outline: none; }
	.tn-card:focus-visible .tn-face { outline: 3px solid var(--accent); outline-offset: 2px; }
	.tn-face { position: relative; box-sizing: border-box; border-radius: 8px; border: 1.5px solid var(--rule); background-color: var(--surface); color: var(--suit);
		box-shadow: 0 1px 3px var(--scrim); overflow: hidden; }
	/* Indices in two corners: rank and suit top left, and turned round bottom right. */
	.tn-face .ix { position: absolute; left: 4px; top: 3px; display: flex; flex-direction: column; align-items: center; line-height: 1; font: 700 15px var(--font-display); color: var(--suit); }
	.tn-face .ix.end { left: auto; top: auto; right: 4px; bottom: 3px; transform: rotate(180deg); }
	.tn-face .ix svg { width: 13px; height: 13px; margin-top: 2px; }
	.tn-face .mid { position: absolute; inset: 24% 20%; display: grid; place-items: center; }
	.tn-face .mid svg { width: 80%; height: auto; max-height: 100%; }
	.tn-face .pts { position: absolute; left: 4px; bottom: 2px; font: 600 12px var(--font-mono); color: var(--ink-2); }
	.tn-face.laid { outline: 2px dashed var(--accent-2); outline-offset: -5px; }
	.tn-sheet { position: absolute; inset: 0; display: grid; place-items: center; background: var(--scrim); z-index: 5; padding: 64px 12px 12px; }
	.tn-panel { background: var(--surface); border: 2px solid var(--accent); border-radius: 14px; padding: 16px; width: min(100%, 360px); box-shadow: 0 0 24px var(--glow);
		display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; max-height: 100%; overflow: auto; }
	.tn-panel h2 { margin: 0; font: 700 1.1rem var(--font-display); color: var(--accent); text-align: center; }
	.tn-panel p { margin: 0; font-size: 0.85rem; color: var(--ink-2); text-align: center; }
	.tn-opt { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 56px; padding: 6px 10px; border-radius: 10px; border: 2px solid var(--rule);
		background: var(--surface-2); color: var(--ink); text-align: left; cursor: pointer; font: inherit; }
	.tn-opt .t { flex: 1; display: flex; flex-direction: column; gap: 2px; }
	.tn-opt .t b { font: 700 0.95rem var(--font-display); }
	.tn-opt .t small { font-size: 0.8rem; color: var(--ink-2); }
	.tn-opt .sw { flex: none; min-width: 3.2em; text-align: center; padding: 4px 6px; border-radius: 999px; border: 2px solid var(--ink-3); font: 700 0.8rem var(--font-mono); color: var(--ink-2); }
	.tn-opt[aria-pressed="true"] { border-color: var(--accent); }
	.tn-opt[aria-pressed="true"] .sw { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
	.tn-opt:disabled, .tn-goal:disabled { cursor: default; opacity: 0.85; }
	.tn-goals { display: flex; gap: 8px; justify-content: center; align-items: center; flex-wrap: wrap; font-size: 0.85rem; color: var(--ink); }
	.tn-goal { min-width: 52px; min-height: 44px; border-radius: 10px; border: 2px solid var(--rule); background: var(--surface-2); color: var(--ink);
		font: 700 1rem var(--font-mono); cursor: pointer; }
	.tn-goal[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
	/* The end: what the next game will be, and CHANGE (the host's), at the top, clear of the shell's tucked end card. */
	.tn-next { position: absolute; left: max(8px, env(safe-area-inset-left)); right: max(8px, env(safe-area-inset-right)); top: calc(env(safe-area-inset-top) + 56px);
		z-index: 4; display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; border-radius: 12px; border: 2px solid var(--accent);
		background: var(--surface); box-shadow: 0 0 18px var(--glow); font-size: 0.85rem; color: var(--ink-2); max-width: 520px; margin: 0 auto; box-sizing: border-box; }
	.tn-next[hidden] { display: none; }
	.tn-next-line { display: flex; align-items: center; justify-content: space-between; gap: 6px 10px; flex-wrap: wrap; }
	.tn-next-line b { color: var(--ink); font-weight: 600; }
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

function face(id) {
	const suit = TN.suitOf(id);
	const f = el("div", "tn-face");
	f.style.setProperty("--suit", SUIT_VAR[suit]);
	const ix = el("span", "ix", TN.rankOf(id));
	ix.append(svg(SUIT_ART[suit]));
	const end = ix.cloneNode(true);
	end.classList.add("end");
	const mid = el("div", "mid");
	mid.append(svg(SUIT_ART[suit]));
	f.append(mid, ix, end);
	const p = TN.pointsOf(id);
	if (p) f.append(el("span", "pts", `${p}pt`));
	f.setAttribute("aria-hidden", "true");
	return f;
}
const MARKS = [
	'<circle cx="8" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/>',
	'<path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
	'<path d="M8 3.5l4.5 8h-9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
	'<path d="M8 3l5 5-5 5-5-5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
];
// A seat's mark is its player's colour (the platform's seat colours: picked
// in the party, no two alike; seat order on an older shell), with its own
// shape inside, so seats never differ by colour alone. Suits keep theirs.
let seatCols = [];
const seatIdx = (seat) => seatCols[seat] ?? seat % 8;
const seatVar = (seat) => `var(--p${seatIdx(seat) + 1})`;
function seatMark(seat) {
	const m = svg(`<circle cx="8" cy="8" r="7.5" fill="var(--p${seatIdx(seat) + 1})"/><g style="color: var(--bg)">${MARKS[seat % 4]}</g>`, "0 0 16 16");
	m.dataset.mark = String(seat);
	return m;
}

// ------------------------------------------------------------- the page

const stage = el("div", "g-stage");
const statusEl = el("div", "tn-status");
statusEl.setAttribute("role", "status");
const board = el("div", "tn-board");
const mid = el("div", "tn-mid");
const tableEl = el("div", "tn-table");
const trickEl = el("div", "tn-trick cd-felt");
trickEl.setAttribute("aria-label", "The trick");
const said = el("div", "tn-said");
said.setAttribute("aria-live", "polite");
const bar = el("div", "tn-bar");
mid.append(tableEl, said, bar);
const handEl = el("div", "tn-hand");
handEl.setAttribute("aria-label", "Your cards");
const nextEl = el("div", "tn-next");
nextEl.hidden = true;
nextEl.setAttribute("aria-label", "The next game");
stage.append(statusEl, board, mid, handEl, nextEl);
document.body.append(stage);

// Picking cards up (cards.js, a copy of shared/cards.js; Lokesh, 2026-12-06):
// drag a card along the hand to put it where you like, or onto the trick to
// play it. A tap still plays. The order is this phone's own, kept for the
// match; cards it has not placed go in by suit.
let handOrder = null;
const handOrders = new Map(); // on a shared phone, each seat's own order while another holds it
let dealing = false; // the next hand drawn is dealt in
let handLate = false; // a re-render held while a card is in the air
const drag = cardDrag({
	hand: handEl,
	card: ".tn-card",
	group: ".tn-row",
	targets: () => [{ el: trickEl, name: "trick", accepts: (id) => view?.phase === "play" && myTurn() && view.legal.includes(Number(id)) }],
	onDrop: (id) => {
		droppedKey = `${view.hand}:${me()}:${Number(id)}`;
		arcade.act({ play: Number(id) });
		return true;
	},
	onArrange: (groups) => {
		handOrder = groups.flat().map(Number).filter((id) => id !== view?.aside);
	},
	onEnd: () => {
		handLate = false;
		render();
	},
});
let sheet = null;

let view = null;
let shownLog = 0;
let holdTrick = null; // the trick just taken, shown a moment
let holdTimer = 0;
let nextTimer = 0;
const HOLD_MS = 1500;
const NEXT_MS = 6000;

const amHost = () => arcade.party?.host === arcade.party?.self;
const me = () => (view && view.you >= 0 ? view.you : 0);
/** Where seat `i` sits on this phone: 0 bottom (you), 1 left, 2 top, 3 right. */
const place = (i) => (i - me() + 4) % 4;
// People beside you (docs/sdk-v2.md "People on the host's phone"; Lokesh,
// 2026-12-08): with "sameDevice": "private" the platform plays this phone's
// seats in turn, sends the view of the seat whose hands the phone is in, and
// puts its pass cover up between two people. So "you" is that seat: the
// table names it ("Player 2's turn"), never "you", while the phone is shared.
const sharing = () => (arcade.shared?.length ?? 0) > 1;
const seatName = (i) => {
	const id = view?.seats[i];
	return arcade.party?.members?.find((p) => p.id === id)?.name || `Player ${i + 1}`;
};
const nameOf = (i) => (view && i === view.you && !sharing() ? "You" : seatName(i));
/** "YOUR TURN", or "PLAYER 2'S TURN" on a shared phone. */
const yours = (what) => (sharing() ? `${seatName(view.you).toUpperCase()}'S ${what}` : `YOUR ${what}`);
const sideName = (side) => (view && view.you >= 0 && !sharing() ? (side === TN.sideOf(view.you) ? "Your side" : "Their side") : side === 0 ? "Seats 1 & 3" : "Seats 2 & 4");
const myTurn = () => !!view && view.you >= 0 && view.turn === view.you && ["bid", "trump", "play"].includes(view.phase);

function tell(e) {
	const who = nameOf(e.seat);
	if (e.kind === "deal") return `Hand ${e.hand}: ${who} dealt.`;
	if (e.kind === "bid") return `${who} bid ${e.bid}.`;
	if (e.kind === "pass") return `${who} passed.`;
	if (e.kind === "won") return `${who} won the bid at ${e.bid}.`;
	if (e.kind === "trump") return e.seventh ? `${who} chose the seventh card.` : `${who} laid the trump aside.`;
	if (e.kind === "reveal") return e.by === e.seat ? `${who} showed the trump: ${TN.SUIT_NAMES[e.suit]}.` : `${who} asked: the trump is ${TN.SUIT_NAMES[e.suit]}.`;
	if (e.kind === "pair") return `${who} showed the pair: the bid is now ${e.to}.`;
	if (e.kind === "play") return `${who} played ${TN.rankOf(e.card)} of ${TN.SUIT_NAMES[TN.suitOf(e.card)]}.`;
	if (e.kind === "trick") return `${who} took the trick${e.points ? ` (+${e.points})` : ""}.`;
	if (e.kind === "hand") return e.made ? `Bid made: ${e.points} of ${e.bid}.` : `Bid missed: ${e.points} of ${e.bid}.`;
	return "";
}

function renderStatus() {
	let main = "";
	let sub = "";
	const v = view;
	if (v.phase === "setup") {
		main = "29";
		sub = amHost() ? "Pick the rules, then deal" : "The host is picking the rules";
	} else if (v.phase === "bid") {
		main = myTurn() ? (v.mustBid ? `${sharing() ? seatName(v.you).toUpperCase() : "YOU"} MUST BID 16` : yours("BID")) : `${nameOf(v.turn)} to bid`;
		sub = v.high ? `Highest: ${v.high} by ${nameOf(v.highBy)}` : "Bids from 16 to 28";
	} else if (v.phase === "trump") {
		main = myTurn() ? (sharing() ? `${seatName(v.you).toUpperCase()}: PICK THE TRUMP` : "PICK THE TRUMP") : `${nameOf(v.bidder)} picks the trump`;
		sub = myTurn() ? (v.house.seventh === false ? "Tap a card to lay it aside" : "Tap a card to lay it aside, or take the SEVENTH CARD") : "It stays hidden until someone asks";
	} else if (v.phase === "play") {
		if (myTurn()) main = v.mustTrump === v.you ? (sharing() ? `${seatName(v.you).toUpperCase()}: PLAY A TRUMP` : "PLAY A TRUMP") : yours("TURN");
		else main = `${nameOf(v.turn)} to play`;
		sub = `Trick ${Math.min(8, v.trickNo + 1)} of 8 · ${sideName(TN.sideOf(v.bidder))} need ${v.bid}`;
	} else if (v.phase === "hand-over" || v.phase === "over") {
		const o = v.outcome;
		main = v.phase === "over" ? (v.you >= 0 && !sharing() && TN.sideOf(v.you) === (v.score[0] > v.score[1] ? 0 : 1) ? "YOUR SIDE WINS!" : `${sideName(v.score[0] > v.score[1] ? 0 : 1).toUpperCase()} WIN`) : o.made ? "BID MADE" : "BID MISSED";
		sub = `${sideName(o.side)} took ${o.points} of ${o.bid}`;
	}
	statusEl.replaceChildren(document.createTextNode(main), el("small", "", sub));
}

function renderBoard() {
	const v = view;
	const parts = [];
	const score = el("span", "");
	const mine = v.you >= 0 ? TN.sideOf(v.you) : 0;
	score.append(document.createTextNode(`${sideName(mine)} `), el("b", "", String(v.score[mine])), document.createTextNode(` – `), el("b", "", String(v.score[1 - mine])), document.createTextNode(` ${sideName(1 - mine).toLowerCase()} · first to ${v.house.goal}`));
	parts.push(score);
	// The trump is the badge on the table (trumpBadge); the board says the bid.
	if (v.bidder >= 0 && v.phase !== "bid") {
		const t = el("span", "tr");
		t.append(document.createTextNode("Bid "), el("b", "", String(v.bid)));
		parts.push(t);
	}
	if (v.phase === "play" || v.phase === "hand-over" || v.phase === "over") {
		const p = el("span", "");
		p.append(document.createTextNode("Points "), el("b", "", String(v.points[mine])), document.createTextNode(" – "), el("b", "", String(v.points[1 - mine])));
		parts.push(p);
	}
	board.replaceChildren(...parts);
}

function seatBox(i) {
	const v = view;
	const box = el("div", `tn-seat${v.turn === i && playing() ? " on" : ""}${v.gone[i] ? " gone" : ""}`);
	box.dataset.seat = String(i);
	const nm = el("div", "nm");
	nm.append(seatMark(i), el("span", "", nameOf(i)));
	const tags = el("div", "tags");
	if (i !== v.you) {
		// Its cards, face down: a back and how many.
		const n = el("span", "tag n");
		n.append(el("span", "tn-mini cd-back"), document.createTextNode(String(v.counts[i])));
		n.title = `${v.counts[i]} cards`;
		tags.append(n);
	}
	if (v.dealer === i) {
		const d = el("span", "tn-d", "D");
		d.dataset.dealer = "1";
		box.append(d);
	}
	if (v.phase === "bid") {
		const said = [...v.bids].reverse().find((b) => b.seat === i);
		if (said) tags.append(el("span", `tag${said.bid ? " bid" : ""}`, said.bid ? `bid ${said.bid}` : "pass"));
	} else if (v.bidder === i) tags.append(el("span", "tag bid", `bid ${v.bid}`));
	if (v.bidder === i && v.aside != null) {
		const a = el("span", "tn-aside");
		a.append(el("span", "mini cd-back"), document.createTextNode("trump"));
		tags.append(a);
	}
	box.append(nm, tags);
	box.title = `${nameOf(i)} — ${sideName(TN.sideOf(i))}${i !== v.you ? `, ${v.counts[i]} cards` : ""}${v.dealer === i ? ", the dealer" : ""}`;
	return box;
}
const playing = () => ["bid", "trump", "play"].includes(view.phase);

function renderTable() {
	const v = view;
	if (v.phase === "setup") {
		tableEl.replaceChildren();
		return;
	}
	const at = [0, 1, 2, 3].map((k) => (me() + k) % 4); // bottom, left, top, right
	const blank = () => el("div", "");
	trickEl.replaceChildren();
	if (!canPeek()) peek = false;
	const peeking = peek && !holdTrick;
	const showing = holdTrick ?? (peeking ? v.lastTrick : { cards: v.trick, winner: null });
	trickEl.classList.toggle("held", !!holdTrick);
	trickEl.classList.toggle("peek", peeking);
	const arriving = [];
	for (const p of showing.cards) {
		const slot = el("div", `tn-slot s${place(p.seat)}${showing.winner === p.seat ? " win" : ""}`);
		slot.dataset.seat = String(p.seat);
		slot.dataset.card = String(p.card);
		slot.style.setProperty("--seat", seatVar(p.seat));
		slot.append(face(p.card));
		trickEl.append(slot);
		if (peeking) continue;
		// A card new to the trick flies in from its player's seat (yours,
		// dragged, already flew there: cards.js).
		const key = `${v.hand}:${p.seat}:${p.card}`;
		if (!onTable.has(key)) {
			onTable.add(key);
			if (key !== droppedKey) arriving.push([slot, p.seat]);
		}
	}
	if (holdTrick) trickEl.append(el("div", "tn-took", `${nameOf(holdTrick.winner)}${holdTrick.points ? ` +${holdTrick.points}` : ""}`));
	else if (peeking) trickEl.append(el("div", "tn-took", `Last: ${nameOf(v.lastTrick.winner)}${v.lastTrick.points ? ` +${v.lastTrick.points}` : ""}`));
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
	tableEl.replaceChildren(trumpBadge(), seatBox(at[2]), blank(), seatBox(at[1]), trickEl, seatBox(at[3]), sortTool(), seatBox(at[0]), peekTool());
	// Yours from where it was in your hand; another's face down from their seat, turned face up on the way.
	// Several at once (played while the last trick was still on show): one after another, in the order played.
	arriving.forEach(([slot, seat], k) => {
		const mine = seat === me();
		const card = Number(slot.dataset.card);
		noted("play", seat, mine ? "hand" : "seat", "trick", cardDrag.arrive(slot, mine ? (handWas.get(card) ?? handEl) : handSpot(seat), { flip: !mine, ms: 360, delay: k * 300 }));
	});
}
/** The trump, top left: its suit once this phone knows it; a face-down card until then, which asks for it when that is allowed. */
function trumpBadge() {
	const v = view;
	if (v.bidder < 0 || v.phase === "bid") return el("div", "");
	const ask = v.phase === "play" && myTurn() && v.canReveal;
	const b = el(ask ? "button" : "div", `tn-trump${v.trump ? " known" : ""}`);
	b.dataset.trump = v.trump ?? "hidden";
	if (v.trump) {
		const f = el("span", "face");
		const g = svg(SUIT_ART[v.trump]);
		g.style.color = SUIT_VAR[v.trump];
		f.append(g);
		if (!v.revealed) {
			const lock = svg(LOCK);
			lock.classList.add("lock");
			f.append(lock);
		}
		b.append(f, document.createTextNode(ask ? "SHOW" : v.revealed ? "TRUMP" : "ONLY YOU"));
		b.title = `The trump: ${TN.SUIT_NAMES[v.trump]}${v.revealed ? "" : " (only you know it)"}`;
	} else {
		const back = el("span", "back cd-back");
		back.append(el("b", "", "?"));
		b.append(back, document.createTextNode(ask ? "SHOW" : "TRUMP"));
		b.title = ask ? "Show the trump" : v.seventh && !v.revealed ? "The trump is hidden: the seventh card, unseen by all" : "The trump is hidden";
	}
	if (ask) {
		b.type = "button";
		b.setAttribute("aria-label", "Show the trump");
		b.addEventListener("click", () => arcade.act({ reveal: true }));
	} else {
		b.setAttribute("role", "img");
		b.setAttribute("aria-label", b.title);
	}
	return b;
}
const LOCK = '<rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>';

// SORT: the hand by suit, then rank, forgetting how this phone arranged it.
function sortTool() {
	const v = view;
	if (!playing() || v.you < 0 || v.cards.length < 2) return el("div", "");
	const b = el("button", "tn-tool tn-sort", "SORT");
	b.type = "button";
	b.setAttribute("aria-label", "Sort your cards by suit, then rank");
	b.addEventListener("click", () => {
		handOrder = null;
		glide(handEl, renderHand);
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
	const b = el("button", "tn-tool tn-peek", peek ? "CLOSE" : "LAST TRICK");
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
function whyNot(id) {
	const v = view;
	if (!playing() || v.you < 0) return null;
	if (!myTurn()) return v.phase === "bid" ? `The bidding first: ${nameOf(v.turn)} to bid` : v.phase === "trump" ? `${nameOf(v.bidder)} is picking the trump` : `Not your turn: ${nameOf(v.turn)} to play`;
	if (v.phase === "bid") return "Bid or pass first: the cards play after the bidding";
	if (id === -1) return "The seventh card comes back when the trump is shown";
	if (id === v.aside) return "The laid-aside trump comes back when the trump is shown";
	if (v.mustTrump === v.you && v.trump) return `You asked for the trump: play a ${TN.SUIT_MARKS[v.trump]}`;
	const led = v.trick.length ? TN.suitOf(v.trick[0].card) : null;
	if (led && v.cards.some((c) => TN.suitOf(c) === led)) return `Follow suit: ${TN.SUIT_MARKS[led]}`;
	return "That card does not play now";
}
let whyTimer = 0;
function explain(id) {
	const why = whyNot(id);
	if (!why) return;
	said.textContent = why;
	said.classList.remove("why");
	void said.offsetWidth; // the flash again on a second tap
	said.classList.add("why");
	arcade.haptic?.(8);
	clearTimeout(whyTimer);
	whyTimer = setTimeout(() => said.classList.remove("why"), 2500);
}
/** A seat's box on the table, for a card to fly from or to. */
const seatEl = (i) => tableEl.querySelector(`.tn-seat[data-seat="${i}"]`);
/** A card on the table's size (the trick's). */
const cardSize = () => {
	const w = parseFloat(stage.style.getPropertyValue("--cw")) || 50;
	return { width: w, height: w * 1.42 };
};
/** Where seat `i` holds its cards: the little back by its count (yours: your hand). */
const handSpot = (i) => (i === me() ? handEl : (seatEl(i)?.querySelector(".tag.n .tn-mini") ?? seatEl(i)));
// Where each of your cards stood before this view, for one played by a tap to fly from.
let handWas = new Map();
// For the tests: what was set moving, newest last ({ kind, seat, from, to, ran }).
const motions = [];
function noted(kind, seat, from, to, ran) {
	motions.push({ kind, seat, from, to, ran: !!ran });
	if (motions.length > 60) motions.shift();
}
/**
 * The trump's moves, seen by everyone (Lokesh, 2026-12-08: "show the
 * animation of the other placing, picking cards"): the bidder's card laid
 * aside (or the seventh card) flies face down from their seat onto the trump
 * badge; when the trump is shown the badge turns over, and the card laid
 * aside goes back to the bidder's hand (when it was asked for, not played);
 * a pair shown rises from its player's hand, the K and Q of trump face up
 * for a moment, and goes back.
 */
function showTrump(e, before, delay) {
	const v = view;
	const badge = tableEl.querySelector(".tn-trump");
	if (e.kind === "trump") {
		if (e.seat === v.you || !badge) return 0;
		const back = badge.querySelector(".back") ?? badge;
		noted("aside", e.seat, "seat", "trump", cardDrag.arrive(back, handSpot(e.seat), { delay, ms: 380 }));
		return 380;
	}
	if (e.kind === "reveal") {
		if (!badge) return 0;
		noted("reveal", e.by, "trump", "trump", cardDrag.arrive(badge.querySelector(".face") ?? badge, badge, { delay, flip: true, ms: 420 }));
		// Asked for (not played): the card laid aside goes back to the bidder's hand.
		// (It is played only as the bidder's last card: their hand was empty.)
		const played = e.seat === e.by && before.counts[e.by] === 0;
		if (played || e.by === v.you) return 420;
		noted("return", e.by, "trump", "seat", cardDrag.depart(badge, handSpot(e.by), { delay: delay + 420, ms: 360, size: cardSize() }));
		return 780;
	}
	if (e.kind === "pair" && v.trump) {
		const ids = [TN.cardOf(v.trump, "K"), TN.cardOf(v.trump, "Q")];
		const { width: w } = cardSize();
		const t = trickEl.getBoundingClientRect();
		ids.forEach((id, k) => {
			const at = { left: t.left + t.width / 2 - w * (k ? 0.15 : 0.85), top: t.top + t.height / 2 - w * 0.71, width: w, height: w * 1.42 };
			const mine = e.seat === v.you;
			const from = mine ? (handEl.querySelector(`.tn-card[data-card="${id}"]`) ?? handEl) : handSpot(e.seat);
			noted("pair", e.seat, mine ? "hand" : "seat", "table", cardDrag.depart(from, at, { face: face(id), delay: delay + k * 90, ms: 340, hold: 900, back: true, flip: mine ? false : "up", size: cardSize() }));
		});
		return 0; // over the table, while play goes on
	}
	return 0;
}
// The trick's cards already shown (so only a new one flies in), and the one
// this phone just dropped there by hand.
const onTable = new Set();
let droppedKey = null;

function renderBar() {
	const v = view;
	bar.replaceChildren();
	bar.className = "tn-bar";
	if (v.phase === "bid" && myTurn()) {
		bar.className = "tn-bids";
		for (let n = v.minBid; n <= TN.MAX_BID; n++) {
			const b = el("button", "tn-btn", String(n));
			b.type = "button";
			b.dataset.bid = String(n);
			b.setAttribute("aria-label", `Bid ${n}`);
			b.addEventListener("click", () => arcade.act({ bid: n }));
			bar.append(b);
		}
		if (!v.mustBid) {
			const p = el("button", "tn-btn", "PASS");
			p.type = "button";
			p.style.width = "auto";
			p.style.gridColumn = "span 2";
			p.addEventListener("click", () => arcade.act({ pass: true }));
			bar.append(p);
		}
		return;
	}
	if (v.phase === "trump" && myTurn() && v.house.seventh !== false) {
		// The seventh card: the trump laid aside unseen after the second four.
		const b = el("button", "tn-btn go", "SEVENTH CARD");
		b.type = "button";
		b.dataset.seventh = "1";
		b.setAttribute("aria-label", "Seventh card: the trump is your seventh card, laid aside unseen");
		b.addEventListener("click", () => arcade.act({ seventh: true }));
		bar.append(b);
		return;
	}
	if (v.phase === "play" && myTurn()) {
		if (v.canReveal) {
			const b = el("button", "tn-btn go", "SHOW TRUMP");
			b.type = "button";
			b.addEventListener("click", () => arcade.act({ reveal: true }));
			bar.append(b);
		}
		if (v.canPair) {
			const b = el("button", "tn-btn go", "SHOW PAIR");
			b.type = "button";
			b.addEventListener("click", () => arcade.act({ pair: true }));
			bar.append(b);
		}
	}
	if (v.phase === "hand-over") {
		const b = el("button", "tn-btn go", "NEXT HAND");
		b.type = "button";
		b.addEventListener("click", () => arcade.act({ next: v.hand }));
		bar.append(b);
	}
}

const SUIT_ORDER = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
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
function renderHand() {
	const v = view;
	if (drag.busy) return void (handLate = true);
	const bySuit = (a, b) => SUIT_ORDER[TN.suitOf(a)] - SUIT_ORDER[TN.suitOf(b)] || TN.order(a) - TN.order(b);
	let ids = cardDrag.keepOrder(handOrder, [...v.cards], bySuit);
	if (v.aside != null && v.aside >= 0) ids.push(v.aside);
	// The seventh card: in the bidder's hand face down (-1), unseen even by them.
	if (v.aside === -1 && v.seventh && v.you >= 0 && v.you === v.bidder) ids.push(-1);
	if (v.phase === "setup") ids = [];
	const picking = v.phase === "trump" && myTurn();
	const legal = new Set(picking ? v.cards : v.legal);
	const W = Math.min(handEl.clientWidth || stage.clientWidth - 16, 640);
	const GAP = 6;
	const STEP = 44;
	const flat = ids.length ? Math.floor((W - (ids.length - 1) * GAP) / ids.length) : 80;
	const cw = flat >= 60 ? Math.min(84, flat) : Math.max(56, Math.min(70, Math.floor(W / 5)));
	const perRow = Math.max(1, Math.floor((W - cw) / STEP) + 1);
	const rows = [];
	const per = Math.ceil(ids.length / Math.max(1, Math.ceil(ids.length / perRow)));
	for (let i = 0; i < ids.length; i += per) rows.push(ids.slice(i, i + per));
	const room = stage.clientHeight * 0.3 - 14 - (rows.length - 1) * 6;
	const ch = Math.round(Math.max(64, Math.min(cw * 1.42, rows.length ? room / rows.length : cw * 1.42)));
	// Held like a hand: each row in an arc; on your turn, what does not play sits lower.
	const choosing = picking || (v.phase === "play" && myTurn());
	handEl.style.setProperty("--hw", `${cw}px`);
	handEl.style.setProperty("--hh", `${ch}px`);
	handEl.replaceChildren(
		...rows.map((row) => {
			const r = el("div", "tn-row");
			const step = row.length > 1 ? Math.max(STEP, Math.min(cw + GAP, (W - cw) / (row.length - 1))) : cw;
			row.forEach((id, k) => {
				const laid = id === v.aside;
				const unseen = id === -1;
				const b = el("button", `tn-card${legal.has(id) ? " ok" : ""}`);
				b.type = "button";
				b.dataset.card = String(id);
				b.style.width = `${k === row.length - 1 ? cw : Math.min(step, cw)}px`;
				if (k < row.length - 1 && step > cw) b.style.marginRight = `${step - cw}px`;
				// Not disabled: an unplayable card can still be picked up and moved.
				b.setAttribute("aria-disabled", String(!legal.has(id)));
				b.setAttribute("aria-label", unseen ? "The seventh card, face down: the trump" : `${TN.rankOf(id)} of ${TN.SUIT_NAMES[TN.suitOf(id)]}${laid ? " (laid aside: the trump)" : ""}`);
				const f = unseen ? el("div", "tn-face cd-back") : face(id);
				if (laid) f.classList.add("laid");
				b.append(f);
				b.addEventListener("click", () => (legal.has(id) ? arcade.act(picking ? { trump: id } : { play: id }) : explain(id)));
				r.append(b);
			});
			cardDrag.fan(r, { card: ".tn-card", low: (c) => choosing && !legal.has(Number(c.dataset.card)), spread: fanSpread(row.length, (row.length - 1) * step + cw, W, ch) });
			return r;
		}),
	);
}

function sizes(w = Math.max(44, Math.min(64, Math.floor(stage.clientWidth / 6.8)))) {
	stage.style.setProperty("--cw", `${w}px`);
	stage.style.setProperty("--ch", `${Math.round(w * 1.42)}px`);
	// The felt: the four cards and a margin of cloth round them.
	stage.style.setProperty("--tw", `${Math.round(w * 2.9) + 8}px`);
	stage.style.setProperty("--th", `${Math.round(w * 1.42 * 2.35) + 8}px`);
}

// ------------------------------------------------------------ the setup

function closeSheet() {
	sheet?.remove();
	sheet = null;
}
/** An on/off house rule: its name, a line saying what it does, ON or OFF; the host's to flip. */
function ruleSwitch(rule, name, what, on, enabled, flip) {
	const b = el("button", "tn-opt");
	b.type = "button";
	b.dataset.rule = rule;
	b.setAttribute("aria-pressed", String(on));
	const t = el("span", "t");
	t.append(el("b", "", name), el("small", "", what));
	b.append(t, el("span", "sw", on ? "ON" : "OFF"));
	b.disabled = !enabled;
	b.addEventListener("click", flip);
	return b;
}
function renderSetup() {
	if (view.phase !== "setup") return closeSheet();
	const host = amHost();
	closeSheet();
	sheet = el("div", "tn-sheet");
	const panel = el("div", "tn-panel");
	panel.append(el("h2", "", "29"), el("p", "", "Seats 1 and 3 play against seats 2 and 4. Bid 16 to 28 for your side; the bidder picks a hidden trump."));
	const pair = ruleSwitch("pair", "The pair", "K and Q of trump, shown once it is out: the bid moves by 4.", view.house.pair, host, () => arcade.act({ house: { pair: !view.house.pair } }));
	const seventh = ruleSwitch("seventh", "The seventh card", "The bidder may take their seventh card, unseen, as the trump.", view.house.seventh, host, () => arcade.act({ house: { seventh: !view.house.seventh } }));
	const goals = el("div", "tn-goals");
	goals.append(el("span", "", "Hands to win:"));
	for (const g of TN.GOALS) {
		const b = el("button", "tn-goal", String(g));
		b.type = "button";
		b.dataset.goal = String(g);
		b.setAttribute("aria-pressed", String(view.house.goal === g));
		b.disabled = !host;
		b.addEventListener("click", () => arcade.act({ house: { goal: g } }));
		goals.append(b);
	}
	const go = el("button", "tn-btn go", host ? "DEAL" : "WAITING FOR THE HOST");
	go.type = "button";
	go.disabled = !host;
	go.addEventListener("click", () => arcade.act({ start: true }));
	panel.append(pair, seventh, goals, go);
	sheet.append(panel);
	stage.append(sheet);
}

// ------------------------------------------------------------ next game

let choosingNext = false;
const houseWords = (h) => `first to ${h.goal} hand${h.goal === 1 ? "" : "s"}, pair rule ${h.pair ? "on" : "off"}${h.seventh === false ? ", no seventh card" : ""}`;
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
	const change = el("button", "tn-btn tn-next-change", choosingNext ? "DONE" : "CHANGE");
	change.type = "button";
	change.setAttribute("aria-label", choosingNext ? "Done choosing the next game's rules" : "Change the next game's rules");
	change.addEventListener("click", () => {
		choosingNext = !choosingNext;
		renderNext();
	});
	const what = el("span");
	what.append(document.createTextNode("Next game: "), el("b", "", houseWords(n.house)));
	const line = el("div", "tn-next-line");
	line.append(what, change);
	if (!choosingNext) return void nextEl.replaceChildren(line);
	const pair = ruleSwitch("pair", "The pair", "K and Q of trump move the bid by 4.", n.house.pair, true, () => pickNext({ pair: !n.house.pair }));
	const seventh = ruleSwitch("seventh", "The seventh card", "The bidder may take it, unseen, as the trump.", n.house.seventh, true, () => pickNext({ seventh: !n.house.seventh }));
	const goals = el("div", "tn-goals");
	goals.setAttribute("role", "group");
	goals.setAttribute("aria-label", "Next game's hands to win");
	goals.append(el("span", "", "Hands to win:"));
	for (const g of TN.GOALS) {
		const b = el("button", "tn-goal", String(g));
		b.type = "button";
		b.dataset.goal = String(g);
		b.setAttribute("aria-pressed", String(n.house.goal === g));
		b.addEventListener("click", () => pickNext({ goal: g }));
		goals.append(b);
	}
	nextEl.replaceChildren(line, pair, seventh, goals);
}

function render() {
	if (!view) return;
	sizes();
	renderStatus();
	renderBoard();
	renderTable();
	renderBar();
	renderHand();
	renderNext();
	// The trick as large as the room in the middle allows.
	const over = [...mid.children].reduce((a, c) => a + c.offsetHeight, 0) + 8 * (mid.children.length - 1) - mid.clientHeight;
	if (over > 0) sizes(Math.max(40, Math.floor(parseFloat(stage.style.getPropertyValue("--cw")) - over / (1.42 * 2.35))));
	if (dealing && !drag.busy && view.phase !== "setup") {
		dealing = false;
		const fresh = [...handEl.querySelectorAll(".tn-card")].filter((c) => !dealt.has(`${view.hand}:${c.dataset.card}`));
		cardDrag.deal(fresh, seatEl(view.dealer) ?? tableEl);
	}
	for (const c of handEl.querySelectorAll(".tn-card")) dealt.add(`${view.hand}:${c.dataset.card}`);
}
const dealt = new Set(); // cards already dealt in, per hand

arcade.on("view", cardDrag.paced(({ state }) => {
	const before = view;
	handWas = new Map([...handEl.querySelectorAll(".tn-card")].map((c) => [Number(c.dataset.card), c.getBoundingClientRect()]));
	view = state;
	seatCols = arcade.seatColors?.(state.seats ?? []) ?? [];
	// A new deal: by suit, and dealt (the cards fly from the dealer's seat).
	if (!before || before.match !== state.match || before.hand !== state.hand) {
		handOrder = null;
		dealing = !!before;
	}
	// More cards in the hand (29 deals four, then four more after the bid): those are dealt too.
	if (before && before.hand === state.hand && state.cards.length > before.cards.length) dealing = true;
	// The phone has changed hands (people beside you, the platform's cover
	// between them): the new hand simply appears. Nothing of the last
	// person's hand moves or lingers, and each keeps their own order.
	const passed = !!before && before.you !== state.you;
	if (passed) {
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
	// A trick just taken stays on the table a moment, saying who took it.
	if (state.lastTrick && (!before?.lastTrick || before.lastTrick.n !== state.lastTrick.n || before.hand !== state.hand) && before && before.match === state.match && state.phase !== "setup") {
		holdTrick = state.lastTrick;
		clearTimeout(holdTimer);
		holdTimer = setTimeout(() => {
			// The trick is gathered and goes to whoever took it.
			const taker = holdTrick && seatEl(holdTrick.winner);
			if (taker) cardDrag.sweep(trickEl.querySelectorAll(".tn-slot"), taker);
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
	if (state.phase === "bid" && before?.phase !== "bid") holdTrick = null;
	// The last trick closes when the table moves on.
	if (peek && (!before || before.trick.length !== state.trick.length || holdTrick || state.phase !== "play")) peek = false;
	const fresh = state.log.filter((e) => e.n > shownLog);
	if (fresh.length) {
		said.classList.remove("why");
		said.textContent = fresh.slice(-2).map(tell).join(" ");
		shownLog = fresh.at(-1).n;
	}
	if (state.phase === "setup") said.textContent = "";
	// The host moves the table on to the next hand if nobody taps NEXT HAND.
	clearTimeout(nextTimer);
	if (state.phase === "hand-over" && amHost()) nextTimer = setTimeout(() => arcade.act({ next: state.hand }), NEXT_MS);
	// The rules played, kept on the host's phone for its next one-tap start.
	if (["bid", "trump", "play"].includes(state.phase) && amHost()) keepHouse(state.house);
	renderSetup();
	render();
	// The trump's moves (a first view, or a new match, just appears).
	if (before && before.match === state.match && !passed) {
		let t = 0;
		for (const e of fresh) t += showTrump(e, before, t);
	}
	if (!holdTrick) setTimeout(() => arcade.idle?.(), cardDrag.flying);
}));
arcade.on("rejected", (m) => {
	said.textContent = m.reason;
});
arcade.on("roster", () => view && (renderSetup(), render()));
addEventListener("resize", render);
new ResizeObserver(() => render()).observe(stage);

/** For the tests: the view, whether it is this phone's turn, the trick held on the table, and what was set moving. */
arcade.debug = () => ({ ...(view ?? { seats: [], cards: [], legal: [] }), seat: arcade.seat ?? null, shared: arcade.shared ?? null, motions: motions.map((m) => ({ ...m })), colors: (view?.seats ?? []).map((_, i) => seatIdx(i)), myTurn: myTurn(), holding: !!holdTrick, host: amHost(), kept: lastHouse && { ...lastHouse } });
