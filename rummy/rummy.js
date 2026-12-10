// rummy/rummy.js — Rummy (Indian, 13 cards). An SDK v2 managed game.
//
// The rules are rummy-rules.js `game()`: the platform runs them on the host,
// sends each phone its view (its own hand, kept as its own groups; nobody
// else's), plays the bot seats, shows the turn-wait banner, reports the
// result, draws the end card with PLAY AGAIN and hands the game to the heir
// if the host leaves. This file is the table.
//
// ## The table
//
// The other players across the top: their mark (the dealer's with a round D
// button on it), name, cards held, their total in a pool (a line under the
// chip filling towards 101, OUT once it is reached), and whether they
// dropped or showed wrong. The seat to play has a ring round its chip. In the
// middle, on cards.js's felt: a WILD badge, the stock (a cd-back) with the
// cut card face up under it, the discard pile (the card just thrown edged in
// its player's colour for a moment), and FINISH, where the card you go out
// with is laid. Your hand is at the bottom, in the groups you made, each
// labelled by what it is (pure seq, seq, set, or — for no meld). A group on
// one line is held as a very gentle fan (±2° or so): enough to look held,
// never enough to hide the index a meld is read by; a group that wraps lies
// flat. Faces carry an index in both corners (the lower one turned round).
//
// A tap that cannot do anything now says why, over the hand: the stock or
// the pile off your turn, a card picked before you have drawn ("Draw first"),
// DISCARD with no card picked. Worked out from this phone's view; the host
// still decides.
//
// ## Moving cards (cards.js, a copy of shared/cards.js; Lokesh, 2026-12-06)
//
// Every move can be dragged, tapped or keyed:
//   - rearrange: drag a card within a group, to another group, or onto + to
//     start a new one; or tap it and use ◀ ▶ and NEW GROUP (or the arrow
//     keys). SORT lays the hand in its best melds. Every change is sent as
//     `{ arrange }`, so the groups are the hand's own and survive a reload.
//   - draw: drag from the stock or the pile into the hand, where it should
//     go (remembered until the card comes, then arranged there); or tap the
//     stock or the pile.
//   - discard: drag a card onto the pile, or tap it and DISCARD.
//   - declare: drag a card onto FINISH, or tap it and DECLARE (DECLARE alone
//     when the view says a loose card finishes the hand: `ready`). A
//     declaration that would be wrong asks first: it costs 80.
//
// The cards are drawn here in markup and SVG from the theme: the four suits'
// shapes (hearts and diamonds in the theme's first player colour, spades and
// clubs in ink), a star on every joker — printed, or of the wild rank.
//
// The rules (Pool 101, Pool 201 or one deal; the jokers) are asked only before the first game
// (Lokesh, 2026-11-23, as Ludo): PLAY AGAIN deals straight away with them; at
// the end the host's phone says "Next game: … · CHANGE"; and they are kept on
// the host's phone ("house" in the game's storage), so a one-tap start with
// bots deals with them straight away.

const RM = rummyRules;
// The host's last rules, from this phone's storage (cleaned by the rules).
let lastHouse = null;
arcade.init.then((m) => {
	const h = m?.storage?.house;
	if (h && typeof h === "object") lastHouse = h;
});
const rules = RM.game({ isHost: (id) => id === arcade.party?.host, last: () => lastHouse });
arcade.managed(rules);

const style = document.createElement("style");
style.textContent = `
	.g-stage { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; gap: 6px;
		padding: calc(env(safe-area-inset-top) + 56px) max(8px, env(safe-area-inset-right))
			max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left)); box-sizing: border-box; overflow: hidden; }
	.rm-status { font-family: var(--font-display); font-size: clamp(0.95rem, 3.6vw, 1.2rem); color: var(--accent); text-shadow: 0 0 8px var(--glow);
		text-align: center; line-height: 1.3; min-height: 1.4em; }
	.rm-status small { display: block; font-family: var(--font-body); font-size: 0.8rem; color: var(--ink-2); text-shadow: none; }
	.rm-seats { display: grid; grid-template-columns: repeat(auto-fit, minmax(108px, 1fr)); gap: 4px; width: 100%; max-width: 640px; }
	.rm-seat { display: flex; align-items: center; gap: 4px; min-height: 30px; padding: 2px 6px; border-radius: 10px; border: 1px solid var(--rule);
		background: var(--surface); font-size: 0.8rem; color: var(--ink-2); box-sizing: border-box; min-width: 0; }
	.rm-seat svg { width: 16px; height: 16px; flex: none; }
	.rm-seat .nm { flex: 1 1 auto; min-width: 0; color: var(--ink); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.rm-seat b { font-family: var(--font-mono); color: var(--ink); font-weight: 600; }
	/* A number in a box has room round it (Lokesh, 2026-12-08: "increase the padding for the numbers and the box around it"): centred, never squeezed. */
	.rm-seat .cnt { flex: none; min-width: 26px; height: 24px; padding: 3px 7px; box-sizing: border-box; display: grid; place-items: center; border-radius: 5px; border: 1.5px solid var(--accent-2);
		font: 600 12px/1 var(--font-mono); font-variant-numeric: tabular-nums; color: var(--ink); background: var(--surface-2); }
	.rm-seat .tag { flex: none; font-family: var(--font-mono); font-size: 0.75rem; line-height: 1.2; padding: 3px 7px; border-radius: 5px; border: 1px solid var(--rule); }
	/* The dealer's button, round, as at a poker table: sitting on the dealer's mark, so it costs the name no room. */
	.rm-mark { position: relative; flex: none; display: grid; width: 16px; height: 16px; }
	.rm-mark.d { margin-right: 7px; }
	.rm-mark .rm-dealer { position: absolute; right: -9px; bottom: -6px; width: 16px; height: 16px; border-radius: 50%; display: grid; place-items: center;
		background: var(--ink); color: var(--bg); font: 700 12px/1 var(--font-mono); box-shadow: 0 0 0 1.5px var(--bg); }
	/* A pool's running total, and its fill towards the pool; OUT once it is reached. */
	.rm-seat { position: relative; overflow: hidden; }
	.rm-seat .tot { flex: none; font: 600 12px var(--font-mono); font-variant-numeric: tabular-nums; color: var(--ink); }
	.rm-seat .tot.out { padding: 3px 7px; line-height: 1; border-radius: 5px; border: 1.5px solid var(--danger); color: var(--danger); font-weight: 700; }
	.rm-seat[style*="--fill"]::after { content: ""; position: absolute; left: 0; bottom: 0; height: 3px; width: var(--fill); background: var(--ink-3); opacity: 0.7; }
	.rm-seat.hot::after { background: var(--danger); }
	/* The seat whose turn it is: a ring round the chip, and round its mark (a slow pulse, still under reduced motion). */
	.rm-seat.on { border: 2px solid var(--accent); padding: 1px 6px; box-shadow: 0 0 0 3px color-mix(in oklch, var(--accent) 30%, transparent), 0 0 12px var(--glow);
		animation: rm-turn 1.6s ease-in-out infinite; overflow: visible; }
	.rm-seat.on .nm::before { content: "▸ "; color: var(--accent); }
	.rm-seat.on .rm-mark > svg { border-radius: 50%; box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent); }
	@keyframes rm-turn { 50% { box-shadow: 0 0 0 5px color-mix(in oklch, var(--accent) 14%, transparent), 0 0 18px var(--glow); } }
	@media (prefers-reduced-motion: reduce) { .rm-seat.on { animation: none; } }
	.rm-seat.off { opacity: 0.6; }
	.rm-seat.won { border-color: var(--accent-2); }
	.rm-mid { flex: 1 0 auto; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }
	/* The table (cards.js's felt): the wild rank, the stock with the cut card under it, the pile, FINISH. */
	.rm-table { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: center; gap: 6px 14px; padding: 8px 12px 6px; max-width: 100%; box-sizing: border-box; }
	.rm-tablenote { flex: 0 0 100%; display: flex; justify-content: center; }
	.rm-wild { display: inline-flex; align-items: center; gap: 4px; min-height: 24px; padding: 1px 9px 1px 6px; box-sizing: border-box; border-radius: 999px;
		border: 2px solid var(--accent-2); background: var(--surface); color: var(--ink); font: 700 0.8rem var(--font-display); letter-spacing: 0.03em; }
	.rm-wild svg { width: 15px; height: 15px; color: var(--accent-2); }
	.rm-spot { display: flex; flex-direction: column; align-items: center; gap: 3px; font-size: 0.75rem; color: var(--ink-2); min-width: 44px; }
	.rm-spot b { font-family: var(--font-mono); color: var(--ink); }
	.rm-pick { position: relative; padding: 0; border: 0; background: none; cursor: pointer; width: var(--tw); height: var(--th); border-radius: 8px; touch-action: none; }
	.rm-pick:disabled, .rm-pick[aria-disabled="true"] { cursor: default; }
	.rm-pick.can { box-shadow: 0 0 0 2px var(--accent), 0 0 14px var(--glow); }
	.rm-pick:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
	.rm-pick > .rm-face, .rm-pick > .cd-back { position: absolute; inset: 0; width: 100%; height: 100%; box-sizing: border-box; }
	/* The card just discarded carries its player's colour as an edge for a moment. */
	.rm-pick > .rm-face { transition: box-shadow 0.5s; }
	.rm-pick > .rm-face.by { box-shadow: 0 0 0 3px var(--by), 0 0 14px var(--by); }
	.rm-stockwrap { position: relative; width: calc(var(--tw) + var(--th) * 0.38); height: var(--th); }
	.rm-stockwrap .rm-pick { position: absolute; left: 0; top: 0; z-index: 1; }
	.rm-cut { position: absolute; width: var(--tw); height: var(--th); left: calc(var(--th) * 0.38 + var(--tw) / 2 - var(--th) / 2 + var(--th) * 0.12);
		top: calc((var(--th) - var(--tw)) / 2); transform: rotate(90deg); transform-origin: 50% 50%; }
	.rm-cut .rm-face { width: 100%; height: 100%; }
	.rm-empty { position: absolute; inset: 0; border-radius: 8px; border: 2px dashed var(--rule); display: grid; place-items: center; font-size: 0.75rem; color: var(--ink-3); }
	.rm-finish { width: var(--tw); height: var(--th); border-radius: 8px; border: 2px dashed var(--ink-3); display: grid; place-items: center; text-align: center;
		font: 700 0.75rem var(--font-display); color: var(--ink-3); box-sizing: border-box; padding: 2px; }
	.rm-finish.live { border-color: var(--accent); color: var(--ink); }
	.rm-finish.ready { border-style: solid; border-color: var(--accent-2); background: var(--surface-2); color: var(--ink); box-shadow: 0 0 14px var(--glow); }
	.rm-lock { position: absolute; right: -6px; top: -6px; z-index: 2; font: 700 12px var(--font-mono); background: var(--surface); border: 1px solid var(--rule);
		border-radius: 6px; padding: 0 3px; color: var(--ink-2); }
	.rm-said { font-size: 0.85rem; color: var(--ink-2); text-align: center; min-height: 1.3em; max-width: 520px; }
	.rm-bar { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; align-items: center; min-height: 44px; max-width: 520px; }
	.rm-btn { min-width: 44px; min-height: 44px; padding: 0 12px; border-radius: 10px; border: 2px solid var(--accent); background: var(--surface);
		color: var(--ink); font: 700 0.9rem var(--font-display); cursor: pointer; }
	.rm-btn.go { background: var(--accent-2); border-color: var(--accent-2); color: var(--on-accent-2); }
	.rm-btn.warn { border-color: var(--p1); }
	.rm-btn:disabled, .rm-btn[aria-disabled="true"] { opacity: 0.5; cursor: default; }
	/* Why a move is not on: a word over the hand, never in the way of a tap. */
	.rm-why { position: absolute; left: 50%; z-index: 4; transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px); box-sizing: border-box; pointer-events: none;
		padding: 6px 12px; border-radius: 10px; border: 2px solid var(--accent-2); background: var(--surface); color: var(--ink);
		font: 600 0.85rem var(--font-body); text-align: center; box-shadow: 0 4px 14px var(--scrim); opacity: 0; transition: opacity 0.18s; }
	.rm-why.on { opacity: 1; }
	.rm-hand { width: 100%; max-width: 640px; flex: none; display: flex; flex-wrap: wrap; justify-content: center; align-content: flex-start; gap: 4px 8px; padding-top: 4px; }
	.rm-group { position: relative; display: flex; flex-wrap: wrap; padding: 15px calc(var(--hw) - var(--st)) 0 0; border-radius: 8px; min-height: var(--hh);
		max-width: 100%; box-sizing: content-box; }
	.rm-group > .rm-kind { position: absolute; left: 2px; top: 0; font: 600 12px var(--font-mono); line-height: 14px; color: var(--ink-3); white-space: nowrap; }
	.rm-group.meld > .rm-kind { color: var(--accent); }
	.rm-group.meld { background: linear-gradient(var(--surface-2), transparent 40%); }
	.rm-card { position: relative; flex: none; padding: 0; border: 0; background: none; cursor: grab; width: var(--st); height: var(--hh); }
	.rm-card .rm-face { position: absolute; left: 0; top: 0; width: var(--hw); height: var(--hh); transition: transform 0.12s; }
	.rm-card.picked .rm-face { transform: translateY(-8px); box-shadow: 0 0 0 2px var(--accent), 0 0 14px var(--glow); }
	.rm-card:focus-visible { outline: none; }
	.rm-card:focus-visible .rm-face { outline: 3px solid var(--accent); outline-offset: 2px; }
	.rm-new { flex: none; width: 44px; height: var(--hh); margin-top: 15px; border-radius: 8px; border: 2px dashed var(--rule); display: grid; place-items: center;
		font: 700 1.2rem var(--font-display); color: var(--ink-3); box-sizing: border-box; }
	.rm-face { position: relative; box-sizing: border-box; border-radius: 8px; border: 1.5px solid var(--rule); background: var(--surface); color: var(--suit);
		box-shadow: 0 1px 3px var(--scrim); overflow: hidden; container-type: size; }
	/* An index in both corners, the lower one turned round, growing with the card. */
	.rm-face .ix { position: absolute; left: 4px; top: 3px; display: flex; flex-direction: column; align-items: center; line-height: 1;
		font: 700 15px var(--font-display); font-size: clamp(14px, 25cqw, 19px); color: var(--suit); }
	.rm-face .ix.br { left: auto; top: auto; right: 4px; bottom: 3px; rotate: 180deg; }
	.rm-face .ix svg { width: 0.85em; height: 0.85em; margin-top: 2px; }
	.rm-face .mid { position: absolute; inset: 30% 24% 30% 24%; display: grid; place-items: center; }
	.rm-face .mid svg { width: 100%; height: auto; max-height: 100%; }
	.rm-face .star { position: absolute; right: 2px; top: 2px; width: 16px; height: 16px; color: var(--accent-2); }
	.rm-face.wild { border-color: var(--accent-2); box-shadow: inset 0 0 0 2px var(--accent-2), 0 1px 3px var(--scrim); }
	.rm-face.joker { color: var(--accent-2); }
	.rm-face.joker .ix { font-size: 12px; letter-spacing: 0; color: var(--accent-2); }
	.rm-face.joker .mid { inset: 26% 22% 26% 22%; }
	.rm-face.mini { width: 30px; height: 42px; border-radius: 5px; flex: none; }
	.rm-face.mini .ix { left: 2px; top: 2px; font-size: 12px; }
	.rm-face.mini .ix svg { width: 10px; height: 10px; }
	.rm-face.mini .mid, .rm-face.mini .star, .rm-face.mini .ix.br { display: none; }
	/* Counted, not melded: dimmed, never see-through (the minis overlap; Lokesh, 2026-12-08: "cards should be opaque"). */
	.rm-face.mini.dead { filter: saturate(0.5) brightness(0.9); border-style: dashed; }
	.rm-sheet { position: absolute; inset: 0; display: grid; place-items: center; background: var(--scrim); z-index: 5; padding: 64px 12px 12px; box-sizing: border-box; }
	.rm-panel { background: var(--surface); border: 2px solid var(--accent); border-radius: 14px; padding: 14px; width: min(100%, 420px); box-shadow: 0 0 24px var(--glow);
		display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; max-height: 100%; overflow: auto; }
	.rm-panel h2 { margin: 0; font: 700 1.1rem var(--font-display); color: var(--accent); text-align: center; }
	.rm-panel p { margin: 0; font-size: 0.85rem; color: var(--ink-2); text-align: center; }
	.rm-row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
	.rm-opt { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 56px; padding: 6px 10px; border-radius: 10px; border: 2px solid var(--rule);
		background: var(--surface-2); color: var(--ink); text-align: left; cursor: pointer; font: inherit; }
	.rm-opt .t { flex: 1; display: flex; flex-direction: column; gap: 2px; }
	.rm-opt .t b { font: 700 0.95rem var(--font-display); }
	.rm-opt .t small { font-size: 0.8rem; color: var(--ink-2); }
	.rm-opt[aria-pressed="true"] { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
	.rm-opt:disabled { cursor: default; opacity: 0.85; }
	/* The host's other rules (the pool's limit, the jokers): one line of what they are, opened by MORE OPTIONS. */
	.rm-more { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 4px 10px; border-radius: 10px; border: 1px dashed var(--rule);
		background: transparent; color: var(--ink-2); font: inherit; font-size: 0.8rem; text-align: left; cursor: pointer; }
	.rm-more b { color: var(--ink); font-weight: 600; }
	.rm-more .chev { margin-left: auto; flex: none; font: 700 0.8rem var(--font-mono); color: var(--accent); }
	.rm-set { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 0.8rem; color: var(--ink-2); }
	.rm-set > span { min-width: 4.6em; }
	.rm-pill { min-width: 52px; min-height: 44px; padding: 0 10px; border-radius: 10px; border: 2px solid var(--rule); background: var(--surface-2); color: var(--ink);
		font: 700 0.8rem var(--font-mono); cursor: pointer; }
	.rm-pill[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
	.rm-pill:disabled { cursor: default; opacity: 0.85; }
	.rm-reveal { display: flex; flex-direction: column; gap: 8px; }
	/* NEXT DEAL stays in reach while six hands scroll above it. */
	.rm-panel > .rm-next-deal { position: sticky; bottom: 0; flex: none; box-shadow: 0 -6px 10px var(--surface); }
	.rm-who { display: flex; flex-direction: column; gap: 4px; padding: 6px 8px; border-radius: 10px; border: 1px solid var(--rule); background: var(--surface-2); }
	.rm-who.won { border-color: var(--accent-2); }
	.rm-who .hd { display: flex; align-items: center; gap: 6px; font-size: 0.85rem; color: var(--ink); }
	.rm-who .hd svg { width: 16px; height: 16px; flex: none; }
	.rm-who .hd .nm { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.rm-who .hd b { font: 700 0.95rem var(--font-mono); }
	.rm-who .why { font-size: 0.75rem; color: var(--ink-2); }
	.rm-melds { display: flex; flex-wrap: wrap; gap: 6px; }
	.rm-meld { display: flex; flex-direction: column; gap: 1px; }
	.rm-meld > span { font: 600 12px var(--font-mono); color: var(--ink-3); }
	.rm-meld.ok > span { color: var(--accent); }
	.rm-meld > div { display: flex; }
	.rm-meld > div > .rm-face + .rm-face { margin-left: -12px; }
	/* The end: what the next game will be, and CHANGE (the host's), at the top, clear of the shell's tucked end card. */
	.rm-next { position: absolute; left: max(8px, env(safe-area-inset-left)); right: max(8px, env(safe-area-inset-right)); top: calc(env(safe-area-inset-top) + 56px);
		z-index: 6; display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; border-radius: 12px; border: 2px solid var(--accent);
		background: var(--surface); box-shadow: 0 0 18px var(--glow); font-size: 0.85rem; color: var(--ink-2); max-width: 520px; margin: 0 auto; box-sizing: border-box; }
	.rm-next[hidden] { display: none; }
	.rm-next-line { display: flex; align-items: center; justify-content: space-between; gap: 6px 10px; flex-wrap: wrap; }
	.rm-next-line b { color: var(--ink); font-weight: 600; }
	@media (prefers-reduced-motion: reduce) { .rm-card .rm-face { transition: none; } }
`;
document.head.append(style);

const el = (tag, className, text) => {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text != null) node.textContent = text;
	return node;
};
const button = (className, text, onClick, label) => {
	const b = el("button", className, text);
	b.type = "button";
	if (label) b.setAttribute("aria-label", label);
	if (onClick) b.addEventListener("click", onClick);
	return b;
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
const STAR = '<path d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.8 21.1l1.6-7L2 9.3l7.1-.7z" fill="currentColor"/>';
const SUIT_VAR = { spades: "var(--ink)", hearts: "var(--p1)", diamonds: "var(--p1)", clubs: "var(--ink)" };

/** A card's face: its rank and suit, and a star when it is a joker this deal (printed, or of the wild rank). */
function face(id, { mini = false, dead = false } = {}) {
	const f = el("div", `rm-face${mini ? " mini" : ""}${dead ? " dead" : ""}`);
	f.setAttribute("aria-hidden", "true");
	if (RM.isPrinted(id)) {
		f.classList.add("joker");
		const jx = el("span", "ix", mini ? "JK" : "JOKER");
		const jb = jx.cloneNode(true);
		jb.classList.add("br");
		const m = el("div", "mid");
		m.append(svg(STAR));
		f.append(m, jx, jb);
		return f;
	}
	const suit = RM.suitOf(id);
	f.style.setProperty("--suit", SUIT_VAR[suit]);
	const ix = el("span", "ix", RM.rankOf(id));
	ix.append(svg(SUIT_ART[suit]));
	const m = el("div", "mid");
	m.append(svg(SUIT_ART[suit]));
	const br = ix.cloneNode(true);
	br.classList.add("br");
	f.append(m, ix, br);
	if (view?.wild && RM.rankOf(id) === view.wild) {
		f.classList.add("wild");
		const s = svg(STAR);
		s.classList.add("star");
		f.append(s);
	}
	return f;
}
const cardWords = (id) => (RM.isPrinted(id) ? "Joker" : `${RM.rankOf(id)} of ${RM.SUIT_NAMES[RM.suitOf(id)]}${view?.wild && RM.rankOf(id) === view.wild ? " (wild)" : ""}`);
const MARKS = [
	'<circle cx="8" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/>',
	'<path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
	'<path d="M8 3.5l4.5 8h-9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
	'<path d="M8 3l5 5-5 5-5-5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
	'<rect x="4" y="4" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.8"/>',
	'<path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
];
// Seat colours (docs/sdk-v2.md "Seat colours"): each player's own pick, as an index into the theme's players.
let cols = [];
function seatMark(seat) {
	const m = svg(`<circle cx="8" cy="8" r="7.5" fill="var(--p${((cols[seat] ?? seat) % 8) + 1})"/><g style="color: var(--bg)">${MARKS[seat % MARKS.length]}</g>`, "0 0 16 16");
	m.dataset.mark = String(seat);
	return m;
}

// ------------------------------------------------------------- the page

const stage = el("div", "g-stage");
const statusEl = el("div", "rm-status");
statusEl.setAttribute("role", "status");
const seatsEl = el("div", "rm-seats");
const mid = el("div", "rm-mid");
const tableEl = el("div", "rm-table cd-felt");
const said = el("div", "rm-said");
said.setAttribute("aria-live", "polite");
const bar = el("div", "rm-bar");
mid.append(tableEl, said, bar);
const handEl = el("div", "rm-hand");
handEl.setAttribute("aria-label", "Your cards");
const nextEl = el("div", "rm-next");
nextEl.hidden = true;
nextEl.setAttribute("aria-label", "The next game");
const whyEl = el("div", "rm-why");
whyEl.setAttribute("role", "status");
stage.append(statusEl, seatsEl, mid, handEl, whyEl, nextEl);
document.body.append(stage);

// The table's three places, kept (not redrawn) so a drag can find them.
// Not disabled when they do not take a tap: a tap then says why.
const stockEl = button("rm-pick", null, () => {
	if (canDraw() && view.stock) arcade.act({ draw: "stock" });
	else say(stockWhy());
});
stockEl.id = "rm-stock";
const pileEl = button("rm-pick", null, () => {
	if (canDraw() && view.canTake) arcade.act({ draw: "pile" });
	else if (canPlay() && picked != null) discard(picked);
	else say(pileWhy());
});
pileEl.id = "rm-pile";
const finishEl = el("div", "rm-finish", "FINISH");
finishEl.id = "rm-finish";
const newEl = el("div", "rm-new", "+");
newEl.title = "Drop here to start a new group";

let view = null;
let picked = null; // the card tapped, for ◀ ▶, NEW GROUP, DISCARD and DECLARE
let placeDraw = null; // where a card dragged from the stock or pile was let go: { group, index, had }
let handLate = false; // a re-render held while a card is in the air
let dropArmed = 0; // DROP asks twice
let sheet = null;
let shownLog = 0;
let nextTimer = 0;
const NEXT_MS = 15000;
let edge = null; // the card just discarded and by whom: { card, seat, until }
const EDGE_MS = 1600;
let under = null; // the pile's card under one flying onto it
let underTimer = 0;
let dragDrew = false; // this phone's draw was dragged into the hand (it flew there already)
let dragThrew = null; // the card this phone dragged onto the pile or FINISH (it flew there already)

const amHost = () => arcade.party?.host === arcade.party?.self;
const inDeal = () => !!view && view.you >= 0 && view.phase === "play" && view.status[view.you] === "in";
const myTurn = () => inDeal() && view.turn === view.you;
const canDraw = () => myTurn() && !view.drawn;
const canPlay = () => myTurn() && view.drawn;
// People beside you (docs/sdk-v2.md "People on the host's phone"; Lokesh,
// 2026-12-08): with "sameDevice": "private" the platform plays this phone's
// seats in turn, sends the view of the seat whose hands the phone is in, and
// puts its pass cover up between two people. "You" is that seat: the table
// names it ("Player 2's turn") while the phone is shared. A draw from the
// stock stays that person's secret: the cover is up before the next looks.
const sharing = () => (arcade.shared?.length ?? 0) > 1;
const seatName = (i) => {
	const id = view?.seats[i];
	return arcade.party?.members?.find((p) => p.id === id)?.name || `Player ${i + 1}`;
};
const nameOf = (i) => (view && i === view.you && !sharing() ? "You" : seatName(i));
const KIND_WORDS = { pure: "pure seq", impure: "seq", set: "set" };
const pool = () => view?.house.mode === "pool";

/** The hand's groups as this phone shows them, with what each is. */
function setGroups(groups) {
	view.groups = groups.map((g) => [...g]);
	view.cards = view.groups.flat();
	view.groupKinds = view.groups.map((g) => RM.classify(g, view.wild));
}
/** A new arrangement: shown at once, sent to the host. */
function arrange(groups) {
	const clean = groups.map((g) => g.map(Number)).filter((g) => g.length);
	setGroups(clean);
	arcade.act({ arrange: clean });
	render();
}
/** Move a card one place along the hand; past a group's end it joins the next group. */
function shift(id, dir) {
	const groups = view.groups.map((g) => [...g]);
	const g = groups.findIndex((x) => x.includes(id));
	if (g < 0) return;
	const i = groups[g].indexOf(id);
	const j = i + dir;
	if (j >= 0 && j < groups[g].length) [groups[g][i], groups[g][j]] = [groups[g][j], groups[g][i]];
	else if (dir < 0 && g > 0) {
		groups[g].splice(i, 1);
		groups[g - 1].push(id);
	} else if (dir > 0 && g < groups.length - 1) {
		groups[g].splice(i, 1);
		groups[g + 1].unshift(id);
	} else return;
	arrange(groups);
}
function alone(id) {
	const groups = view.groups.map((g) => g.filter((c) => c !== id));
	groups.push([id]);
	arrange(groups);
}
/** SORT: the hand in its best melds, the rest by suit (each card glides to its new place). */
function sortHand() {
	const best = RM.count(view.cards, view.wild);
	const used = new Set(best.groups.flat());
	const rest = view.cards.filter((c) => !used.has(c));
	const bySuit = RM.SUITS.map((s) => rest.filter((c) => RM.suitOf(c) === s).sort((a, b) => (a % 13) - (b % 13))).filter((g) => g.length);
	const jokers = rest.filter(RM.isPrinted);
	glide(() => arrange([...best.groups, ...bySuit, ...(jokers.length ? [jokers] : [])]));
}
/** Each card glides from where it was to where `change` puts it. */
function glide(change) {
	const before = new Map([...handEl.querySelectorAll(".rm-card")].map((c) => [c.dataset.card, c.getBoundingClientRect()]));
	change();
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	for (const c of handEl.querySelectorAll(".rm-card")) {
		const a = before.get(c.dataset.card);
		if (!a) continue;
		const b = c.getBoundingClientRect();
		const [dx, dy] = [a.left - b.left, a.top - b.top];
		// translate, not transform: the fan's own transform stays.
		if (dx || dy) c.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 260, easing: "ease-out" });
	}
}

// ------------------------------------------------- why a move is not on
// Worked out from this phone's view; the host still decides.
const notYours = () => (view.you < 0 ? "" : !inDeal() ? "You are out of this deal" : `Not your turn: ${nameOf(view.turn)} is playing`);
function stockWhy() {
	if (view.phase !== "play") return "";
	if (!myTurn()) return notYours();
	if (view.drawn) return "You have drawn: now discard or declare";
	return view.stock ? "" : "The stock is empty";
}
function pileWhy() {
	if (view.phase !== "play") return "";
	if (!myTurn()) return notYours();
	if (view.drawn) return "Tap a card, then the pile, to discard it";
	if (view.top == null) return "The pile is empty: draw from the stock";
	if (RM.isJoker(view.top, view.wild)) return "A joker on the pile can't be taken";
	return "";
}
/** A tap on a card: why it cannot be thrown now (empty when it can). */
function cardWhy() {
	if (view.phase !== "play" || canPlay()) return "";
	if (!myTurn()) return `${notYours()}. You can still arrange.`;
	return "Draw first: from the stock or the pile";
}
let whyTimer = 0;
/** Say why, over the hand, for a moment. */
function say(text) {
	if (!text) return;
	const hand = handEl.getBoundingClientRect();
	const top = stage.getBoundingClientRect().top;
	whyEl.style.top = `${Math.max(56, hand.top - top - 44)}px`;
	whyEl.textContent = text;
	whyEl.classList.add("on");
	clearTimeout(whyTimer);
	whyTimer = setTimeout(() => whyEl.classList.remove("on"), 2200);
	arcade.haptic?.(20);
}

/** Declare with `id` as the finish card: at once when it is a declaration, else ask (a wrong one costs 80). */
function declare(id) {
	if (!canPlay() || id == null) return false;
	const groups = view.groups.map((g) => g.filter((c) => c !== id)).filter((g) => g.length);
	const d = RM.declaration(groups, view.cards.filter((c) => c !== id), view.wild);
	if (d.ok) {
		arcade.act({ declare: id });
		picked = null;
		return true;
	}
	ask(`Not a declaration: ${d.reason}.`, `Declaring now is a wrong show and costs ${RM.FULL_COUNT}.`, "DECLARE ANYWAY", () => {
		arcade.act({ declare: id });
		picked = null;
	});
	return false;
}
function discard(id) {
	if (!canPlay() || id == null) return false;
	arcade.act({ discard: id });
	picked = null;
	return true;
}

// Picking cards up: rearrange, draw, discard, declare by dragging.
const drag = cardDrag({
	hand: handEl,
	card: ".rm-card",
	group: ".rm-group",
	newGroup: () => (inDeal() ? newEl : null),
	targets: () => [
		{ el: pileEl, name: "pile", accepts: () => canPlay() },
		{ el: finishEl, name: "finish", accepts: () => canPlay() },
	],
	sources: () => {
		if (!canDraw()) return [];
		const list = [{ el: stockEl, name: "stock", face: () => el("div", "cd-back") }];
		if (view.canTake && view.top != null) list.push({ el: pileEl, name: "pile", face: () => face(view.top) });
		return list;
	},
	onDrop: (id, name) => {
		const ok = name === "pile" ? discard(Number(id)) : declare(Number(id));
		if (ok) dragThrew = Number(id);
		return ok;
	},
	onDraw: (name, at) => {
		if (!canDraw()) return;
		placeDraw = { ...at, had: new Set(view.cards) };
		dragDrew = true;
		arcade.act({ draw: name });
	},
	onArrange: (groups) => arrange(groups),
	onEnd: () => {
		handLate = false;
		render();
	},
});

function tell(e) {
	const who = nameOf(e.seat);
	if (e.kind === "deal") return `Deal ${e.deal}: ${who} dealt. ${e.wild === "A" ? "Aces" : `${e.wild}s`} are wild.`;
	if (e.kind === "draw") return e.from === "pile" ? `${who} took the ${cardWords(e.card)}.` : `${who} drew from the stock.`;
	if (e.kind === "discard") return `${who} threw the ${cardWords(e.card)}.`;
	if (e.kind === "drop") return `${who} dropped (${e.points}).`;
	if (e.kind === "declare") return e.ok ? `${who} declared!` : `${who} declared wrong: ${e.reason} (${RM.FULL_COUNT}).`;
	if (e.kind === "reshuffle") return "The pile was shuffled into a new stock.";
	if (e.kind === "deal-end") return e.seat >= 0 ? `${who} won the deal.${e.out?.length ? ` Out: ${e.out.map(nameOf).join(", ")}.` : ""}` : "The deal is over.";
	return "";
}

function renderStatus() {
	const v = view;
	let main = "";
	let sub = "";
	const wild = v.wild ? `${v.wild === "A" ? "Aces" : `${v.wild}s`} are wild` : "";
	if (v.phase === "setup") {
		main = "RUMMY";
		sub = amHost() ? "Pick the game, then deal" : "The host is picking the game";
	} else if (v.phase === "play") {
		if (myTurn()) main = sharing() ? `${seatName(v.you).toUpperCase()}: ${v.drawn ? "DISCARD OR DECLARE" : "DRAW"}` : v.drawn ? "DISCARD OR DECLARE" : "YOUR TURN: DRAW";
		else if (inDeal()) main = `${nameOf(v.turn)} to play`;
		else main = v.you >= 0 && v.status[v.you] !== "in" ? `${sharing() ? `${seatName(v.you)} is` : "You are"} out of this deal · ${nameOf(v.turn)} to play` : `${nameOf(v.turn)} to play`;
		sub = `Deal ${v.deal} · ${wild}`;
	} else if (v.phase === "deal-over" || v.phase === "over") {
		const w = v.outcome?.winner ?? -1;
		main = v.phase === "over" ? "GAME OVER" : w === v.you && !sharing() ? "YOU WON THE DEAL!" : w >= 0 ? `${nameOf(w).toUpperCase()} WON THE DEAL` : "DEAL OVER";
		sub = pool() ? `Pool ${v.pool}: reach it and you are out` : "One deal: the lowest count wins";
	}
	statusEl.replaceChildren(document.createTextNode(main), el("small", "", sub));
}

const STATUS_WORDS = { dropped: "drop", wrong: "wrong", out: "out", won: "won" };
function renderSeats() {
	const v = view;
	if (v.phase === "setup") return void seatsEl.replaceChildren();
	const order = v.seats.map((_, k) => ((v.you >= 0 ? v.you : 0) + k) % v.seats.length);
	seatsEl.replaceChildren(
		...order.map((i) => {
			const st = v.status[i];
			const box = el("div", `rm-seat${v.turn === i && v.phase === "play" ? " on" : ""}${st === "dropped" || st === "wrong" || st === "out" || v.gone[i] ? " off" : ""}${st === "won" ? " won" : ""}`);
			box.dataset.seat = String(i);
			const mark = el("span", `rm-mark${v.dealer === i ? " d" : ""}`);
			mark.append(seatMark(i));
			if (v.dealer === i) mark.append(el("span", "rm-dealer", "D"));
			box.append(mark, el("span", "nm", nameOf(i)));
			const isOut = pool() && (v.out[i] || st === "out");
			// Cards held, as a little card; else why they are not playing.
			if (v.phase === "play" && st === "in") box.append(el("span", "cnt", String(v.counts[i])));
			else if (STATUS_WORDS[st] && !(isOut && st === "out")) box.append(el("span", "tag", STATUS_WORDS[st]));
			if (pool()) {
				// The running total, its fill towards the pool, and OUT once it is reached.
				const t = el(isOut ? "span" : "b", `tot${isOut ? " out" : ""}`, isOut ? "OUT" : `${v.totals[i]}`);
				t.dataset.total = String(v.totals[i]);
				box.append(t);
				box.style.setProperty("--fill", `${Math.min(100, Math.round((v.totals[i] / v.pool) * 100))}%`);
				box.classList.toggle("hot", !isOut && v.totals[i] >= v.pool * 0.75);
			}
			box.title = `${nameOf(i)}: ${v.phase === "play" && st === "in" ? `${v.counts[i]} cards` : (STATUS_WORDS[st] ?? "")}${pool() ? `, ${v.totals[i]} of ${v.pool}${isOut ? ", out" : ""}` : ""}${v.dealer === i ? ", dealer" : ""}`;
			box.setAttribute("aria-label", box.title);
			return box;
		}),
	);
}

function renderTable() {
	const v = view;
	if (v.phase === "setup") return void tableEl.replaceChildren();
	// The stock, the cut card face up under it.
	const stockWrap = el("div", "rm-stockwrap");
	if (v.cut != null && v.cutInStock) {
		const cut = el("div", "rm-cut");
		cut.append(face(v.cut));
		stockWrap.append(cut);
	}
	stockEl.replaceChildren(v.stock ? el("div", "cd-back") : el("span", "rm-empty", "empty"));
	stockEl.setAttribute("aria-disabled", String(!(canDraw() && v.stock)));
	stockEl.classList.toggle("can", canDraw());
	stockEl.setAttribute("aria-label", `The stock, ${v.stock} cards${canDraw() ? ": tap to draw" : ""}`);
	stockWrap.append(stockEl);
	const stock = el("div", "rm-spot");
	const stockWord = el("span", "");
	stockWord.append(document.createTextNode("Stock "), el("b", "", String(v.stock)));
	stock.append(stockWrap, stockWord);
	// The wild rank, as a badge over the table (the cut card shows it too).
	const note = el("div", "rm-tablenote");
	if (v.wild) {
		const w = el("span", "rm-wild");
		w.dataset.wild = v.wild;
		w.append(svg(STAR), document.createTextNode(`WILD: ${v.wild === "A" ? "Aces" : `${v.wild}s`}`));
		w.setAttribute("aria-label", `${v.wild === "A" ? "Aces" : `${v.wild}s`} are wild`);
		note.append(w);
	}
	// The pile: its top card, or empty; just thrown, its edge in the thrower's colour.
	pileEl.replaceChildren(v.top != null ? face(v.top) : el("span", "rm-empty", "pile"));
	// While a card flies onto the pile, the one it lands on still shows under it.
	if (under != null && under !== v.top && v.top != null) {
		const u = face(under);
		u.classList.add("rm-under");
		pileEl.prepend(u);
	}
	if (edge && edge.card === v.top && Date.now() < edge.until) {
		const f = pileEl.querySelector(".rm-face:not(.rm-under)");
		f.classList.add("by");
		f.dataset.by = String(edge.seat);
		f.style.setProperty("--by", `var(--p${((cols[edge.seat] ?? edge.seat) % 8) + 1})`);
	}
	const takeable = canDraw() && v.canTake;
	pileEl.setAttribute("aria-disabled", String(!(takeable || canPlay())));
	pileEl.classList.toggle("can", takeable || (canPlay() && picked != null));
	pileEl.setAttribute("aria-label", `The discard pile, ${v.pile} cards${v.top != null ? `, ${cardWords(v.top)} on top` : ""}${takeable ? ": tap to take it" : canPlay() ? ": discard here" : ""}`);
	if (v.top != null && RM.isJoker(v.top, v.wild)) pileEl.append(el("span", "rm-lock", "no take"));
	const pile = el("div", "rm-spot");
	const pw = el("span", "");
	pw.append(document.createTextNode("Pile "), el("b", "", String(v.pile)));
	pile.append(pileEl, pw);
	// FINISH: the card you go out with.
	finishEl.className = `rm-finish${canPlay() ? " live" : ""}${canPlay() && v.ready != null ? " ready" : ""}`;
	finishEl.textContent = canPlay() && v.ready != null ? "FINISH ✓" : "FINISH";
	finishEl.setAttribute("aria-label", "Finish: lay a card here to declare");
	const fin = el("div", "rm-spot");
	fin.append(finishEl, el("span", "", "declare"));
	tableEl.replaceChildren(note, stock, pile, fin);
}

function renderBar() {
	const v = view;
	bar.replaceChildren();
	if (v.phase === "deal-over") {
		bar.append(button("rm-btn go", "NEXT DEAL", () => arcade.act({ next: v.deal })));
		return;
	}
	if (!inDeal()) return;
	const has = picked != null && v.cards.includes(picked);
	if (has) {
		bar.append(
			button("rm-btn", "◀", () => shift(picked, -1), "Move the card left"),
			button("rm-btn", "▶", () => shift(picked, 1), "Move the card right"),
			button("rm-btn", "NEW GROUP", () => alone(picked), "Put the card in a group of its own"),
		);
	} else bar.append(button("rm-btn", "SORT", sortHand, "Lay your hand in its best melds"));
	if (canPlay()) {
		const d = button("rm-btn", "DISCARD", () => (has ? discard(picked) : say("Tap a card to discard first")));
		d.setAttribute("aria-disabled", String(!has));
		const finishWith = has ? picked : v.ready;
		const c = button(`rm-btn${v.ready != null && (!has || picked === v.ready) ? " go" : ""}`, "DECLARE", () => (finishWith != null ? declare(finishWith) : say("Tap the card to finish with first")));
		c.setAttribute("aria-disabled", String(finishWith == null));
		bar.append(d, c);
	} else if (canDraw()) {
		const armed = Date.now() - dropArmed < 3000;
		bar.append(
			button(`rm-btn${armed ? " warn" : ""}`, armed ? `SURE? DROP` : `DROP · ${v.dropCost}`, () => {
				if (Date.now() - dropArmed < 3000) {
					dropArmed = 0;
					arcade.act({ drop: true });
				} else {
					dropArmed = Date.now();
					render();
					setTimeout(render, 3100);
				}
			}, `Drop out of this deal for ${v.dropCost} points`),
		);
	}
}

/** Card sizes for the hand: each card shows at least 44px (a finger), and the groups fit the room left. */
function handSizes(groups) {
	const W = Math.min(handEl.clientWidth || stage.clientWidth - 16, 640);
	const ST = 44;
	const cw = Math.max(50, Math.min(72, Math.floor(W / 5.6)));
	const pad = cw - ST;
	// Rows the groups take (flex-wrap: a group too wide wraps within itself).
	let rows = 1;
	let x = 0;
	const widths = [44, ...groups.map((g) => Math.min(W, g.length * ST + pad))];
	for (const w0 of widths) {
		const lines = Math.ceil(w0 / W);
		if (x && x + 8 + w0 > W) {
			rows++;
			x = 0;
		}
		rows += lines - 1;
		x += (x ? 8 : 0) + w0;
	}
	const used = statusEl.offsetHeight + seatsEl.offsetHeight + tableEl.offsetHeight + said.offsetHeight + bar.offsetHeight + 56 + 8 + 6 * 5;
	const room = stage.clientHeight - used - 8;
	const ch = Math.round(Math.max(56, Math.min(cw * 1.4, room / rows - 15 - 4)));
	handEl.style.setProperty("--hw", `${cw}px`);
	handEl.style.setProperty("--hh", `${ch}px`);
	handEl.style.setProperty("--st", `${ST}px`);
}

function renderHand() {
	const v = view;
	if (drag.busy) return void (handLate = true);
	if (!inDeal()) {
		// Out of the deal, or between deals: the hand as it stands, nothing to move.
		handEl.replaceChildren();
		if (v.phase === "play" && v.you >= 0 && v.cards.length) {
			handSizes(v.groups);
			handEl.append(...v.groups.map((g, k) => groupEl(g, k, false)));
		}
		return;
	}
	if (picked != null && !v.cards.includes(picked)) picked = null;
	handSizes(v.groups);
	// + first: a card in the air reflows the groups after it, never this.
	handEl.replaceChildren(newEl, ...v.groups.map((g, k) => groupEl(g, k, true)));
	fitHand();
}
function groupEl(g, k, live) {
	const v = view;
	const kind = v.groupKinds[k] ?? null;
	const box = el("div", `rm-group${kind ? " meld" : ""}`);
	box.dataset.group = String(k);
	box.append(el("span", "rm-kind", kind ? KIND_WORDS[kind] : "—"));
	box.setAttribute("aria-label", `Group ${k + 1}: ${kind ? KIND_WORDS[kind] : "no meld"}`);
	for (const id of g) {
		const b = el("button", `rm-card${picked === id ? " picked" : ""}`);
		b.type = "button";
		b.dataset.card = String(id);
		b.setAttribute("aria-label", cardWords(id));
		b.setAttribute("aria-pressed", String(picked === id));
		// Not disabled: any card can be picked up and moved, on your turn or not.
		if (!live) b.setAttribute("aria-disabled", "true");
		b.append(face(id));
		if (live) {
			b.addEventListener("click", () => {
				picked = picked === id ? null : id;
				render();
				handEl.querySelector(`[data-card="${id}"]`)?.focus();
				if (picked === id) say(cardWhy());
			});
			b.addEventListener("keydown", (e) => {
				if (picked !== id || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
				e.preventDefault();
				shift(id, e.key === "ArrowLeft" ? -1 : 1);
				handEl.querySelector(`[data-card="${id}"]`)?.focus();
			});
		}
		box.append(b);
	}
	// A very gentle arc within a group that sits on one line (a wrapped one
	// stays flat): enough to look held, never enough to hide a corner index.
	const W = Math.min(handEl.clientWidth || stage.clientWidth - 16, 640);
	const hw = parseFloat(handEl.style.getPropertyValue("--hw")) || 60;
	if (g.length > 1 && g.length * 44 + hw - 44 <= W) cardDrag.fan(box, { card: ".rm-card", spread: 1.2 });
	return box;
}

/** Shorter cards until the hand fits above the stage's bottom edge (never under 48px: still a finger). */
function fitHand() {
	const bottom = stage.getBoundingClientRect().bottom - parseFloat(getComputedStyle(stage).paddingBottom || "0");
	let ch = parseFloat(handEl.style.getPropertyValue("--hh")) || 80;
	for (let k = 0; k < 12 && ch > 48 && handEl.getBoundingClientRect().bottom > bottom + 0.5; k++) {
		ch = Math.max(48, ch - 4);
		handEl.style.setProperty("--hh", `${ch}px`);
	}
}

function sizes() {
	const w = Math.max(44, Math.min(64, Math.floor(stage.clientWidth / 6.4)));
	stage.style.setProperty("--tw", `${w}px`);
	stage.style.setProperty("--th", `${Math.round(w * 1.4)}px`);
}

// ------------------------------------------------------------ sheets

function closeSheet() {
	sheet?.remove();
	sheet = null;
}
/** A question over the table: a choice that costs points. */
function ask(title, text, yes, onYes) {
	closeSheet();
	sheet = el("div", "rm-sheet");
	sheet.dataset.sheet = "ask";
	const panel = el("div", "rm-panel");
	panel.setAttribute("role", "dialog");
	const row = el("div", "rm-row");
	row.append(
		button("rm-btn", "CANCEL", () => closeSheet()),
		button("rm-btn warn", yes, () => {
			closeSheet();
			onYes();
		}),
	);
	panel.append(el("h2", "", title), el("p", "", text), row);
	sheet.append(panel);
	stage.append(sheet);
}
const MODE_TEXT = { pool: "Counts add up deal after deal; reach 101 and you are out. The last one left wins.", points: "A single deal: the lowest count wins." };
const modeText = (mode, h) => (mode === "pool" ? MODE_TEXT.pool.replace("101", String(h.limit ?? RM.POOL)) : MODE_TEXT[mode]);
const JOKER_WORDS = { both: "printed jokers and the cut joker wild", cut: "only the cut joker wild" };
/** The pool's limit and the jokers in a few words, for the closed MORE OPTIONS line. */
const moreWords = (h) => `${h.mode === "pool" ? `Pool to ${h.limit ?? RM.POOL} · ` : ""}${JOKER_WORDS[h.jokers] ?? JOKER_WORDS.both}`;
/** The two other rules as rows of choices: the pool's limit (pool only) and the jokers. */
function moreRows(h, enabled, pick) {
	const row = (label, rule, list) => {
		const r = el("div", "rm-set");
		r.setAttribute("role", "group");
		r.setAttribute("aria-label", label);
		r.append(el("span", "", `${label}:`));
		for (const [value, text] of list) {
			const b = button("rm-pill", text, () => pick({ [rule]: value }));
			b.dataset[rule] = String(value);
			b.setAttribute("aria-pressed", String(h[rule] === value));
			b.disabled = !enabled || (rule === "limit" && h.mode !== "pool");
			r.append(b);
		}
		return r;
	};
	return [
		row("Pool to", "limit", RM.LIMITS.map((x) => [x, String(x)])),
		row("Wild", "jokers", [["both", "PRINTED + CUT"], ["cut", "CUT ONLY"]]),
	];
}
let moreOpen = false;
function renderSetup() {
	if (view.phase !== "setup") {
		if (sheet?.dataset.sheet === "setup") closeSheet();
		return;
	}
	const host = amHost();
	closeSheet();
	sheet = el("div", "rm-sheet");
	sheet.dataset.sheet = "setup";
	const panel = el("div", "rm-panel");
	panel.append(el("h2", "", "RUMMY"), el("p", "", "Indian Rummy, 13 cards. Make sequences and sets; declare with two sequences, one of them pure."));
	for (const mode of RM.MODES) {
		const b = button("rm-opt", null, () => arcade.act({ house: { mode } }));
		b.dataset.mode = mode;
		b.setAttribute("aria-pressed", String(view.house.mode === mode));
		const t = el("span", "t");
		t.append(el("b", "", RM.matchName({ ...view.house, mode })), el("small", "", modeText(mode, view.house)));
		b.append(t);
		b.disabled = !host;
		panel.append(b);
	}
	// The rest, folded: the defaults read in one line, so DEAL stays on the first screen.
	const more = button("rm-more", null, () => {
		moreOpen = !moreOpen;
		renderSetup();
	});
	more.setAttribute("aria-expanded", String(moreOpen));
	const words = el("span");
	words.append(document.createTextNode("More options: "), el("b", "", moreWords(view.house)));
	more.append(words, el("span", "chev", moreOpen ? "HIDE" : "SHOW"));
	panel.append(more);
	if (moreOpen) panel.append(...moreRows(view.house, host, (patch) => arcade.act({ house: patch })));
	const go = button("rm-btn go", host ? "DEAL" : "WAITING FOR THE HOST", () => arcade.act({ start: true }));
	go.disabled = !host;
	panel.append(go);
	sheet.append(panel);
	stage.append(sheet);
}

/** After a deal: every hand that was still in, its melds and the cards that counted, and the totals. */
function renderReveal() {
	const v = view;
	const open = (v.phase === "deal-over" || v.phase === "over") && v.outcome;
	if (!open) {
		if (sheet?.dataset.sheet === "reveal") closeSheet();
		return;
	}
	if (sheet && sheet.dataset.sheet !== "reveal") return; // a question is open
	closeSheet();
	sheet = el("div", "rm-sheet");
	sheet.dataset.sheet = "reveal";
	const o = v.outcome;
	const panel = el("div", "rm-panel");
	panel.append(el("h2", "", o.winner === v.you && !sharing() ? "You won the deal!" : o.winner >= 0 ? `${nameOf(o.winner)} won the deal` : "The deal is over"));
	const list = el("div", "rm-reveal");
	const order = v.seats.map((_, i) => i).filter((i) => o.status[i] !== "out");
	order.sort((a, b) => (a === o.winner ? -1 : b === o.winner ? 1 : o.points[a] - o.points[b]));
	for (const i of order) {
		const r = o.reveal[i];
		const st = o.status[i];
		const box = el("div", `rm-who${i === o.winner ? " won" : ""}`);
		box.dataset.seat = String(i);
		const hd = el("div", "hd");
		hd.append(seatMark(i), el("span", "nm", nameOf(i)), el("b", "", i === o.winner ? "0" : `+${o.points[i]}`));
		if (pool()) hd.append(document.createTextNode(` = ${v.totals[i]}${v.out[i] ? " · OUT" : ""}`));
		box.append(hd);
		const why = st === "dropped" ? `Dropped (${o.points[i]})` : r?.wrong ? `Wrong show: ${r.wrong}` : st === "won" ? (r?.groups.length ? "Declared" : "Last one left") : r && !r.groups.length ? "No pure sequence: every card counts" : "";
		if (why) box.append(el("span", "why", why));
		if (r && (r.groups.length || r.dead.length)) {
			const melds = el("div", "rm-melds");
			r.groups.forEach((g, k) => {
				const m = el("div", `rm-meld${r.kinds[k] ? " ok" : ""}`);
				const row = el("div", "");
				row.append(...g.map((c) => face(c, { mini: true })));
				m.append(el("span", "", r.kinds[k] ? KIND_WORDS[r.kinds[k]] : "—"), row);
				melds.append(m);
			});
			if (r.dead.length) {
				const m = el("div", "rm-meld");
				const row = el("div", "");
				row.append(...r.dead.map((c) => face(c, { mini: true, dead: true })));
				m.append(el("span", "", "counted"), row);
				melds.append(m);
			}
			box.append(melds);
		}
		list.append(box);
	}
	panel.append(list);
	if (v.phase === "deal-over") panel.append(button("rm-btn go rm-next-deal", "NEXT DEAL", () => arcade.act({ next: v.deal })));
	sheet.append(panel);
	stage.append(sheet);
}

// ------------------------------------------------------------ next game

let choosingNext = false;
const houseWords = (h) => `${RM.matchName(h)}${h.jokers === "cut" ? ", only the cut joker wild" : ""}`;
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
	const change = button("rm-btn rm-next-change", choosingNext ? "DONE" : "CHANGE", () => {
		choosingNext = !choosingNext;
		renderNext();
	}, choosingNext ? "Done choosing the next game" : "Change the next game");
	const what = el("span");
	what.append(document.createTextNode("Next game: "), el("b", "", houseWords(n.house)));
	const line = el("div", "rm-next-line");
	line.append(what, change);
	if (!choosingNext) return void nextEl.replaceChildren(line);
	const opts = RM.MODES.map((mode) => {
		const b = button("rm-opt", null, () => pickNext({ mode }));
		b.dataset.mode = mode;
		b.setAttribute("aria-pressed", String(n.house.mode === mode));
		const t = el("span", "t");
		t.append(el("b", "", RM.matchName({ ...n.house, mode })), el("small", "", modeText(mode, n.house)));
		b.append(t);
		return b;
	});
	nextEl.replaceChildren(line, ...opts, ...moreRows(n.house, true, pickNext));
}

// ------------------------------------------------------------ motion
// Every card another player moves is seen moving (Lokesh, 2026-12-08: "show
// the animation of the other placing, picking cards"), from and to their
// chip's card count: a draw from the stock (a back) or the pile (its face)
// flies to them, the pile showing the card under it at once; a discard or a
// declaration flies from them onto the pile, turning face up on the way,
// landing on the card it covers; the deal goes round from the dealer; at the
// end each hand shown flies in from its player. Yours too, when tapped (a
// drag already flew): a drawn card into its place in the hand, a thrown one
// onto the pile. Views wait their turn on the screen (cardDrag.paced), so a
// quick bot is still seen draw, then throw. Under reduced motion all of it
// simply appears (cards.js).

/** Where seat `i`'s cards are: its chip's count (its hand), else its chip. */
const seatSpot = (i) => seatsEl.querySelector(`.rm-seat[data-seat="${i}"] .cnt`) ?? seatsEl.querySelector(`.rm-seat[data-seat="${i}"]`);
/** The table as it stood before a view: where its cards were, to fly from. */
function tableNow() {
	return {
		stock: stockEl.getBoundingClientRect(),
		pile: pileEl.getBoundingClientRect(),
		pileFace: pileEl.querySelector(".rm-face:not(.rm-under)")?.cloneNode(true) ?? null,
		hand: new Map([...handEl.querySelectorAll(".rm-card")].map((c) => [Number(c.dataset.card), c.getBoundingClientRect()])),
	};
}
// For the tests: what was set moving, newest last ({ kind, seat, from, to }).
const motions = [];
function noted(kind, seat, from, to, ran) {
	motions.push({ kind, seat, from, to, ran: !!ran });
	if (motions.length > 60) motions.shift();
}
const FLY = 360; // one card's flight
/** One thing that happened (a log event), shown moving after `delay`; how long it takes. */
function show(e, pre, before, delay) {
	const v = view;
	const mine = e.seat === v.you;
	if (e.kind === "draw") {
		if (mine) {
			if (dragDrew) return (dragDrew = false), 0;
			const got = v.cards.find((c) => !before.cards.includes(c));
			const to = handEl.querySelector(`.rm-card[data-card="${got}"]`);
			noted("draw", e.seat, e.from, "hand", cardDrag.arrive(to, e.from === "pile" ? pre.pile : pre.stock, { delay, flip: e.from === "stock", ms: FLY }));
			return FLY;
		}
		const face = e.from === "pile" ? pre.pileFace : null;
		noted("draw", e.seat, e.from, "seat", cardDrag.depart(e.from === "pile" ? pre.pile : pre.stock, seatSpot(e.seat), { face, delay, ms: FLY }));
		return FLY;
	}
	if (e.kind === "discard" || e.kind === "declare") {
		const top = pileEl.querySelector(".rm-face:not(.rm-under)");
		if (mine && dragThrew === e.card) return (dragThrew = null), 0;
		const from = mine ? (pre.hand.get(e.card) ?? handEl) : seatSpot(e.seat);
		noted(e.kind, e.seat, mine ? "hand" : "seat", "pile", top && v.top === e.card && cardDrag.arrive(top, from, { delay, flip: !mine, ms: FLY }));
		return FLY;
	}
	if (e.kind === "deal") {
		// Round the table from the dealer: a few backs to each of the others, your hand one card after another.
		const from = seatSpot(e.seat) ?? stockEl;
		const others = v.seats.map((_, i) => i).filter((i) => i !== v.you && v.status[i] === "in");
		others.forEach((i, k) => cardDrag.depart(from, seatSpot(i), { delay: delay + 50 * k, ms: 260, size: pre.stock }));
		const lead = 50 * others.length;
		const cards = [...handEl.querySelectorAll(".rm-card")];
		cards.forEach((c, j) => cardDrag.arrive(c, from, { delay: delay + lead + 35 * j, ms: 280, flip: true }));
		noted("deal", e.seat, "seat", "hands", cards.length || others.length);
		return lead + 35 * cards.length + 280;
	}
	if (e.kind === "reshuffle") {
		for (let j = 0; j < 3; j++) cardDrag.depart(pre.pile, stockEl, { delay: delay + j * 70, ms: 300 });
		noted("reshuffle", -1, "pile", "stock", true);
		return 440;
	}
	return 0;
}
/** At the end, each hand shown flies in from its player's place, face up as it comes. */
function showReveal(delay) {
	if (sheet?.dataset.sheet !== "reveal") return;
	for (const who of sheet.querySelectorAll(".rm-who[data-seat]")) {
		const i = Number(who.dataset.seat);
		const from = i === view.you ? handEl : seatSpot(i);
		const cards = who.querySelectorAll(".rm-face");
		[...cards].forEach((c, j) => cardDrag.arrive(c, from, { delay: delay + j * 30, ms: 300, flip: i !== view.you }));
		noted("reveal", i, "seat", "sheet", cards.length);
	}
}

function render() {
	if (!view) return;
	sizes();
	renderStatus();
	renderSeats();
	renderTable();
	renderBar();
	renderHand();
	renderNext();
}

arcade.on("view", cardDrag.paced(({ state }) => {
	const before = view;
	const pre = tableNow();
	view = state;
	cols = arcade.seatColors?.(state.seats) ?? [];
	if (!before || before.match !== state.match || before.deal !== state.deal) {
		picked = null;
		placeDraw = null;
	}
	// The phone has changed hands (people beside you, the platform's cover
	// between them): the new hand simply appears; nothing picked, dragged or
	// flying from the last person's carries over.
	const passed = !!before && before.you !== state.you;
	if (passed) {
		picked = null;
		placeDraw = null;
		dragDrew = false;
		dragThrew = null;
	}
	if (!before || before.match !== state.match) shownLog = 0;
	// A card just thrown on the pile: whose, for its edge.
	if (before && state.top != null && state.top !== before.top) {
		const by = [...state.log].reverse().find((e) => e.kind === "discard" && e.card === state.top)?.seat;
		if (by != null) {
			edge = { card: state.top, seat: by, until: Date.now() + EDGE_MS };
			setTimeout(() => pileEl.querySelector(".rm-face.by")?.classList.remove("by"), EDGE_MS);
		}
	}
	// A card dragged in from the stock or the pile goes where it was let go.
	if (placeDraw && state.drawn && state.cards.length > placeDraw.had.size) {
		const got = state.cards.find((c) => !placeDraw.had.has(c));
		const at = placeDraw;
		placeDraw = null;
		if (got != null) {
			const groups = state.groups.map((g) => g.filter((c) => c !== got)).filter((g) => g.length);
			if (at.group >= groups.length) groups.push([got]);
			else groups[at.group].splice(Math.max(0, Math.min(at.index, groups[at.group].length)), 0, got);
			setGroups(groups);
			arcade.act({ arrange: groups });
		}
	} else if (placeDraw && !canDraw() && !state.drawn) placeDraw = null;
	const fresh = state.log.filter((e) => e.n > shownLog);
	// Moving only within a game already on the table (a first view, or a new match, just appears).
	const moving = passed ? [] : before && before.match === state.match && before.phase !== "setup" ? fresh : fresh.filter((e) => e.kind === "deal" && before?.match === state.match);
	if (fresh.length) {
		said.textContent = tell(fresh.at(-1));
		shownLog = fresh.at(-1).n;
	}
	// The card a discard lands on stays under it while it flies (unless it was just drawn: what lies under that, nobody here knows).
	if (before && moving.some((e) => e.kind === "discard" || e.kind === "declare")) under = moving.some((e) => e.kind === "draw" && e.from === "pile") ? null : before.top;
	if (state.phase === "setup") said.textContent = "";
	// The host moves the table on to the next deal if nobody taps NEXT DEAL.
	clearTimeout(nextTimer);
	if (state.phase === "deal-over" && amHost()) nextTimer = setTimeout(() => arcade.act({ next: state.deal }), NEXT_MS);
	// The rules played, kept on the host's phone for its next one-tap start.
	if (state.phase === "play" && amHost()) keepHouse(state.house);
	renderSetup();
	renderReveal();
	render();
	let t = 0;
	for (const e of moving) t += show(e, pre, before, t);
	if (moving.some((e) => e.kind === "deal-end" || (e.kind === "declare" && e.ok))) showReveal(t);
	clearTimeout(underTimer);
	if (under != null) {
		underTimer = setTimeout(() => {
			under = null;
			pileEl.querySelector(".rm-under")?.remove();
		}, t + 40);
	}
	dragDrew = false;
	dragThrew = null;
	// Shown once its cards are down (the end card waits for it).
	setTimeout(() => arcade.idle?.(), cardDrag.flying);
}));
arcade.on("rejected", (m) => {
	said.textContent = m.reason;
});
arcade.on("roster", () => view && (renderSetup(), renderReveal(), render()));
addEventListener("resize", render);
new ResizeObserver(() => render()).observe(stage);

/** For the tests: the view, whose turn, the card tapped, where a drawn card is to go, and what was set moving. */
arcade.debug = () => ({ ...(view ?? { seats: [], cards: [], groups: [] }), seat: arcade.seat ?? null, shared: arcade.shared ?? null, motions: motions.map((m) => ({ ...m })), myTurn: myTurn(), picked, placeDraw: placeDraw && { group: placeDraw.group, index: placeDraw.index }, host: amHost(), kept: lastHouse && { ...lastHouse } });
