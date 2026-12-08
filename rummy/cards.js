// generated from shared/cards.js — edit there, then: node shared/sync.mjs
// shared/cards.js — picking cards up: the drag layer the card games share.
//
// A plain script, no modules (the games load classic <script> tags). The
// arcade copies only a game's own folder, so each game carries its own copy
// (shared/sync.mjs writes them; edit this file, never a copy).
//
// Lokesh, 2026-12-06: "allow the user to rearrange the cards by dragging and
// dropping the cards, and make all interactions feel real". This file draws
// no card: each game draws its own faces, and hands this the elements.
//
//   const drag = cardDrag({
//     hand,                       // the element holding your hand
//     card: ".tn-card",           // a card in it (each carries data-card)
//     group: ".rm-group",         // optional: groups of cards in the hand (Rummy's melds)
//     newGroup: () => el,         // optional: drop here to start a new group
//     targets: () => [{ el, name, accepts: (id) => bool }],   // the trick, the discard pile…
//     sources: () => [{ el, name, face: () => node }],         // the stock, the discard pile…
//     onDrop: (id, name) => bool, // a card let go on a target that takes it: false springs it back
//     onDraw: (name, at) => void, // a source let go on the hand, at { group, index }
//     onArrange: (groups) => void,// the hand rearranged: [[id…]…] (one group without `group`)
//     onEnd: () => void,          // a card has come down, wherever (run a re-render held meanwhile)
//   });
//   drag.busy                     // a card is in the air (a game holds a re-render)
//
// And the cards' own motion, for any element a game has just drawn:
//
//   cardDrag.arrive(el, from, { delay, flip })  // el flies in from `from` (an element or a rect) to where
//                                               // it now stands: a deal, a draw, another player's card
//                                               // (`flip`: face down, turned face up on the way)
//   cardDrag.depart(from, to, { face, flip })   // a copy (`face`, or a back) flies from `from` to `to` and is
//                                               // gone: another player drawing, a card laid aside
//   cardDrag.deal(els, from)                    // each of els arrives from `from`, one after another
//   cardDrag.sweep(els, to)                     // a finished trick gathered up and off to `to` (its taker)
//   cardDrag.paced(onView)                      // views shown in turn, each once the last one's cards are down
//
// Each lands at a slight angle and on a slight arc of its own, so no two
// look the same. Lokesh, 2026-12-08: "in the cards play, show the animation
// of the other placing, picking cards": every card another player moves is
// seen moving, from and to their place at the table; a bot quicker than a
// card's flight waits its turn on the screen (`paced`), never on the rules.
//
// And how the cards sit (Lokesh, 2026-12-07: "improvise the ui/ux of card
// games" — a fanned hand, the table's look):
//
//   cardDrag.fan(rowEl, { card, low })  // the row's cards in a gentle arc, held like a hand;
//                                       // `low(el)` true: that card sits lower (it does not play now)
//   class "cd-felt"                     // a table surface: the theme's surface, faintly tinted, with a weave
//   class "cd-back"                     // a card's back: a pattern in the accent, inside a border
//
// A pressed card in a fanned row lifts and its neighbours lean away from it
// (`cd-press`, while the finger is down), so the card about to be picked up
// is the one that shows.
//
// ## How it feels
//
// A press that moves (MOVE_PX) picks the card up: a copy lifts off under the
// finger — a little larger, a shadow, tilting with the way it is moving —
// and its place in the hand stays open. Over the hand, the cards slide apart
// where it would go (each move is a FLIP: the cards step to their new places
// and glide there). Over a target that takes it, the target lights up; let
// go and the card flies onto it. Anywhere else, or on a target that refuses
// it, it springs back to its place. A short buzz marks a pick-up and a card
// landing on a target (arcade.haptic: off when the player turned vibration
// off in the arcade's Settings). A press that does not move is a tap: the
// game's own click (playing the card) runs, so a tap and the keyboard play as
// they always did. Under reduced motion nothing flies or glides.
//
// Cards are compared by data-card, as strings; a game parses its own ids.

(function () {
	"use strict";
	if (typeof window.cardDrag === "function") return;

	const MOVE_PX = 6; // a press that moves this far picks the card up
	const LIFT = 1.08; // the card in the hand's scale
	const FLY_MS = 200; // onto a target, or back to its place
	const SLIDE_MS = 160; // the hand making room
	const REACH = 28; // px around the hand and a target that still count as over it

	const CSS = `
	.cd-ghost { position: fixed; left: 0; top: 0; z-index: 1000; pointer-events: none; margin: 0; transform-origin: 50% 60%;
		filter: drop-shadow(0 10px 14px rgb(0 0 0 / 0.28)); will-change: transform; } /* theme-exempt: a shadow is dark in every theme */
	.cd-gap { visibility: hidden; }
	/* A card in flight that is not in the layout (cardDrag.depart), and the back over a card turning face up on the way. */
	.cd-fly { z-index: 900; pointer-events: none; will-change: transform; filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.25)); } /* theme-exempt: a shadow is dark in every theme */
	.cd-cover { position: absolute; inset: 0; z-index: 9; box-sizing: border-box; pointer-events: none; margin: 0; }
	/* The fan (cardDrag.fan): each card's angle and drop set as --fan-r / --fan-y. */
	.cd-fanned > * { transform: translateY(calc(var(--fan-y, 0px) + var(--fan-low, 0px) + var(--fan-lift, 0px))) rotate(calc(var(--fan-r, 0deg) + var(--fan-lean, 0deg)));
		transform-origin: 50% 140%; transition: transform 140ms ease-out; }
	.cd-fanned > .cd-low { --fan-low: 7px; }
	.cd-fanned > .cd-press { --fan-lift: -14px; z-index: 2; }
	.cd-fanned > .cd-press ~ * { --fan-lean: 3deg; }
	.cd-fanned > .cd-before { --fan-lean: -3deg; }
	@media (hover: hover) { .cd-fanned > *:hover { --fan-lift: -8px; } }
	@media (prefers-reduced-motion: reduce) { .cd-fanned > * { transition: none; } }
	/* The table's surface and a card's back, from the theme. */
	.cd-felt { background-color: color-mix(in oklch, var(--surface, Canvas) 88%, var(--accent, gray));
		background-image: repeating-linear-gradient(45deg, color-mix(in oklch, var(--ink, CanvasText) 4%, transparent) 0 1px, transparent 1px 5px),
			repeating-linear-gradient(-45deg, color-mix(in oklch, var(--ink, CanvasText) 4%, transparent) 0 1px, transparent 1px 5px);
		box-shadow: inset 0 0 24px color-mix(in oklch, var(--ink, CanvasText) 12%, transparent); border-radius: 18px; }
	.cd-back { background-color: var(--surface, Canvas); border: 2px solid var(--rule, gray); border-radius: 8px;
		background-image: repeating-linear-gradient(45deg, color-mix(in oklch, var(--accent, gray) 55%, transparent) 0 3px, transparent 3px 8px),
			repeating-linear-gradient(-45deg, color-mix(in oklch, var(--accent, gray) 35%, transparent) 0 3px, transparent 3px 8px);
		background-clip: padding-box; box-shadow: inset 0 0 0 4px var(--surface, Canvas); }
	.cd-over { outline: 2px dashed var(--accent, currentColor); outline-offset: 4px; border-radius: 10px; }
	/* No text selection, callout or native drag on what is picked up: on a
	   phone a long press otherwise starts the browser's own drag of the
	   card's text, a second translucent card under the finger. */
	.cd-hand-live, .cd-hand-live *, .cd-source, .cd-source * { touch-action: none; user-select: none; -webkit-user-select: none;
		-webkit-touch-callout: none; -webkit-user-drag: none; }
	`;
	function injectCss() {
		if (document.getElementById("cd-css")) return;
		const style = document.createElement("style");
		style.id = "cd-css";
		style.textContent = CSS;
		document.head.append(style);
	}
	const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
	const buzz = (ms) => window.arcade?.haptic?.(ms);
	const inside = (r, x, y, pad) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;

	window.cardDrag = function cardDrag({ hand, card, group = null, newGroup = null, targets = () => [], sources = () => [], onDrop, onDraw, onArrange, onEnd }) {
		injectCss();
		hand.classList.add("cd-hand-live");
		// The browser's own drag and long-press menu never start on a card.
		const noNative = (e) => (hand.contains(e.target) || sources().some((s) => s.el?.contains(e.target))) && e.preventDefault();
		document.addEventListener("dragstart", noNative, true);
		document.addEventListener("selectstart", noNative, true);
		document.addEventListener("contextmenu", noNative, true);
		const groupsOf = () => (group ? [...hand.querySelectorAll(group)] : [hand]);
		const cardsIn = (g) => [...g.querySelectorAll(card)].filter((c) => !c.classList.contains("cd-ghost"));

		let press = null; // { id, x0, y0, el, from: "hand" | source name, src }
		let held = null; // the card in the air: { ghost, gap, dx, dy, over, vx, lastX, lastT, from, src, id }
		let swallow = false;

		/** Every card's place before a change, so each can glide from it to the new one. */
		function flip(change) {
			const all = groupsOf().flatMap(cardsIn);
			const before = new Map(all.map((c) => [c, c.getBoundingClientRect()]));
			change();
			if (reduced()) return;
			for (const c of all) {
				if (c === held?.gap) continue;
				const a = before.get(c);
				const b = c.getBoundingClientRect();
				const dx = a.left - b.left;
				const dy = a.top - b.top;
				// Added to the card's own transform, so a fanned card keeps its angle as it slides.
				if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: SLIDE_MS, easing: "ease-out", composite: "add" });
			}
		}

		/** Where in the hand a card let go at (x, y) would go: { group, before } (before: a card, or null for the end). */
		function slotAt(x, y) {
			const nu = newGroup?.();
			if (nu && inside(nu.getBoundingClientRect(), x, y, 6)) return { group: null, nu };
			let best = null;
			for (const g of groupsOf()) {
				for (const c of cardsIn(g)) {
					if (c === held?.gap) continue;
					const r = c.getBoundingClientRect();
					const d = Math.hypot(x - (r.left + r.width / 2), (y - (r.top + r.height / 2)) * 1.6);
					if (!best || d < best.d) best = { d, g, c, r };
				}
			}
			if (!best) return { group: groupsOf()[0], before: null };
			const after = x > best.r.left + best.r.width / 2;
			return { group: best.g, before: after ? best.c.nextElementSibling && best.c.nextElementSibling.matches(card) ? best.c.nextElementSibling : null : best.c };
		}

		/** The hand as it now stands, the card in the air in its open place. */
		const arrangement = () => groupsOf().map((g) => cardsIn(g).map((c) => c.dataset.card)).filter((g) => g.length);

		function lift(e, from, src, node, id) {
			const r = node.getBoundingClientRect();
			const ghost = (from === "hand" ? node : src.face?.() ?? node).cloneNode(true);
			ghost.classList.add("cd-ghost");
			ghost.classList.remove("cd-gap");
			ghost.removeAttribute("id");
			ghost.style.width = `${r.width}px`;
			ghost.style.height = `${r.height}px`;
			// In the hand, not the body: a game sizes its cards with custom
			// properties set on the hand, which the copy must still inherit.
			// (Fixed, so it is out of the hand's flow; cardsIn skips it.)
			hand.append(ghost);
			held = { ghost, gap: from === "hand" ? node : null, dx: e.clientX - r.left, dy: e.clientY - r.top, over: null, vx: 0, tilt: 0, lastX: e.clientX, lastT: e.timeStamp, from, src, id, slot: null };
			if (held.gap) held.gap.classList.add("cd-gap");
			buzz(6);
			move(e);
		}

		function move(e) {
			const h = held;
			const dt = Math.max(1, e.timeStamp - h.lastT);
			h.vx = h.vx * 0.6 + ((e.clientX - h.lastX) / dt) * 0.4;
			h.lastX = e.clientX;
			h.lastT = e.timeStamp;
			// It leans into the way it is going, as a card held by a corner does.
			h.tilt = reduced() ? 0 : Math.max(-14, Math.min(14, h.vx * 9));
			h.ghost.style.transform = `translate(${e.clientX - h.dx}px, ${e.clientY - h.dy}px) rotate(${h.tilt}deg) scale(${LIFT})`;

			let over = null;
			if (h.from === "hand") {
				for (const t of targets()) {
					if (t.el && inside(t.el.getBoundingClientRect(), e.clientX, e.clientY, REACH) && t.accepts(h.id)) over = t;
				}
			}
			if (h.over?.el !== over?.el) {
				h.over?.el.classList.remove("cd-over");
				over?.el.classList.add("cd-over");
			}
			h.over = over;
			if (over) return;
			const nu = newGroup?.();
			const overHand = inside(hand.getBoundingClientRect(), e.clientX, e.clientY, REACH) || (nu && inside(nu.getBoundingClientRect(), e.clientX, e.clientY, REACH));
			h.slot = overHand ? slotAt(e.clientX, e.clientY) : null;
			nu?.classList.toggle("cd-over", !!h.slot?.nu);
			// Make room: the card's open place moves to where it would go.
			if (h.gap && h.slot && !h.slot.nu && (h.gap.parentElement !== h.slot.group || h.gap.nextElementSibling !== h.slot.before) && h.slot.before !== h.gap) {
				flip(() => h.slot.group.insertBefore(h.gap, h.slot.before));
			}
		}

		/** The ghost to `rect` (a target, or the card's place), then gone. */
		function fly(ghost, rect, done) {
			if (reduced() || !rect) {
				ghost.remove();
				return done?.();
			}
			const to = `translate(${rect.left}px, ${rect.top}px) rotate(0deg) scale(1)`;
			const a = ghost.animate([{ transform: ghost.style.transform }, { transform: to }], { duration: FLY_MS, easing: "cubic-bezier(0.2, 0.8, 0.3, 1.1)", fill: "forwards" });
			a.onfinish = () => {
				ghost.remove();
				done?.();
			};
		}

		function drop() {
			const h = held;
			held = null;
			h.over?.el.classList.remove("cd-over");
			newGroup?.()?.classList.remove("cd-over");
			const settle = () => h.gap?.classList.remove("cd-gap");
			if (h.over) {
				const ok = onDrop?.(h.id, h.over.name) !== false;
				if (ok) {
					buzz(12);
					const r = h.over.el.getBoundingClientRect();
					const g = h.ghost.getBoundingClientRect();
					return fly(h.ghost, { left: r.left + (r.width - g.width / LIFT) / 2, top: r.top + (r.height - g.height / LIFT) / 2 }, settle);
				}
				return fly(h.ghost, h.gap?.getBoundingClientRect(), settle);
			}
			if (h.from !== "hand") {
				// Drawn: let go on the hand, it goes where it was let go.
				if (h.slot) {
					const g = h.slot.nu ? groupsOf().length : groupsOf().indexOf(h.slot.group);
					const index = h.slot.nu ? 0 : h.slot.before ? cardsIn(h.slot.group).indexOf(h.slot.before) : cardsIn(h.slot.group).length;
					onDraw?.(h.src.name, { group: g, index });
					return fly(h.ghost, h.slot.before?.getBoundingClientRect() ?? hand.getBoundingClientRect());
				}
				return fly(h.ghost, h.src.el.getBoundingClientRect());
			}
			if (h.slot?.nu) {
				// A new group: the game makes it (it owns the markup).
				const groups = arrangement().map((g) => g.filter((x) => x !== h.id)).filter((g) => g.length);
				groups.push([h.id]);
				fly(h.ghost, newGroup().getBoundingClientRect(), settle);
				return onArrange?.(groups);
			}
			fly(h.ghost, h.gap.getBoundingClientRect(), settle);
			onArrange?.(arrangement());
		}

		function down(e, from, src, node) {
			if (held || press || e.button > 0) return;
			press = { x0: e.clientX, y0: e.clientY, from, src, node, id: from === "hand" ? node.dataset.card : null, pid: e.pointerId };
		}
		hand.addEventListener("pointerdown", (e) => {
			const c = e.target.closest?.(card);
			if (c && hand.contains(c) && !c.classList.contains("cd-ghost")) down(e, "hand", null, c);
		});
		document.addEventListener(
			"pointerdown",
			(e) => {
				for (const s of sources()) {
					s.el?.classList.add("cd-source");
					if (s.el && s.el.contains(e.target)) return down(e, s.name, s, s.el);
				}
			},
			true,
		);
		document.addEventListener("pointermove", (e) => {
			if (held) return move(e);
			if (!press || e.pointerId !== press.pid) return;
			if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < MOVE_PX) return;
			const p = press;
			press = null;
			try {
				p.node.setPointerCapture?.(e.pointerId);
			} catch {}
			lift(e, p.from, p.src, p.node, p.id);
		});
		const up = (e) => {
			if (press && e.pointerId === press.pid) press = null; // a tap: the game's click
			if (!held) return;
			swallow = true;
			setTimeout(() => (swallow = false), 0);
			if (e.type === "pointercancel") held.over = null;
			drop();
			onEnd?.();
		};
		document.addEventListener("pointerup", up);
		document.addEventListener("pointercancel", up);
		// The click a drag ends in is not a tap.
		document.addEventListener(
			"click",
			(e) => {
				if (!swallow) return;
				swallow = false;
				e.stopImmediatePropagation();
				e.preventDefault();
			},
			true,
		);

		return {
			get busy() {
				return !!held;
			},
		};
	};

	// ---------------------------------------------------------- motion
	const rectOf = (x) => (x && typeof x.getBoundingClientRect === "function" ? x.getBoundingClientRect() : x);
	const tilt = (k = 1) => (Math.random() - 0.5) * 16 * k;
	// When the last card set moving comes down (performance.now()): `paced` waits for it.
	let landsAt = 0;
	const lands = (end) => (landsAt = Math.max(landsAt, performance.now() + end));
	/** A card's back, for a card that travels face down. */
	const backNode = () => {
		const b = document.createElement("div");
		b.className = "cd-back";
		return b;
	};
	/**
	 * A cover over `host` showing its back until the card turns edge-on
	 * (`at`, 0–1 of the flight), then gone (`down`: the other way round):
	 * a card turned over as it travels. Added to the card, so it moves with it.
	 */
	function cover(host, { at, ms, delay, easing, down = false }) {
		const c = backNode();
		c.classList.add("cd-cover");
		if (getComputedStyle(host).position === "static") host.style.position = "relative";
		host.append(c);
		const on = { opacity: 1 };
		const off = { opacity: 0 };
		const a = c.animate(
			[
				{ ...(down ? off : on), offset: 0 },
				{ ...(down ? off : on), offset: at },
				{ ...(down ? on : off), offset: Math.min(1, at + 0.01) },
				{ ...(down ? on : off), offset: 1 },
			],
			{ duration: ms, delay, easing, fill: "both" },
		);
		a.onfinish = a.oncancel = () => c.remove();
		return c;
	}
	/**
	 * `el` flies in from `from` (element or rect) to its place. `flip`: it
	 * comes face down and turns face up on the way (another player's card,
	 * which only its player has seen).
	 */
	window.cardDrag.arrive = function arrive(el, from, { delay = 0, flip = false, ms = 320 } = {}) {
		const a = rectOf(from);
		if (!el || !a || reduced()) return null;
		const b = el.getBoundingClientRect();
		if (!b.width) return null;
		injectCss();
		const dx = a.left + a.width / 2 - (b.left + b.width / 2);
		const dy = a.top + a.height / 2 - (b.top + b.height / 2);
		const k = Math.min(1, Math.max(0.3, a.width / b.width));
		// It ends where it rests (a fanned card's own angle), not at none and a snap.
		const rest = getComputedStyle(el).transform;
		const at = rest && rest !== "none" ? ` ${rest}` : "";
		// A little off the straight line, a different way each time: a card is tossed, not slid.
		const bow = tilt(1.5);
		const start = `translate(${dx}px, ${dy}px) rotate(${tilt(2)}deg) scale(${k})${flip ? " perspective(600px) rotateY(180deg)" : ""}${at}`;
		const easing = "cubic-bezier(0.2, 0.7, 0.3, 1)";
		const anim = el.animate(
			[
				{ transform: start, offset: 0 },
				{ transform: `translate(${dx * 0.45 - dy * bow * 0.01}px, ${dy * 0.45 + dx * bow * 0.01}px) rotate(${tilt()}deg) scale(${(k + 1) / 2})${flip ? " perspective(600px) rotateY(90deg)" : ""}${at}`, offset: 0.45 },
				{ transform: `rotate(${tilt(0.4)}deg)${flip ? " perspective(600px) rotateY(0deg)" : ""}${at}`, offset: 0.85 },
				{ transform: at.trim() || "none" },
			],
			{ duration: ms, delay, easing, fill: "backwards" },
		);
		if (flip) cover(el, { at: 0.45, ms, delay, easing });
		// Waiting its turn, it is not shown at all (not sitting where it comes from: that place may still show it).
		if (delay) el.animate({ visibility: ["hidden", "hidden"] }, { duration: delay });
		if (delay) setTimeout(() => buzz(4), delay + ms * 0.8);
		lands(delay + ms);
		return anim;
	};
	/**
	 * A card that leaves `from` for `to` (elements or rects) and is gone when
	 * it gets there: another player drawing from the stock or the pile, a card
	 * laid aside. It is a copy (`face`, a node, or a back), so the place it
	 * left can show what is under it at once. `flip` "up" or "down": it turns
	 * over on the way. `hold`: it stays at `to` that long; `back`: then it
	 * goes back to `from` (a card shown, then taken back). `size` (an element
	 * or a rect): the copy is a card that size, centred on `from`. `into`: the
	 * element it is put in (default the body; one whose custom properties it needs).
	 */
	window.cardDrag.depart = function depart(from, to, { face = null, delay = 0, ms = 340, flip = false, hold = 0, back = false, into = null, size = null } = {}) {
		const r = rectOf(from);
		const z = rectOf(size);
		// `size`: a card that size, centred on `from` (a seat's chip is not card-shaped).
		const a = r && z?.width ? { left: r.left + r.width / 2 - z.width / 2, top: r.top + r.height / 2 - z.height / 2, width: z.width, height: z.height } : r;
		const b = rectOf(to);
		if (!a || !b || !a.width || reduced()) return null;
		injectCss();
		const g = face ? face.cloneNode(true) : backNode();
		g.classList.add("cd-fly");
		g.removeAttribute("id");
		Object.assign(g.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, margin: "0", boxSizing: "border-box" });
		(into ?? document.body).append(g);
		const dx = b.left + b.width / 2 - (a.left + a.width / 2);
		const dy = b.top + b.height / 2 - (a.top + a.height / 2);
		const k = Math.min(1, Math.max(0.3, b.height / a.height));
		const bow = tilt(1.5);
		// Turning over: face up ("up") from its back at 180° to 0°; face down ("down") from 0° to 180°, the back over it from the edge on.
		const ry = (deg) => (flip ? ` perspective(600px) rotateY(${deg}deg)` : "");
		const [r0, r1] = flip === "down" ? [0, 180] : [180, 0];
		const mid = `translate(${dx * 0.5 - dy * bow * 0.01}px, ${dy * 0.5 + dx * bow * 0.01}px) rotate(${tilt()}deg) scale(${(k + 1) / 2 + 0.06})${ry(90)}`;
		const end = `translate(${dx}px, ${dy}px) rotate(${tilt(0.6)}deg) scale(${k})${ry(r1)}`;
		const startT = `rotate(0deg) scale(1)${ry(r0)}`;
		const total = ms * (back ? 2 : 1) + hold;
		const f = (t) => t / total;
		const frames = [{ transform: startT, opacity: 1, offset: 0 }, { transform: mid, opacity: 1, offset: f(ms * 0.5) }];
		if (back) frames.push({ transform: end, opacity: 1, offset: f(ms) }, { transform: end, opacity: 1, offset: f(ms + hold) }, { transform: `rotate(0deg) scale(1)${ry(r1)}`, opacity: 1, offset: 1 });
		else if (hold) frames.push({ transform: end, opacity: 1, offset: f(ms) }, { transform: end, opacity: 0, offset: 1 });
		else frames.push({ transform: end, opacity: 1, offset: 0.82 }, { transform: end, opacity: 0, offset: 1 });
		const easing = "cubic-bezier(0.3, 0.6, 0.35, 1)";
		const anim = g.animate(frames, { duration: total, delay, easing: back || hold ? "ease-in-out" : easing, fill: "both" });
		anim.onfinish = anim.oncancel = () => g.remove();
		if (delay) g.animate({ visibility: ["hidden", "hidden"] }, { duration: delay });
		// Under the copy, the back until it turns: face down to face up ("up"), or the other way.
		if (flip) cover(g, { at: f(ms * 0.5), ms: total, delay, easing: back || hold ? "ease-in-out" : easing, down: flip === "down" });
		lands(delay + total);
		return anim;
	};
	/** Each of `els` arrives from `from`, one after another: a deal. */
	window.cardDrag.deal = function deal(els, from, { gap = 45, flip = false, delay = 0 } = {}) {
		[...els].forEach((el, i) => window.cardDrag.arrive(el, from, { delay: delay + i * gap, ms: 280, flip }));
	};
	/** A finished trick gathered to the middle and off to `to` (its taker), then hidden. */
	window.cardDrag.sweep = function sweep(els, to, { ms = 380 } = {}) {
		const b = rectOf(to);
		if (!b || reduced()) return;
		for (const el of els) {
			const a = el.getBoundingClientRect();
			const dx = b.left + b.width / 2 - (a.left + a.width / 2);
			const dy = b.top + b.height / 2 - (a.top + a.height / 2);
			const rest = getComputedStyle(el).transform;
			const at = rest && rest !== "none" ? ` ${rest}` : "";
			el.animate(
				[{ transform: at.trim() || "none", opacity: 1 }, { transform: `translate(${dx * 0.15}px, ${dy * 0.15}px) rotate(${tilt()}deg)${at}`, opacity: 1, offset: 0.3 }, { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0 }],
				{ duration: ms, easing: "ease-in", fill: "forwards" },
			);
		}
		lands(ms);
	};
	/**
	 * Views shown one after another, each once the cards the last one set
	 * moving have come down: a bot that moves faster than a card flies is
	 * still seen moving, in order. Only the showing waits (the rules have
	 * already moved on). More than `most` waiting: the rest are shown at once
	 * (catching up beats falling behind).
	 *
	 *   arcade.on("view", cardDrag.paced(({ state }) => { … }));
	 */
	window.cardDrag.paced = function paced(show, { most = 3 } = {}) {
		const queue = [];
		let timer = 0;
		function run() {
			timer = 0;
			while (queue.length) {
				const wait = landsAt - performance.now();
				if (wait > 16 && queue.length <= most) return void (timer = setTimeout(run, wait));
				show(...queue.shift());
			}
		}
		return (...args) => {
			queue.push(args);
			if (queue.length > most) {
				clearTimeout(timer);
				run();
			} else if (!timer) run();
		};
	};
	/** Milliseconds until the cards in the air have come down (0: none are). */
	Object.defineProperty(window.cardDrag, "flying", { get: () => Math.max(0, landsAt - performance.now()) });

	/**
	 * The row's cards in a gentle arc, as a hand holds them: the middle card
	 * upright, the outer ones turned out and a little lower. `low(el)`: that
	 * card sits lower (it does not play now). Call after the row is built.
	 */
	window.cardDrag.fan = function fan(row, { card = "*", low = null, spread = 2.2 } = {}) {
		if (!row) return;
		const cards = [...row.children].filter((c) => c.matches(card) && !c.classList.contains("cd-ghost"));
		row.classList.add("cd-fanned");
		const mid = (cards.length - 1) / 2;
		const step = Math.min(spread, 14 / Math.max(1, mid)); // never more than ±14° at the ends
		cards.forEach((c, i) => {
			const d = i - mid;
			c.style.setProperty("--fan-r", `${(d * step).toFixed(2)}deg`);
			c.style.setProperty("--fan-y", `${(Math.abs(d) ** 1.6 * step * 0.55).toFixed(1)}px`);
			c.classList.toggle("cd-low", !!low?.(c));
		});
	};
	// A press on a fanned card lifts it; its neighbours lean away (pointerup ends it).
	document.addEventListener("pointerdown", (e) => {
		const c = e.target.closest?.(".cd-fanned > *");
		if (!c) return;
		c.classList.add("cd-press");
		let prev = c.previousElementSibling;
		while (prev) (prev.classList.add("cd-before"), (prev = prev.previousElementSibling));
		const off = () => {
			c.classList.remove("cd-press");
			for (const x of c.parentElement?.children ?? []) x.classList.remove("cd-before");
			removeEventListener("pointerup", off);
			removeEventListener("pointercancel", off);
		};
		addEventListener("pointerup", off);
		addEventListener("pointercancel", off);
	});

	/**
	 * A hand in the order this phone keeps it: `order` (ids, as last
	 * arranged) first, in that order, then the cards it did not have, sorted
	 * by `sort`. Cards gone from the hand drop out.
	 */
	window.cardDrag.keepOrder = function keepOrder(order, ids, sort) {
		const have = new Set(ids.map(String));
		const kept = (order ?? []).filter((id) => have.has(String(id)));
		const known = new Set(kept.map(String));
		const fresh = ids.filter((id) => !known.has(String(id))).sort(sort);
		return [...kept, ...fresh];
	};
})();
