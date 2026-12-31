// rummy/rummy-rules.js — Indian Rummy's rules: the deal, the wild joker, the
// draw and discard, melds, the declaration, drops, the count, pool and single
// deal, and the bots.
//
// No document here and no platform: rummy.js (the page, to come) hands
// `game()` to the platform as SDK v2 managed rules (docs/sdk-v2.md in
// lokeshmohanty/games), and test-rummy.mjs loads this file into Node.
//
// ## The game
//
// Indian Rummy, 13 cards, two to six players. Two packs and four printed
// jokers: 108 cards. Thirteen each, dealt from the player after the dealer;
// one card is cut as the wild joker and lies face up under the stock (so it
// is the stock's last card); the next is turned up to start the discard pile.
// Every card of the cut card's rank, in any suit, is wild, as are the printed
// jokers; if the cut card is a printed joker, aces are wild.
//
// A turn: draw one card (the stock, or the top of the pile), then discard one.
// A joker on the pile (printed, or of the wild rank) may not be taken. To go
// out, draw, then declare: discard the fourteenth card and lay the thirteen
// in groups of three or more, sequences (one suit, consecutive: A-2-3 and
// Q-K-A, never K-A-2) and sets (one rank, distinct suits, three or four
// cards), with at least two sequences, one of them pure (no joker standing
// in). A wild card in its own place (the 5♥ in 4♥ 5♥ 6♥ when fives are wild)
// is itself, so the sequence is still pure. A declaration that fails costs
// the declarer 80 and their hand is dead; the others play on (the common
// convention: one wrong show does not end the deal for everyone).
//
// A drop, on your turn before you draw: 20 before your first draw of the
// deal, 40 after it; your hand is dead. One player left in the deal wins it.
//
// The count, when someone declares: the winner 0; each other player still in
// the deal counts their cards outside melds (A K Q J 10, the rest their face
// value, jokers 0), arranged for them as well as their cards allow:
//   - no pure sequence: every card counts;
//   - a pure sequence but no second sequence: only pure sequences are left
//     out of the count;
//   - a pure sequence and a second: every valid meld is left out.
// At most 80.
//
// The match (the host picks, before the first game only): **Pool 101** (the
// default): the counts add up, a player at 101 or more is out, the last one
// left wins (or **Pool 201**, at 201); or **one deal**: the lowest count wins. The rules are asked only
// the first time (Lokesh, 2026-11-23, as Ludo): PLAY AGAIN deals straight
// away with the same rules, or the ones picked at the end ("Next game: … ·
// CHANGE": `nextGame()` / `setNext()`); one person with bots deals straight
// away with the rules last played on the host's phone (`last()`), or the
// defaults. The deal moves on one seat (still in) every deal; `first` plays
// first in a game's first deal (docs/sdk-v2.md "Who starts"), so the dealer
// sits just before them.
//
// Bot levels, `game({ level })` or the platform's `init({ opts: { botLevel } })`
// (easy | medium | hard, medium unless told; kept in the state for an heir).
// Easy takes the pile's top card only for a big gain and not always, throws
// a poor card now and then, and is slow to declare. Medium is the bot
// described in the bot section. Hard counts what is still to be had (two of
// each face, less those it holds or saw thrown) when it keeps a card, keeps
// clear of what the next player is collecting (and sees what they threw), takes
// a useful pile card sooner, throws its dear cards as the deal goes on, and
// drops a hand that cannot make its pure sequence cheaply. bench-rummy.mjs
// plays one level against another.
//
// ## Cards
//
// A card is a number 0–107, the same in every view, so a page can drag it:
// 0–103 are the two packs (id % 52: suit × 13 + rank, A first), 104–107 the
// printed jokers. Each player's hand is kept as their own arrangement, groups
// of card ids in order (`arrange`), private to them, so it survives a reload.
//
// ## Moves (what a page sends)
//
//   { draw: "stock" } | { draw: "pile" }   your turn, before you discard
//   { discard: id }                       after drawing
//   { declare: id, groups?: [[id…]…] }    after drawing: id is the finish
//                                         card; groups the other 13 (or your
//                                         arrangement without it)
//   { drop: true }                        your turn, before drawing
//   { arrange: [[id…]…] }                 any time in a deal: your hand, grouped
//   { next: deal }                        after a deal: the next one
//   { house: { mode, limit, jokers }, start: true }   the host, at the setup

(() => {
	const SUITS = ["spades", "hearts", "diamonds", "clubs"];
	const SUIT_NAMES = { spades: "Spades", hearts: "Hearts", diamonds: "Diamonds", clubs: "Clubs" };
	const SUIT_MARKS = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" };
	const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
	const VALUES = [10, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10];
	const PACK = 52;
	const PRINTED = 104; // the first printed joker; 104–107
	const CARDS = 108;
	const HAND = 13;
	const FIRST_DROP = 20;
	const MIDDLE_DROP = 40;
	const FULL_COUNT = 80;
	const POOL = 101;
	const MODES = ["pool", "points"];
	const MODE_NAMES = { pool: "Pool 101", points: "One deal" };
	// The host's options (Lokesh, 2026-12-10): the pool's limit, 101 (the
	// default) or 201, drops and the wrong show's 80 the same either way; and
	// the jokers, "both" (the printed jokers and the cut card's rank wild, the
	// default) or "cut" (only the cut card's rank wild: the printed jokers are
	// left out of the deck, 104 cards, so the cut is never a printed joker).
	const LIMITS = [101, 201];
	const JOKERS = ["both", "cut"];
	const MIN_SEATS = 2;
	const MAX_SEATS = 6;
	const LOG = 16;
	const LEVELS = ["easy", "medium", "hard"];

	const isPrinted = (id) => id >= PRINTED;
	const suitOf = (id) => (isPrinted(id) ? null : SUITS[((id % PACK) / 13) | 0]);
	const rankOf = (id) => (isPrinted(id) ? "joker" : RANKS[id % 13]);
	/** Whether `id` is a joker this deal: printed, or of the wild rank. */
	const isJoker = (id, wild) => isPrinted(id) || rankOf(id) === wild;
	/** What `id` counts when it is left over: A K Q J 10, the rest their face, jokers 0. */
	const valueOf = (id, wild) => (isJoker(id, wild) ? 0 : VALUES[id % 13]);
	/** A card by suit and rank (`pack` 0 or 1); a printed joker is `cardOf(null, "joker", 0–3)`. */
	const cardOf = (suit, rank, pack = 0) => (rank === "joker" ? PRINTED + pack : pack * PACK + SUITS.indexOf(suit) * 13 + RANKS.indexOf(rank));
	const nameOf = (id) => (isPrinted(id) ? "Joker" : `${rankOf(id)}${SUIT_MARKS[suitOf(id)]}`);
	/** The same card in either pack (a printed joker is a printed joker). */
	const faceOf = (id) => (isPrinted(id) ? PRINTED : id % PACK);
	/** The wild rank for a cut card: its rank, or aces for a printed joker. */
	const wildFor = (cut) => (isPrinted(cut) ? "A" : rankOf(cut));

	function rng(state) {
		let a = state >>> 0;
		const next = () => {
			a = (a + 0x6d2b79f5) >>> 0;
			let t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
		return { next, int: (n) => Math.floor(next() * n), state: () => a };
	}
	function shuffle(list, r) {
		for (let i = list.length - 1; i > 0; i--) {
			const j = r.int(i + 1);
			[list[i], list[j]] = [list[j], list[i]];
		}
		return list;
	}

	// ---------------------------------------------------------------- melds

	/** Whether `nat` (natural cards) and `jokers` more make a sequence: one suit, consecutive, A low or high, 3 to 13 long. */
	function fitsRun(nat, jokers) {
		const n = nat.length + jokers;
		if (n < 3 || n > 13 || !nat.length) return false;
		const suit = suitOf(nat[0]);
		if (nat.some((c) => suitOf(c) !== suit)) return false;
		for (const high of [false, true]) {
			const pos = nat.map((c) => (c % 13 === 0 && high ? 14 : (c % 13) + 1));
			if (new Set(pos).size !== pos.length) continue;
			// A window of n places within A(1)…A(14) holds them all when they span n or fewer.
			if (Math.max(...pos) - Math.min(...pos) + 1 <= n) return true;
		}
		return false;
	}
	/** Whether `nat` and `jokers` more make a set: one rank, distinct suits, 3 or 4 cards. */
	function fitsSet(nat, jokers) {
		const n = nat.length + jokers;
		if (n < 3 || n > 4 || !nat.length) return false;
		return nat.every((c) => c % 13 === nat[0] % 13) && new Set(nat.map(suitOf)).size === nat.length;
	}

	/**
	 * What a group of cards is, with `wild` the wild rank: "pure" (a sequence
	 * with no joker standing in), "impure" (a sequence with one), "set", or
	 * null when it is no meld. A wild card may be itself or a joker; a group
	 * needs at least one card being itself.
	 */
	function classify(ids, wild) {
		if (!Array.isArray(ids) || ids.length < 3 || new Set(ids).size !== ids.length) return null;
		const printed = ids.filter(isPrinted).length;
		const wilds = ids.filter((c) => !isPrinted(c) && rankOf(c) === wild);
		const nat = ids.filter((c) => !isJoker(c, wild));
		if (!printed && fitsRun([...nat, ...wilds], 0)) return "pure";
		let best = null;
		for (let m = 0; m < 1 << wilds.length; m++) {
			const as = [...nat, ...wilds.filter((_, j) => !(m >> j & 1))];
			const j = printed + wilds.filter((_, k) => m >> k & 1).length;
			if (fitsRun(as, j)) return "impure";
			if (!best && fitsSet(as, j)) best = "set";
		}
		return best;
	}

	/**
	 * A meld in the order it reads: a sequence low to high with each joker in
	 * the place it stands for (spare ones at the end, or the start past an
	 * ace), a set its cards then its jokers. Anything else as it was.
	 */
	function orderGroup(ids, wild) {
		const kind = classify(ids, wild);
		const pos = (c, high) => (c % 13 === 0 && high ? 14 : (c % 13) + 1);
		if (kind === "set") return [...ids.filter((c) => !isJoker(c, wild)), ...ids.filter((c) => isJoker(c, wild))];
		if (kind !== "pure" && kind !== "impure") return [...ids];
		// Which cards stand as themselves: all for a pure one, else the first way classify finds.
		const printed = ids.filter(isPrinted);
		const wilds = ids.filter((c) => !isPrinted(c) && rankOf(c) === wild);
		const nat = ids.filter((c) => !isJoker(c, wild));
		let selves = [...nat, ...wilds];
		if (kind === "impure") {
			for (let m = 0; m < 1 << wilds.length; m++) {
				const as = [...nat, ...wilds.filter((_, j) => !((m >> j) & 1))];
				if (fitsRun(as, ids.length - as.length)) {
					selves = as;
					break;
				}
			}
		}
		const jokers = [...printed, ...wilds.filter((c) => !selves.includes(c))];
		// The ace high only where low does not fit (fitsRun's test, A as 1 first).
		const fits = (h) => {
			const p = selves.map((c) => pos(c, h));
			return new Set(p).size === p.length && Math.max(...p) - Math.min(...p) + 1 <= ids.length;
		};
		const high = !fits(false);
		const byPos = new Map(selves.map((c) => [pos(c, high), c]));
		const lo = Math.min(...byPos.keys());
		const hi = Math.max(...byPos.keys());
		const out = [];
		for (let p = lo; p <= hi; p++) out.push(byPos.has(p) ? byPos.get(p) : jokers.shift());
		while (jokers.length) {
			if (lo + out.length - 1 < 14) out.push(jokers.shift());
			else out.unshift(jokers.shift());
		}
		return out;
	}

	/**
	 * Whether `groups` is a declaration of `hand` (the thirteen cards): every
	 * card in one group, every group a meld, two sequences or more, one pure.
	 * { ok, kinds, reason }.
	 */
	function declaration(groups, hand, wild) {
		const kinds = [];
		if (!Array.isArray(groups) || !groups.every(Array.isArray)) return { ok: false, kinds, reason: "lay your cards in groups" };
		const flat = groups.flat();
		if (flat.length !== hand.length || new Set(flat).size !== flat.length || !flat.every((c) => hand.includes(c))) return { ok: false, kinds, reason: "the groups must hold your thirteen cards, each once" };
		for (const g of groups) kinds.push(classify(g, wild));
		if (kinds.some((k) => k === null)) return { ok: false, kinds, reason: "a group is not a sequence or a set" };
		const pure = kinds.filter((k) => k === "pure").length;
		const seqs = pure + kinds.filter((k) => k === "impure").length;
		if (!pure) return { ok: false, kinds, reason: "no pure sequence" };
		if (seqs < 2) return { ok: false, kinds, reason: "it needs a second sequence" };
		return { ok: true, kinds, reason: null };
	}

	/**
	 * The best arrangements of `hand` under wild rank `wild`, found exactly: a
	 * search over which cards are left (a bitmask), the jokers in hand, and
	 * what is still needed (a pure sequence, sequences). `dead`: cards may be
	 * left over (counting their value); `pureOnly`: only pure sequences are
	 * melds. A sequence longer than five can always be split into shorter ones
	 * (no worse for any need), so sequences here are 3 to 5 long, and jokers
	 * left at the end join a sequence that can take them (`arrangement`).
	 */
	function solver(hand, wild, { dead = true, pureOnly = false } = {}) {
		const jokers = hand.filter(isPrinted);
		const wilds = hand.filter((c) => !isPrinted(c) && rankOf(c) === wild);
		const L = [...wilds, ...hand.filter((c) => !isJoker(c, wild))]; // wild cards first: each is settled (a joker, or itself) before any other
		const W = wilds.length;
		const n = L.length;
		const suit = L.map((c) => ((c % PACK) / 13) | 0);
		const rk = L.map((c) => c % 13);
		const val = L.map((c, i) => (i < W ? 0 : VALUES[rk[i]]));
		const FULL = n ? 2 ** n - 1 : 0;
		const melds = new Map();
		const memo = new Map();
		const how = new Map();
		const keyOf = (mask, k, np, ns) => ((mask * 16 + k) * 2 + np) * 3 + ns;

		/** Every meld holding the lowest card left: [{ m: cards (mask), t: jokers, kind: 3 pure, 2 impure, 1 set }]. */
		function meldsOf(mask, k) {
			const ck = mask * 16 + k;
			const had = melds.get(ck);
			if (had) return had;
			const p = 31 - Math.clz32(mask & -mask);
			const found = new Map();
			const add = (m, t, kind) => {
				const key = m * 16 + t;
				if ((found.get(key)?.kind ?? 0) < kind) found.set(key, { m, t, kind });
			};
			if (!pureOnly) {
				const bySuit = [-1, -1, -1, -1];
				for (let i = 0; i < n; i++) if (i !== p && (mask >> i) & 1 && rk[i] === rk[p] && suit[i] !== suit[p] && bySuit[suit[i]] < 0) bySuit[suit[i]] = i;
				const others = bySuit.filter((i) => i >= 0);
				for (let sub = 0; sub < 1 << others.length; sub++) {
					let m = 1 << p;
					let c = 1;
					others.forEach((i, j) => {
						if ((sub >> j) & 1) {
							m |= 1 << i;
							c++;
						}
					});
					for (let t = Math.max(0, 3 - c); t <= Math.min(k, 4 - c); t++) add(m, t, 1);
				}
			}
			// One copy of each place in p's suit (the other pack's copy is the same card).
			const at = new Array(15).fill(-1);
			for (let i = 0; i < n; i++) {
				if (i === p || !((mask >> i) & 1) || suit[i] !== suit[p] || rk[i] === rk[p]) continue;
				if (at[rk[i] + 1] < 0) at[rk[i] + 1] = i;
				if (rk[i] === 0 && at[14] < 0) at[14] = i;
			}
			for (const pp of rk[p] === 0 ? [1, 14] : [rk[p] + 1]) {
				for (let a = Math.max(1, pp - 4); a <= pp; a++) {
					for (let b = Math.max(a + 2, pp); b <= Math.min(14, a + 4); b++) {
						const have = [];
						let miss = 0;
						for (let q = a; q <= b; q++) if (q !== pp) at[q] >= 0 ? have.push(at[q]) : miss++;
						if (miss > k || (pureOnly && miss)) continue;
						const len = b - a + 1;
						// Each card there is used, or left for elsewhere with a joker in its place.
						const walk = (j, m, used) => {
							if (j === have.length) {
								const t = len - 1 - used;
								if (t <= k && (!pureOnly || !t)) add(m, t, t ? 2 : 3);
								return;
							}
							walk(j + 1, m | (1 << have[j]), used + 1);
							// Leaving this one out still needs no more jokers than there are.
							if (!pureOnly && len - used - have.length + j <= k) walk(j + 1, m, used);
						};
						walk(0, 1 << p, 0);
					}
				}
			}
			const list = [...found.values()];
			melds.set(ck, list);
			return list;
		}

		/** The least left-over count from here (Infinity when the needs cannot be met). */
		function dp(mask, k, np, ns) {
			if (!mask) return np || ns ? Infinity : 0;
			const key = keyOf(mask, k, np, ns);
			const had = memo.get(key);
			if (had !== undefined) return had;
			const p = 31 - Math.clz32(mask & -mask);
			const bit = 1 << p;
			let best = Infinity;
			let pick = null;
			if (p < W) {
				// A wild card as a joker (left over, it counts 0 either way).
				const c = dp(mask ^ bit, k + 1, np, ns);
				if (c < best) [best, pick] = [c, { conv: true }];
			} else if (dead) {
				const c = val[p] + dp(mask ^ bit, k, np, ns);
				if (c < best) [best, pick] = [c, { dead: true }];
			}
			for (const md of meldsOf(mask, k)) {
				if (best === 0) break;
				const c = dp(mask & ~md.m, k - md.t, md.kind === 3 ? 0 : np, md.kind >= 2 ? Math.max(0, ns - 1) : ns);
				if (c < best) [best, pick] = [c, md];
			}
			memo.set(key, best);
			how.set(key, pick);
			return best;
		}

		/** The cards in mask `m`. */
		const cardsIn = (m) => L.filter((_, i) => (m >> i) & 1);

		return {
			/** The least left-over count needing `np` pure sequences (0 or 1) and `ns` sequences (0 to 2). */
			cost: (np = 0, ns = 0) => dp(FULL, jokers.length, np, ns),
			/** That arrangement: { cost, groups: [[id…]…] (melds), kinds, dead: [id…] }, or null. */
			arrangement(np = 0, ns = 0) {
				const cost = dp(FULL, jokers.length, np, ns);
				if (cost === Infinity) return null;
				const pool = [...jokers];
				const groups = [];
				const kinds = [];
				const left = [];
				let [mask, k] = [FULL, jokers.length];
				while (mask) {
					const pick = how.get(keyOf(mask, k, np, ns));
					const p = 31 - Math.clz32(mask & -mask);
					if (pick.conv) {
						pool.push(L[p]);
						mask ^= 1 << p;
						k++;
					} else if (pick.dead) {
						left.push(L[p]);
						mask ^= 1 << p;
					} else {
						groups.push([...cardsIn(pick.m), ...pool.splice(0, pick.t)]);
						kinds.push(pick.kind === 3 ? "pure" : pick.kind === 2 ? "impure" : "set");
						if (pick.kind === 3) np = 0;
						if (pick.kind >= 2) ns = Math.max(0, ns - 1);
						mask &= ~pick.m;
						k -= pick.t;
					}
				}
				// Jokers over: into an impure sequence, a pure one beyond the first, or a set of three; else left over (0).
				// (Not when only pure sequences count: there a joker would make one impure.)
				for (const j of pool) {
					if (pureOnly) {
						left.push(j);
						continue;
					}
					const pures = kinds.map((x, i) => (x === "pure" ? i : -1)).filter((i) => i >= 0);
					let g = kinds.findIndex((x, i) => x === "impure" && groups[i].length < 13);
					if (g < 0 && pures.length > 1) g = pures[1];
					if (g < 0) g = kinds.findIndex((x, i) => x === "set" && groups[i].length < 4);
					if (g < 0) {
						left.push(j);
						continue;
					}
					groups[g].push(j);
					kinds[g] = classify(groups[g], wild);
				}
				return { cost, groups: groups.map((g) => orderGroup(g, wild)), kinds, dead: left };
			},
		};
	}

	/**
	 * What a hand counts for a player who lost the deal, arranged as well as
	 * it can be: every card without a pure sequence; only pure sequences left
	 * out with no second sequence; every meld left out with both. At most 80.
	 * { points, groups, kinds, dead, raw }.
	 */
	function count(hand, wild) {
		const raw = hand.reduce((a, c) => a + valueOf(c, wild), 0);
		const options = [solver(hand, wild).arrangement(1, 2), solver(hand, wild, { pureOnly: true }).arrangement(1, 0), { cost: raw, groups: [], kinds: [], dead: [...hand] }].filter(Boolean);
		const best = options.reduce((a, b) => (b.cost < a.cost ? b : a)); // the melds shown on a tie
		return { points: Math.min(FULL_COUNT, best.cost), groups: best.groups, kinds: best.kinds, dead: best.dead, raw };
	}

	/** A declaration of `hand` (13 cards) if there is one: { groups, kinds }, else null. */
	function findDeclaration(hand, wild) {
		const a = solver(hand, wild, { dead: false }).arrangement(1, 2);
		if (!a || a.dead.length) return null;
		return declaration(a.groups, hand, wild).ok ? a : null;
	}

	const DEFAULT_HOUSE = { mode: "pool", limit: POOL, jokers: "both" };
	/** The rules from anything (kept on a phone, carried over): each one offered, else its default. */
	function cleanHouse(h) {
		const ok = h && typeof h === "object" && !Array.isArray(h);
		const pick = (k, list) => (ok && list.includes(h[k]) ? h[k] : DEFAULT_HOUSE[k]);
		return { mode: pick("mode", MODES), limit: pick("limit", LIMITS), jokers: pick("jokers", JOKERS) };
	}
	const OFFERED = { mode: MODES, limit: LIMITS, jokers: JOKERS };
	/** Why `patch` is not a change of the rules; null when it is. */
	function houseProblem(patch) {
		if (!patch || typeof patch !== "object" || Array.isArray(patch)) return "no such rule";
		for (const [k, v] of Object.entries(patch)) if (!OFFERED[k]?.includes(v)) return "no such rule";
		return null;
	}
	/** The match's name: "Pool 101", "Pool 201" or "One deal". */
	const matchName = (h) => (h.mode === "pool" ? `Pool ${h.limit ?? POOL}` : MODE_NAMES[h.mode]);

	/**
	 * The managed rules (docs/sdk-v2.md, Layer 2). `isHost(id)`: whether that
	 * player may set the rules and deal. `last()`: the rules last played on
	 * the host's phone, or null (the page keeps them in the game's storage).
	 */
	function game({ isHost = () => true, last = () => null, level = "medium" } = {}) {
		let s = null;

		/** The bots' level: in the state (an heir plays as the host did), one for all or one per seat; medium when unset. */
		const levelOf = (i) => {
			const lv = s?.level ?? "medium";
			const l = Array.isArray(lv) ? lv[i] : lv;
			return LEVELS.includes(l) ? l : "medium";
		};

		const seatOf = (id) => s.seats.indexOf(id);
		const N = () => s.seats.length;
		/** In this deal (not dropped, not shown wrong, not out of the pool). */
		const inDeal = (i) => s.status[i] === "in";
		const stillIn = (i) => !s.out[i];
		/** The pool's limit: 101, or 201 when the host picked it. */
		const limit = () => s.house.limit ?? POOL;
		function nextWhere(i, ok) {
			for (let k = 1; k <= N(); k++) {
				const j = (i + k) % N();
				if (ok(j)) return j;
			}
			return -1;
		}
		const top = () => (s.pile.length ? s.pile[s.pile.length - 1] : null);
		const canTake = () => top() !== null && !isJoker(top(), s.wild);

		function event(e) {
			s.n++;
			s.last = { n: s.n, ...e };
			s.log.push(s.last);
			if (s.log.length > LOG) s.log.splice(0, s.log.length - LOG);
		}

		/** A hand grouped by suit, A to K, the jokers last: the arrangement a deal starts with. */
		function bySuit(hand) {
			const groups = SUITS.map((x) => hand.filter((c) => suitOf(c) === x).sort((a, b) => (a % 13) - (b % 13) || a - b));
			groups.push(hand.filter(isPrinted).sort((a, b) => a - b));
			return groups.filter((g) => g.length);
		}
		/** Keep seat i's arrangement its hand: cards gone are taken out, cards new go in a group of their own at the end. */
		function fixGroups(i) {
			const hand = s.hands[i];
			const seen = new Set();
			const groups = (s.groups[i] ?? []).map((g) => g.filter((c) => hand.includes(c) && !seen.has(c) && seen.add(c))).filter((g) => g.length);
			const fresh = hand.filter((c) => !seen.has(c));
			if (fresh.length) groups.push(fresh);
			s.groups[i] = groups;
		}

		/** A new deal: shuffle 108 (104 with only the cut joker wild), thirteen each from the player after the dealer, the cut, the first card up. */
		function newDeal() {
			const r = rng(s.rng);
			// Only the cut joker wild: the two packs without their printed jokers.
			const deck = shuffle(Array.from({ length: s.house.jokers === "cut" ? PRINTED : CARDS }, (_, i) => i), r);
			s.deal++;
			s.hands = s.seats.map(() => []);
			s.status = s.seats.map((_, i) => (stillIn(i) ? "in" : "out"));
			for (let k = 0; k < HAND; k++) for (let i = s.dealer, j = 0; j < N(); j++) {
				i = (i + 1) % N();
				if (s.status[i] === "in") s.hands[i].push(deck.pop());
			}
			s.cut = deck.pop();
			s.wild = wildFor(s.cut);
			s.pile = [deck.pop()];
			s.stock = [s.cut, ...deck]; // the cut card lies face up under the stock: drawn last
			s.cutInStock = true;
			s.dead = [];
			s.groups = s.hands.map((h) => bySuit(h));
			s.rng = r.state();
			s.phase = "play";
			s.turn = nextWhere(s.dealer, inDeal);
			s.drawn = false;
			s.took = null;
			s.hasDrawn = s.seats.map(() => false);
			s.taken = s.seats.map(() => []);
			s.discards = s.seats.map(() => []); // what each seat has thrown this deal (public), for the bots
			s.penalty = s.seats.map(() => 0);
			s.wrong = [];
			s.winner = -1;
			s.declared = null;
			s.outcome = null;
			s.turns = 0;
			s.reshuffles = 0;
			event({ kind: "deal", seat: s.dealer, deal: s.deal, cut: s.cut, wild: s.wild });
		}

		/** The stock is empty: the pile but its top card, shuffled, is the new stock. */
		function reshuffle() {
			const r = rng(s.rng);
			const keep = s.pile.pop();
			let cards = s.pile;
			// Never reached with two packs (at least 27 cards are in the pile then); kept so a stock always exists.
			if (!cards.length) [cards, s.dead] = [s.dead, []];
			s.stock = shuffle(cards, r);
			s.pile = keep === undefined ? [] : [keep];
			s.rng = r.state();
			s.cutInStock = false;
			s.reshuffles++;
			event({ kind: "reshuffle", count: s.stock.length });
		}

		/** Seat i's hand is dead (a drop, a wrong show): out of play for this deal. */
		function bury(i) {
			s.dead.push(...s.hands[i]);
			s.hands[i] = [];
			s.groups[i] = [];
		}

		/** The turn moves on, or the deal ends when only one player is left in it. */
		function passTurn(from) {
			s.drawn = false;
			s.took = null;
			s.turns++;
			const left = s.seats.map((_, i) => i).filter(inDeal);
			if (left.length <= 1) {
				endDeal(left.length ? left[0] : -1);
				return;
			}
			s.turn = nextWhere(from, inDeal);
		}

		/** The deal is over, won by seat w (-1: nobody, never reached): the count, the totals, who is out. */
		function endDeal(w) {
			s.winner = w;
			const points = s.seats.map(() => 0);
			const reveal = s.seats.map(() => null);
			s.seats.forEach((_, i) => {
				if (s.status[i] === "out") return;
				if (i === w) {
					reveal[i] = s.declared ? { groups: s.declared.groups.map((g) => [...g]), kinds: [...s.declared.kinds], dead: [], points: 0 } : { groups: [], kinds: [], dead: [], points: 0 };
					s.status[i] = "won";
				} else if (s.status[i] === "in") {
					const c = count(s.hands[i], s.wild);
					points[i] = c.points;
					reveal[i] = { groups: c.groups, kinds: c.kinds, dead: c.dead, points: c.points };
					s.status[i] = "lost";
				} else points[i] = s.penalty[i];
			});
			for (const x of s.wrong) reveal[x.seat] = { groups: x.groups.map((g) => [...g]), kinds: [...x.kinds], dead: [], points: FULL_COUNT, wrong: x.reason };
			const pool = s.house.mode === "pool";
			const outNow = [];
			s.seats.forEach((_, i) => {
				if (s.out[i]) return;
				s.totals[i] += points[i];
				if (pool && s.totals[i] >= limit()) {
					s.out[i] = true;
					s.outAt[i] = s.deal;
					outNow.push(i);
				}
			});
			s.outcome = { deal: s.deal, winner: w, points, wild: s.wild, cut: s.cut, reveal, out: outNow, status: [...s.status] };
			s.history.push({ deal: s.deal, winner: w, points: [...points] });
			event({ kind: "deal-end", seat: w, deal: s.deal, out: outNow });
			const left = s.seats.map((_, i) => i).filter(stillIn);
			s.phase = !pool || left.length <= 1 ? "over" : "deal-over";
			s.turn = -1;
			s.drawn = false;
		}

		/** One move by seat `me`: nothing when allowed, else the reason. */
		function move(a, me) {
			if (a.arrange !== undefined) {
				if (!inDeal(me)) return "you are not in this deal";
				const g = a.arrange;
				if (!Array.isArray(g) || !g.every((x) => Array.isArray(x) && x.every(Number.isInteger)) || g.length > CARDS) return "arrange your cards in groups";
				const flat = g.flat();
				const hand = s.hands[me];
				if (flat.length !== hand.length || new Set(flat).size !== flat.length || !flat.every((c) => hand.includes(c))) return "the groups must hold your cards, each once";
				s.groups[me] = g.filter((x) => x.length).map((x) => [...x]);
				return;
			}
			if (!inDeal(me)) return s.status[me] === "out" ? "you are out of the game" : "you are out of this deal";
			if (me !== s.turn) return "not your turn";
			if (a.drop === true) {
				if (s.drawn) return "drop before you draw";
				const cost = s.hasDrawn[me] ? MIDDLE_DROP : FIRST_DROP;
				s.status[me] = "dropped";
				s.penalty[me] = cost;
				bury(me);
				event({ kind: "drop", seat: me, points: cost });
				passTurn(me);
				return;
			}
			if (a.draw !== undefined) {
				if (s.drawn) return "you have drawn: discard a card";
				if (a.draw === "stock") {
					if (!s.stock.length) return "the stock is empty";
					s.hands[me].push(s.stock.pop());
					event({ kind: "draw", seat: me, from: "stock" });
					if (!s.stock.length) reshuffle();
				} else if (a.draw === "pile") {
					if (top() === null) return "the pile is empty";
					if (!canTake()) return "a joker on the pile can't be taken";
					const c = s.pile.pop();
					s.hands[me].push(c);
					s.took = c;
					s.taken[me].push(c);
					event({ kind: "draw", seat: me, from: "pile", card: c });
				} else return "draw from the stock or the pile";
				s.drawn = true;
				s.hasDrawn[me] = true;
				fixGroups(me);
				return;
			}
			if (a.discard !== undefined) {
				if (!s.drawn) return "draw a card first";
				const id = a.discard;
				if (!Number.isInteger(id) || !s.hands[me].includes(id)) return "that card is not in your hand";
				s.hands[me].splice(s.hands[me].indexOf(id), 1);
				s.pile.push(id);
				(s.discards ??= s.seats.map(() => []))[me].push(id);
				fixGroups(me);
				event({ kind: "discard", seat: me, card: id });
				passTurn(me);
				return;
			}
			if (a.declare !== undefined) {
				if (!s.drawn) return "draw a card first";
				const id = a.declare;
				if (!Number.isInteger(id) || !s.hands[me].includes(id)) return "that card is not in your hand";
				const rest = s.hands[me].filter((c) => c !== id);
				let groups = a.groups;
				if (groups === undefined) groups = s.groups[me].map((g) => g.filter((c) => c !== id)).filter((g) => g.length);
				if (!Array.isArray(groups) || !groups.every((g) => Array.isArray(g) && g.every(Number.isInteger))) return "lay your cards in groups";
				const flat = groups.flat();
				if (flat.length !== rest.length || new Set(flat).size !== flat.length || !flat.every((c) => rest.includes(c))) return "the groups must hold your other thirteen cards, each once";
				const d = declaration(groups, rest, s.wild);
				s.hands[me] = rest;
				s.groups[me] = groups.map((g) => [...g]);
				s.pile.push(id);
				if (d.ok) {
					s.declared = { seat: me, card: id, groups: s.groups[me].map((g) => [...g]), kinds: d.kinds };
					event({ kind: "declare", seat: me, card: id, ok: true });
					endDeal(me);
					return;
				}
				// A wrong show: 80, the hand dead, the others play on.
				s.status[me] = "wrong";
				s.penalty[me] = FULL_COUNT;
				s.wrong.push({ seat: me, groups: s.groups[me].map((g) => [...g]), kinds: d.kinds, reason: d.reason });
				bury(me);
				event({ kind: "declare", seat: me, card: id, ok: false, reason: d.reason });
				passTurn(me);
				return;
			}
			return "draw, discard, declare or drop";
		}

		// ------------------------------------------------------------ the bot

		/** A bot's number in [0, 1) for this moment: the same each time it is asked, different every turn. */
		function chance(i, salt = 0) {
			let h = (s.rng ^ Math.imul(s.deal + 1, 0x9e3779b1) ^ Math.imul(s.turns + 7, 0x85ebca6b) ^ Math.imul(i + 3, 0xc2b2ae35) ^ (salt ? Math.imul(salt + 1, 0x27d4eb2f) : 0)) >>> 0;
			h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
			h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
			return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
		}
		/** How far a hand is from going out (lower is nearer): what it would count, needing a pure sequence and a second most. */
		function worth(hand) {
			const sv = solver(hand, s.wild);
			return Math.min(sv.cost(1, 2), sv.cost(1, 0) + 6, sv.cost(0, 0) + 15);
		}
		/** Cards in `rest` that might make a meld with `c`: the same rank in another suit, or its suit within two places. */
		function ties(c, rest) {
			if (isJoker(c, s.wild)) return 0;
			let t = 0;
			for (const o of rest) {
				if (isJoker(o, s.wild) || faceOf(o) === faceOf(c)) continue;
				if (o % 13 === c % 13) t++;
				else if (suitOf(o) === suitOf(c)) {
					const d = Math.abs((o % 13) - (c % 13));
					if (d <= 2 || 13 - d <= 1) t++;
				}
			}
			return t;
		}
		/** Whether discarding `c` hands the next player a card near the ones they took from the pile. */
		function feeds(c, i) {
			const nx = nextWhere(i, inDeal);
			if (nx < 0 || isJoker(c, s.wild)) return 0;
			return s.taken[nx].some((o) => !isJoker(o, s.wild) && (o % 13 === c % 13 || (suitOf(o) === suitOf(c) && Math.abs((o % 13) - (c % 13)) <= 2))) ? 1 : 0;
		}
		/** One card of each face in `hand`, jokers last. */
		function faces(hand) {
			const seen = new Set();
			return hand.filter((c) => !seen.has(faceOf(c)) && seen.add(faceOf(c)));
		}
		/** A declaration from a fourteen-card hand: { declare, groups }, or null. */
		function botDeclare(hand) {
			const cands = faces(hand).sort((a, b) => valueOf(b, s.wild) - valueOf(a, s.wild));
			for (const c of cands) {
				const rest = [...hand];
				rest.splice(rest.indexOf(c), 1);
				const d = findDeclaration(rest, s.wild);
				if (d) return { declare: c, groups: d.groups };
			}
			return null;
		}
		/** How many of `c`'s face are in sight of seat `i`'s eyes: its hand and the pile (a card on the pile is out of the game for melds unless taken). */
		const sightOf = (hand, face) => hand.filter((o) => faceOf(o) === face).length + s.pile.filter((o) => faceOf(o) === face).length;
		/**
		 * The hard bot's `ties`: each card that might make a meld with `c` counts
		 * by how many of the cards that would complete it are still to be had
		 * (two of each face in the game, less those it holds or has seen thrown).
		 */
		function tiesLive(c, rest) {
			if (isJoker(c, s.wild)) return 0;
			const face = (suit, r) => SUITS.indexOf(suit) * 13 + ((r + 13) % 13); // the first pack's card of that suit and rank
			const left = (suit, r) => Math.max(0, 2 - sightOf(rest, face(suit, r)));
			let t = 0;
			for (const o of rest) {
				if (isJoker(o, s.wild) || faceOf(o) === faceOf(c)) continue;
				let avail = 0;
				if (o % 13 === c % 13) {
					for (const x of SUITS) if (x !== suitOf(c) && x !== suitOf(o)) avail += left(x, c % 13);
				} else if (suitOf(o) === suitOf(c)) {
					const lo = Math.min(o % 13, c % 13);
					const hi = Math.max(o % 13, c % 13);
					const d = hi - lo;
					if (d === 1) avail = left(suitOf(c), lo - 1) + left(suitOf(c), hi + 1);
					else if (d === 2) avail = left(suitOf(c), lo + 1);
					else if (13 - d === 1) avail = left(suitOf(c), hi + 1) + left(suitOf(c), lo - 1);
					else continue;
				} else continue;
				t += Math.min(1, avail / 2);
			}
			return t;
		}
		/** Whether the next player has thrown a card near `c` (they do not want its neighbours: it is safe to give them). */
		function safeFor(c, i) {
			const nx = nextWhere(i, inDeal);
			if (nx < 0 || isJoker(c, s.wild)) return 0;
			return (s.discards?.[nx] ?? []).some((o) => !isJoker(o, s.wild) && (o % 13 === c % 13 || (suitOf(o) === suitOf(c) && Math.abs((o % 13) - (c % 13)) <= 1))) ? 1 : 0;
		}
		/** The best card to throw from a fourteen-card hand, and how good the thirteen left are. */
		function bestDiscard(i, hand, keep = null) {
			const lv = levelOf(i);
			let pool = faces(hand).filter((c) => c !== keep && !isJoker(c, s.wild));
			if (!pool.length) pool = faces(hand).filter((c) => c !== keep);
			if (!pool.length) pool = [...hand];
			let best = null;
			const scored = [];
			for (const c of pool) {
				const rest = [...hand];
				rest.splice(rest.indexOf(c), 1);
				const w = worth(rest);
				let key;
				if (lv === "hard") key = w + tiesLive(c, rest) * 1.5 + feeds(c, i) * 6 - safeFor(c, i) * 1 - valueOf(c, s.wild) * (0.05 + 0.8 * Math.min(1, s.turns / 30)); // later in the deal the dear cards go first: someone may declare
				else if (lv === "easy") key = w + ties(c, rest) * 0.5 - valueOf(c, s.wild) * 0.05;
				else key = w + ties(c, rest) * 1.5 + feeds(c, i) * 3 - valueOf(c, s.wild) * 0.05;
				scored.push({ card: c, key, worth: w });
				if (!best || key < best.key) best = { card: c, key, worth: w };
			}
			// A careless player now and then throws the second-best, or something dear.
			if (lv === "easy" && scored.length > 1 && chance(i, 3) < 0.25) {
				const rest = scored.filter((x) => x !== best);
				return rest[Math.floor(chance(i, 4) * rest.length)];
			}
			return best;
		}
		function botMove(i) {
			if (s.phase !== "play" || i !== s.turn || !inDeal(i)) return null;
			const lv = levelOf(i);
			const hand = s.hands[i];
			if (!s.drawn) {
				// A drop now and then, before the first draw, with a hand far from anything.
				if (!s.hasDrawn[i] && (s.house.mode !== "pool" || s.totals[i] + FIRST_DROP < limit())) {
					const sv = solver(hand, s.wild);
					const jokers = hand.filter((c) => isJoker(c, s.wild)).length;
					// The hard bot counts the cost: a hand that cannot make its pure sequence cheaply is not worth playing (20 now, against the count it would be left with).
					if (lv === "hard" ? !jokers && sv.cost(1, 0) > 30 && sv.cost(0, 0) >= 30 : !jokers && sv.cost(1, 0) === Infinity && sv.cost(0, 0) >= 50 && chance(i) < 0.5) return { drop: true };
				}
				// The pile's top card: for a worse hand's sake only when it helps enough (a beginner is slow to see it).
				if (canTake() && !(lv === "easy" && chance(i, 1) < 0.35)) {
					const t = top();
					const more = [...hand, t];
					if (botDeclare(more)) return { draw: "pile" };
					const after = bestDiscard(i, more, t);
					const need = lv === "easy" ? 6 : lv === "hard" ? 2 : 3;
					if (after && after.worth <= worth(hand) - need) return { draw: "pile" };
				}
				return { draw: "stock" };
			}
			const d = botDeclare(hand);
			// Slow to declare: now and then a beginner plays one more turn first.
			if (d && !(lv === "easy" && chance(i, 2) < 0.3)) return d;
			return { discard: bestDiscard(i, hand, s.took).card };
		}

		/** Seats that left are played for, and a bot left on turn by its own move moves on (the platform asks once a turn on older shells). */
		function carryOn(mover) {
			for (let k = 0; k < 40 && s.phase === "play"; k++) {
				const t = s.turn;
				if (!(s.gone[t] || (t === mover && s.bots[t]))) break;
				const a = botMove(t);
				if (!a || move(a, t) != null) break;
			}
		}

		/** The ranking at the end: pool, the last left, then the later out first (lower total first); one deal, the lowest count first. Ties share a place. */
		function standings() {
			const idx = s.seats.map((_, i) => i);
			if (s.house.mode === "pool") {
				const rank = (i) => [s.out[i] ? s.outAt[i] : 1e9, -s.totals[i]];
				return group(idx.sort((a, b) => rank(b)[0] - rank(a)[0] || rank(b)[1] - rank(a)[1]), (i) => rank(i).join());
			}
			const pts = s.outcome?.points ?? s.totals;
			return group(idx.sort((a, b) => pts[a] - pts[b] || (b === s.winner) - (a === s.winner)), (i) => (i === s.winner ? "w" : pts[i]));
		}
		function group(order, key) {
			const out = [];
			for (const i of order) {
				const prev = out[out.length - 1];
				if (prev && key(prev[0]) === key(i)) prev.push(i);
				else out.push([i]);
			}
			return out;
		}

		return {
			init({ seats, seed, match, first, opts }) {
				// The bot level: the player's choice for the match (the platform's opts.botLevel), else the
				// level already in the state (an heir restored from a snapshot, then a rematch), else the one the game was made with.
				const okLevel = (v) => (LEVELS.includes(v) || Array.isArray(v) ? v : undefined);
				const lv = (opts && LEVELS.includes(opts.botLevel) ? opts.botLevel : undefined) ?? okLevel(s?.level) ?? okLevel(level) ?? "medium";
				const ids = seats.map((p) => p.id);
				// Who starts (docs/sdk-v2.md): `first` plays first, so the dealer
				// sits before them; from an older shell, the deal moves on one
				// seat from the last match's first dealer.
				let opener = ids.indexOf(first);
				if (opener < 0 && s?.firstDealerId != null) {
					const prev = ids.indexOf(s.firstDealerId);
					opener = ((prev >= 0 ? prev : 0) + 2) % Math.max(1, ids.length);
				}
				const sd = Math.abs(Math.floor(Number(seed) || 0));
				if (opener < 0) opener = sd % Math.max(1, ids.length);
				const dealer = (opener + ids.length - 1) % Math.max(1, ids.length);
				// The rules only the first time (above): PLAY AGAIN deals straight
				// away with the rules picked at the end, else this game's; one
				// person with bots with the rules last played on the host's
				// phone, or the defaults.
				const prev = s;
				const people = seats.filter((p) => !p.bot).length;
				let saved = null;
				try {
					saved = prev ? (prev.next ?? prev.house) : last();
				} catch {}
				const fits = ids.length >= MIN_SEATS && ids.length <= MAX_SEATS;
				const straight = fits && (prev ? (match ?? 0) > 0 : people === 1);
				s = {
					match: (match ?? 0) + 1,
					level: Array.isArray(lv) ? [...lv] : lv,
					phase: "setup",
					house: cleanHouse(saved),
					next: null, // the rules picked at the end for PLAY AGAIN (setNext)
					seats: ids,
					// A PERSON beside the host (`local`, docs/sdk-v2.md "People on the
					// host's phone") is a bot id the platform plays for them: not a bot here,
					// so carryOn never finishes their turn for them (Rummy's discard after a draw).
					bots: seats.map((p) => !!p.bot && !p.local),
					gone: ids.map(() => false),
					out: ids.map(() => false),
					outAt: ids.map(() => 0),
					totals: ids.map(() => 0),
					status: ids.map(() => "in"),
					dealer,
					firstDealerId: ids[dealer] ?? null,
					deal: 0,
					history: [],
					hands: ids.map(() => []),
					groups: ids.map(() => []),
					stock: [],
					pile: [],
					dead: [],
					cut: null,
					wild: null,
					cutInStock: false,
					turn: -1,
					drawn: false,
					took: null,
					hasDrawn: ids.map(() => false),
					taken: ids.map(() => []),
					penalty: ids.map(() => 0),
					wrong: [],
					winner: -1,
					declared: null,
					outcome: null,
					turns: 0,
					reshuffles: 0,
					log: [],
					last: null,
					n: 0,
					rng: (sd ^ 0x13131313) >>> 0,
				};
				if (straight) {
					newDeal();
					carryOn(-1);
				}
			},

			apply({ action, by }) {
				const a = action ?? {};
				const me = seatOf(by);
				if (s.phase === "setup") {
					if (a.house === undefined && !a.start) return "wait for the deal";
					if (!isHost(by)) return "the host sets the rules";
					if (a.house !== undefined) {
						const why = houseProblem(a.house);
						if (why) return why;
						s.house = { ...s.house, ...a.house };
					}
					if (a.start) {
						if (N() < MIN_SEATS || N() > MAX_SEATS) return "Rummy needs two to six players";
						newDeal();
						carryOn(-1);
					}
					return;
				}
				if (s.phase === "deal-over") {
					if (a.arrange !== undefined) return "the deal is over";
					if (a.next === undefined) return "the deal is over";
					if (a.next !== s.deal) return "stale";
					s.dealer = nextWhere(s.dealer, stillIn);
					newDeal();
					carryOn(-1);
					return;
				}
				if (s.phase === "over") return "the game is over";
				if (me < 0) return "you are not playing";
				const why = move(a, me);
				if (why == null) carryOn(me);
				return why;
			},

			view({ seat }) {
				const you = seat == null ? -1 : seatOf(seat);
				const play = s.phase === "play";
				const mine = you >= 0 && play && inDeal(you);
				const onTurn = mine && s.turn === you;
				const groups = you >= 0 ? s.groups[you].map((g) => [...g]) : [];
				const cards = groups.flat();
				// A loose card whose groups without it are a declaration: the card to finish with.
				let ready = null;
				if (onTurn && s.drawn) {
					for (const g of groups) {
						if (g.length !== 1) continue;
						const rest = groups.filter((x) => x !== g);
						if (declaration(rest, cards.filter((c) => c !== g[0]), s.wild).ok) {
							ready = g[0];
							break;
						}
					}
				}
				const open = s.phase === "deal-over" || s.phase === "over";
				return {
					match: s.match,
					phase: s.phase,
					house: { ...s.house },
					seats: [...s.seats],
					bots: [...s.bots],
					gone: [...s.gone],
					you,
					dealer: s.dealer,
					deal: s.deal,
					turn: s.turn,
					drawn: play && s.drawn,
					// Your hand: the cards in your own order, and your groups.
					cards,
					groups,
					groupKinds: groups.map((g) => classify(g, s.wild)),
					counts: s.hands.map((h) => h.length),
					status: [...s.status],
					out: [...s.out],
					totals: [...s.totals],
					penalty: [...s.penalty],
					wild: s.wild,
					cut: s.cut,
					cutInStock: s.cutInStock && s.stock.length > 0,
					stock: s.stock.length,
					pile: s.pile.length,
					top: top(),
					took: play ? s.took : null,
					canTake: onTurn && !s.drawn && canTake(),
					canDraw: onTurn && !s.drawn,
					canDiscard: onTurn && s.drawn,
					canDrop: onTurn && !s.drawn,
					dropCost: you >= 0 && s.hasDrawn[you] ? MIDDLE_DROP : FIRST_DROP,
					ready,
					wrong: s.wrong.map((x) => ({ seat: x.seat, reason: x.reason })),
					outcome: open && s.outcome ? JSON.parse(JSON.stringify(s.outcome)) : null,
					history: s.history.map((h) => ({ ...h, points: [...h.points] })),
					pool: limit(),
					log: s.log.map((e) => ({ ...e })),
				};
			},

			turn: () => (s.phase === "play" && s.turn >= 0 ? [s.seats[s.turn]] : []),

			bot: ({ seat }) => {
				const i = seatOf(seat);
				if (i < 0 || i !== s.turn) return null;
				return botMove(i);
			},

			result() {
				if (s.phase !== "over") return null;
				const ranking = standings();
				const pool = s.house.mode === "pool";
				const pts = pool ? s.totals : s.outcome.points;
				return {
					kind: "ffa",
					ranking: ranking.map((slot) => slot.map((i) => s.seats[i])),
					scores: Object.fromEntries(s.seats.map((id, i) => [id, pts[i]])),
					details: [
						{ label: "Game", value: matchName(s.house) },
						{ label: "Jokers", value: s.house.jokers === "cut" ? "only the cut joker" : "printed and cut" },
						{ label: "Deals played", value: s.history.length },
						{ label: "Wild joker", value: s.wild },
					],
				};
			},

			/** The host chose SKIP TURN for someone away: their turn is played for them, as a bot would. */
			skip() {
				const t = s.turn;
				if (s.phase !== "play" || t < 0) return false;
				for (let k = 0; k < 3 && s.phase === "play" && s.turn === t; k++) {
					const a = botMove(t);
					if (!a || move(a, t) != null) return k > 0;
				}
				carryOn(-1);
				return true;
			},

			/** A player left for good: from now on their seat plays itself, as a bot. */
			leave({ seat }) {
				const i = seatOf(seat);
				if (i < 0 || s.gone[i]) return false;
				s.gone[i] = true;
				carryOn(-1);
				return true;
			},

			/** Not a rule: the next game's rules, for the host's page to offer at the end ("Next game: … · CHANGE"). */
			nextGame: () => ({ house: { ...(s.next ?? s.house) } }),
			/** Not a rule: change the next game's rules once this one is over (the host's page, on its own live rules). Nothing when taken, else the reason. */
			setNext(patch) {
				if (s.phase !== "over") return "only once the game is over";
				const why = houseProblem(patch);
				if (why) return why;
				s.next = { ...(s.next ?? s.house), ...patch };
			},

			snapshot: () => JSON.parse(JSON.stringify({ s })),
			restore({ snapshot }) {
				s = JSON.parse(JSON.stringify(snapshot)).s;
			},
		};
	}

	globalThis.rummyRules = {
		SUITS, SUIT_NAMES, SUIT_MARKS, RANKS, VALUES, PRINTED, CARDS, HAND, FIRST_DROP, MIDDLE_DROP, FULL_COUNT, POOL, MODES, MODE_NAMES, LIMITS, JOKERS, matchName, MIN_SEATS, MAX_SEATS, DEFAULT_HOUSE,
		LEVELS, cleanHouse, isPrinted, suitOf, rankOf, isJoker, valueOf, cardOf, nameOf, faceOf, wildFor, rng, fitsRun, fitsSet, classify, orderGroup, declaration, solver, count, findDeclaration, game,
	};
})();
