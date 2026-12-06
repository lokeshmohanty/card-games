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
	.br-board .vul { color: var(--accent-2); font-weight: 700; }
	.br-mid { flex: 1 1 auto; min-height: 0; width: 100%; max-width: 640px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; }
	.br-table { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; justify-items: center; gap: 4px; width: 100%; max-width: 520px; }
	.br-seat { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 3px 6px; border-radius: 10px; border: 1px solid var(--rule);
		background: var(--surface); font-size: 0.75rem; color: var(--ink-2); max-width: 100%; box-sizing: border-box; min-width: 0; }
	.br-seat .nm { display: inline-flex; align-items: center; gap: 4px; color: var(--ink); font-weight: 600; max-width: 100%; font-size: 0.8rem; }
	.br-seat .nm span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 6.5em; }
	.br-seat .nm svg { width: 16px; height: 16px; flex: none; }
	.br-seat .tags { display: flex; gap: 3px; flex-wrap: wrap; justify-content: center; }
	.br-tag { font-family: var(--font-mono); font-size: 0.75rem; padding: 0 4px; border-radius: 4px; border: 1px solid var(--rule); color: var(--ink-2); line-height: 1.35; }
	.br-tag.vul { border-color: var(--accent-2); color: var(--accent-2); font-weight: 700; }
	.br-tag.role { border-color: var(--accent); color: var(--ink); }
	.br-seat.on { border: 2px solid var(--accent); box-shadow: 0 0 10px var(--glow); padding: 2px 5px; }
	.br-seat.on .nm::before { content: "▸"; color: var(--accent); }
	.br-seat.gone { opacity: 0.6; }
	.br-trick { position: relative; width: var(--tw); height: var(--th); }
	.br-slot { position: absolute; width: var(--cw); height: var(--ch); }
	.br-slot.s0 { left: calc(50% - var(--cw) / 2); bottom: 0; }
	.br-slot.s2 { left: calc(50% - var(--cw) / 2); top: 0; }
	.br-slot.s1 { left: 0; top: calc(50% - var(--ch) / 2); }
	.br-slot.s3 { right: 0; top: calc(50% - var(--ch) / 2); }
	.br-slot .br-face { width: 100%; height: 100%; animation: br-in 0.22s ease-out; }
	.br-slot.win .br-face { box-shadow: 0 0 0 3px var(--accent), 0 0 16px var(--glow); }
	@keyframes br-in { from { transform: scale(1.15); opacity: 0.3; } }
	@media (prefers-reduced-motion: reduce) { .br-slot .br-face { animation: none; } }
	.br-took { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: 0.8rem; color: var(--ink); background: var(--surface);
		border: 1px solid var(--accent); border-radius: 8px; padding: 2px 6px; white-space: nowrap; z-index: 2; }
	/* The auction: four columns, N E S W, each headed by its player. */
	.br-auction { display: grid; grid-template-columns: repeat(4, minmax(60px, 1fr)); width: 100%; max-width: 360px; border: 1px solid var(--rule); border-radius: 10px;
		background: var(--surface); overflow: hidden; font-size: 0.85rem; }
	.br-auction .hd { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 3px 2px; background: var(--surface-2); border-bottom: 1px solid var(--rule);
		min-width: 0; font-size: 0.75rem; color: var(--ink-2); }
	.br-auction .hd b { font: 700 0.85rem var(--font-display); color: var(--ink); }
	.br-auction .hd span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.br-auction .hd.vul b { color: var(--accent-2); }
	.br-auction .hd.on { box-shadow: inset 0 -3px 0 var(--accent); }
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
	.br-bar { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; align-items: center; max-width: 520px; flex: none; }
	.br-bar:empty { display: none; }
	/* The dummy, face up across the top. */
	.br-dummy { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 100%; flex: none; border-radius: 12px; border: 1px solid transparent; padding: 2px 0; }
	.br-dummy[hidden] { display: none; }
	.br-dummy.live { border-color: var(--accent); box-shadow: 0 0 12px var(--glow); }
	.br-dummy .lbl { font-size: 0.75rem; color: var(--ink-2); display: inline-flex; align-items: center; gap: 4px; }
	.br-dummy .lbl b { color: var(--ink); }
	.br-dummy .lbl svg { width: 14px; height: 14px; }
	.br-dummy-cards { display: flex; flex-direction: column; align-items: center; gap: 4px; }
	.br-hand { width: 100%; max-width: 640px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 4px; padding-top: 6px; border-radius: 12px; border: 1px solid transparent; box-sizing: border-box; }
	.br-hand.live { border-color: var(--accent); }
	.br-cards { display: flex; flex-direction: column; align-items: center; gap: 4px; }
	.br-cardrow { display: flex; justify-content: center; }
	.br-card { position: relative; flex: none; padding: 0; border: 0; background: none; cursor: pointer; height: var(--hh); }
	.br-card .br-face { position: absolute; left: 0; top: 0; width: var(--hw); height: var(--hh); transition: transform 0.12s; }
	.br-card.ok .br-face { transform: translateY(-6px); box-shadow: 0 0 0 2px var(--accent), 0 0 14px var(--glow); }
	.br-card[aria-disabled="true"] { cursor: grab; }
	.br-card[aria-disabled="true"] .br-face { opacity: 0.8; }
	.br-dim .br-card[aria-disabled="true"] .br-face { opacity: 0.6; }
	.br-card:focus-visible { outline: none; }
	.br-card:focus-visible .br-face { outline: 3px solid var(--accent); outline-offset: 2px; }
	.br-face { position: relative; box-sizing: border-box; border-radius: 7px; border: 1.5px solid var(--rule); background: var(--surface); color: var(--suit);
		box-shadow: 0 1px 3px var(--scrim); overflow: hidden; }
	.br-face .ix { position: absolute; left: 4px; top: 3px; display: flex; flex-direction: column; align-items: center; line-height: 1; font: 700 15px var(--font-display); color: var(--suit); }
	.br-face .ix svg { width: 13px; height: 13px; margin-top: 2px; }
	.br-face .mid { position: absolute; inset: 34% 10% 8% 30%; display: grid; place-items: center; }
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
	const mid = el("div", "mid");
	mid.append(svg(SUIT_ART[suit]));
	f.append(mid, ix);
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
const trickEl = el("div", "br-trick");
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
let late = false; // a re-render held while a card is in the air
const canPlay = (from, id) => !!view && view.phase === "play" && view.playFrom === from && view.legal.includes(Number(id));
const toTrick = (from) => () => [{ el: trickEl, name: "trick", accepts: (id) => canPlay(from(), id) }];
const play = (id) => {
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
const nameOf = (i) => {
	if (view && i === view.you) return "You";
	const id = view?.seats[i];
	return arcade.party?.members?.find((p) => p.id === id)?.name || BR.SEAT_NAMES[i];
};
const sideName = (side) => (view && view.you >= 0 ? (side === BR.sideOf(view.you) ? "Us" : "Them") : BR.SIDE_NAMES[side]);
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
		main = myMove() ? "YOUR CALL" : `${nameOf(v.turn)} to call`;
		sub = `${nameOf(v.dealer)} dealt · Vulnerable: ${vulWord(v.vul)}`;
	} else if (v.phase === "play") {
		const c = v.contract;
		if (myMove()) main = v.playFrom === v.dummy && v.dummy !== v.you ? "PLAY FROM THE DUMMY" : "YOUR CARD";
		else if (v.you >= 0 && v.you === v.dummy) main = `You are the dummy: ${nameOf(v.declarer)} plays`;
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
			main = w < 0 ? "A DRAW" : v.you >= 0 && BR.sideOf(v.you) === w ? "YOUR SIDE WINS!" : `${BR.SIDE_NAMES[w].toUpperCase()} WIN`;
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
	if (i !== v.you && v.dummy !== i) tags.append(el("span", "br-tag", `${v.counts[i]}`));
	if (v.dealer === i) tags.append(el("span", "br-tag", "dealer"));
	if (v.vul[BR.sideOf(i)]) tags.append(el("span", "br-tag vul", "vul"));
	if (v.declarer === i) tags.append(el("span", "br-tag role", "declarer"));
	if (v.dummy === i) tags.append(el("span", "br-tag role", "dummy"));
	box.append(nm, tags);
	box.title = `${nameOf(i)} — ${BR.SEAT_NAMES[i]}, ${BR.SIDE_NAMES[BR.sideOf(i)]}`;
	return box;
}

function auctionGrid() {
	const v = view;
	const g = el("div", "br-auction");
	g.setAttribute("aria-label", "The auction");
	for (let i = 0; i < 4; i++) {
		const hd = el("div", `hd${v.vul[BR.sideOf(i)] ? " vul" : ""}${v.turn === i && v.phase === "auction" ? " on" : ""}`);
		hd.dataset.seat = String(i);
		hd.append(el("b", "", `${BR.SEAT_MARKS[i]}${v.vul[BR.sideOf(i)] ? " vul" : ""}`), el("span", "", `${nameOf(i)}${v.dealer === i ? " · D" : ""}`));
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
	if ((v.phase === "deal-over" || v.phase === "over") && !holdTrick && v.outcome) centre = summary();
	else {
		trickEl.replaceChildren();
		const showing = holdTrick ?? { cards: v.trick, winner: null };
		for (const p of showing.cards) {
			const slot = el("div", `br-slot s${place(p.seat)}${showing.winner === p.seat ? " win" : ""}`);
			slot.dataset.seat = String(p.seat);
			slot.append(face(p.card));
			trickEl.append(slot);
		}
		if (holdTrick) trickEl.append(el("div", "br-took", `${nameOf(holdTrick.winner)} took it`));
	}
	// The dummy lies across the top: when it is the top seat its box is the dummy's label.
	const top = dummyShown() && v.dummy === at[2] ? blank() : seatBox(at[2]);
	tableEl.replaceChildren(blank(), top, blank(), seatBox(at[1]), centre, seatBox(at[3]), blank(), seatBox(at[0]), blank());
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

/** Cards in rows, each card a button stepped by at least 44px (a whole tap target). */
function layCards(box, ids, { width, cw, ch, legal, label }) {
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
				b.addEventListener("click", () => ok && arcade.act({ play: id }));
				r.append(b);
			});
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
	layCards(handCards, ids, { width: W, cw, ch, legal, label: "" });
}

function renderDummy() {
	const v = view;
	if (held()) return void (late = true);
	const show = dummyShown();
	dummyEl.hidden = !show;
	if (!show) return void dummyCards.replaceChildren();
	const fromDummy = myMove() && v.playFrom === v.dummy;
	dummyEl.classList.toggle("live", fromDummy);
	const lbl = [seatMark(v.dummy), document.createTextNode("Dummy: "), el("b", "", `${nameOf(v.dummy)} (${BR.SEAT_MARKS[v.dummy]})`)];
	lbl.push(document.createTextNode(v.declarer === v.you ? (fromDummy ? " · your play from here" : " · you play it") : ` · ${nameOf(v.declarer)} plays it`));
	dummyLbl.replaceChildren(...lbl);
	const ids = [...v.dummyCards].sort(bySuit);
	const W = Math.min(dummyEl.clientWidth || stage.clientWidth - 16, 640);
	const { cw, ch } = cardSizes(ids.length, W, 0.15, 52, 56);
	layCards(dummyCards, ids, { width: W, cw, ch, legal: new Set(fromDummy ? v.legal : []), label: " (dummy)" });
}

/** The trick's cards fit the room left in the middle. */
function sizes() {
	const w = Math.max(40, Math.min(60, Math.floor(stage.clientWidth / 7.5)));
	stage.style.setProperty("--cw", `${w}px`);
	stage.style.setProperty("--tw", `${Math.round(w * 2.9)}px`);
	let ch = Math.round(w * 1.42);
	if (view && view.phase !== "auction" && view.phase !== "setup") {
		const seats = [...tableEl.children].filter((c) => c.classList.contains("br-seat"));
		const topH = Math.max(0, ...seats.filter((c) => c.dataset.seat == String((me() + 2) % 4) || c.dataset.seat == String(me())).map((c) => c.offsetHeight));
		const room = mid.clientHeight - (dummyEl.hidden ? 0 : dummyEl.offsetHeight + 5) - said.offsetHeight - (bar.offsetHeight ? bar.offsetHeight + 5 : 0) - 2 * topH - 20;
		ch = Math.round(Math.max(44, Math.min(ch, room / 2.15)));
	}
	stage.style.setProperty("--ch", `${ch}px`);
	stage.style.setProperty("--th", `${Math.round(ch * 2.15)}px`);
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
function renderSetup() {
	if (view.phase !== "setup") return closeSheet();
	const host = amHost();
	closeSheet();
	sheet = el("div", "br-sheet");
	const panel = el("div", "br-panel");
	panel.append(el("h2", "", "Bridge"), el("p", "", "North and South play against East and West. Chicago scoring: four deals, the vulnerability changing each deal."));
	const go = el("button", "br-btn go", host ? "DEAL" : "WAITING FOR THE HOST");
	go.type = "button";
	go.disabled = !host;
	go.addEventListener("click", () => arcade.act({ start: true }));
	panel.append(roundsPicker(view.house.rounds, host, (g) => arcade.act({ house: { rounds: g } })), go);
	sheet.append(panel);
	stage.append(sheet);
}

// ------------------------------------------------------------ next game

let choosingNext = false;
const houseWords = (h) => `${h.rounds} Chicago${h.rounds === 1 ? "" : "s"} (${h.rounds * 4} deals)`;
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
	nextEl.replaceChildren(line, roundsPicker(n.house.rounds, true, (g) => pickNext({ rounds: g })));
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
}

arcade.on("view", ({ state }) => {
	const before = view;
	view = state;
	if (!before || before.match !== state.match || before.hand !== state.hand) handOrder = null; // a new deal: by suit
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
			holdTrick = null;
			render();
			arcade.idle?.();
		}, HOLD_MS);
	}
	if (state.phase === "auction") holdTrick = null;
	const fresh = state.log.filter((e) => e.n > shownLog);
	if (fresh.length) {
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
	if (!holdTrick) arcade.idle?.();
});
arcade.on("rejected", (m) => {
	said.textContent = m.reason;
});
arcade.on("roster", () => view && (renderSetup(), render()));
addEventListener("resize", render);
new ResizeObserver(() => render()).observe(stage);

/** For the tests: the view, whether this phone acts now, and the trick held on the table. */
arcade.debug = () => ({ ...(view ?? { seats: [], cards: [], legal: [] }), myMove: myMove(), holding: !!holdTrick, host: amHost(), kept: lastHouse && { ...lastHouse }, busy: held(), late });
