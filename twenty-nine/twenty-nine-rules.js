// twenty-nine/twenty-nine-rules.js — 29's rules: the deal, the bidding, the
// hidden trump, the tricks, the pair, the score, and the bots.
//
// No document here and no platform: twenty-nine.js (the page) hands `game()`
// to the platform as SDK v2 managed rules (docs/sdk-v2.md in
// lokeshmohanty/games), and test-twenty-nine.mjs loads this file into Node.
//
// ## The game
//
// The traditional Indian trick-taking game. Four players, two partnerships
// sitting opposite: seats 1 and 3 against seats 2 and 4. 32 cards (7 up to A
// in four suits) rank J 9 A 10 K Q 8 7, high to low, and the J, 9, A and 10
// carry points: 3, 2, 1 and 1 — 28 in the pack.
//
// A hand: four cards each, an auction from the player after the dealer (bids
// 16 to 28; once you pass you are out of it; if the first three pass, the
// fourth must bid 16). The highest bidder picks the trump in secret by laying
// one of their cards aside face down, or chooses the seventh card (below).
// Four more cards each, then eight tricks,
// led first by the player after the dealer. Follow suit if you can. If you
// can't, you may ask for the trump to be shown: the bidder turns the card
// up, it goes back into their hand, and you must play a trump if you hold
// one. Until it is shown nobody's trump counts as a trump. A trick goes to
// the highest trump in it (the trump counts in the trick it is shown in), or
// else the highest card of the suit led.
//
// The bidding side needs at least its bid in card points; making it scores
// that side a game point, failing gives the point to the other side. First
// side to the game's target (the host picks 1, 3 or 6 hands; 3 to begin with)
// wins. The deal moves on one seat every hand, and the first dealer moves on
// every game (docs/sdk-v2.md "Who starts": `first` is the first to bid and
// lead, so the dealer sits just before them).
//
// The rules are asked only the first time (Lokesh, 2026-11-23, as Ludo):
// PLAY AGAIN deals straight away with the same rules, or the ones the host
// picked at the end ("Next game: … · CHANGE": `nextGame()` / `setNext()`); one
// person with three bots deals straight away with the rules last played on
// the host's phone (`last()`), or the defaults.
//
// The seventh card (Lokesh, 2026-12-08; on unless the host turns it off,
// 2026-12-10 — off, SEVENTH CARD is not offered): instead of laying a
// card aside, the bidder may choose SEVENTH CARD. After the second four are
// dealt, the bidder's seventh card (the third of their second four) is laid
// aside face down unseen, by the bidder too: its suit is the trump. From
// there it is the hidden trump as usual, except that the bidder does not know
// it either (`knownTrump`, the view) until it is shown.
//
// The pair (a house rule, on unless the host turns it off): once the trump is
// shown, a player holding its K and Q whose side has won a trick may show the
// pair on their turn. Shown by the bidding side, the bid drops by 4 (not
// under 16); by the other side, it rises by 4 (not over 28). Once a hand.
//
// The bots come in three strengths, `game({ level })` (one for all, or one per
// seat; medium unless told) or, from the platform, `init({ opts: { botLevel } })`
// for the match. Easy is the first bot written, kept as it was. Medium counts
// the cards (each suit's boss, the voids shown, the trump as it knows it),
// checks its rules of thumb on 8 deals of the cards still out (the hand played
// out by the easy bot), and bids by how often its hand makes the bid on deals
// of the rest of the pack. Hard does the same on 24 deals. They read only their
// own hand and what is public (`s.done`, the tricks played, is kept for that),
// and the hidden trump only through `knownTrump`. The level is in the saved state, so an heir plays as the host did. bench-twenty-nine.mjs plays
// one level against another.

(() => {
	const SUITS = ["spades", "hearts", "diamonds", "clubs"];
	const SUIT_NAMES = { spades: "Spades", hearts: "Hearts", diamonds: "Diamonds", clubs: "Clubs" };
	const SUIT_MARKS = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" };
	const RANKS = ["J", "9", "A", "10", "K", "Q", "8", "7"]; // high to low
	const POINTS = { J: 3, 9: 2, A: 1, 10: 1 };
	const MIN_BID = 16;
	const MAX_BID = 28;
	const PAIR = 4;
	const GOALS = [1, 3, 6];
	const LOG = 12;
	const LEVELS = ["easy", "medium", "hard"];
	// What the medium and hard bots try each move on: `n` deals of the cards still
	// out, played out by the easy bot (or, `deep`, by the rules of thumb), and a
	// move other than the rules of thumb's is taken only if it does better by
	// more than `z` standard errors over the deals.
	const MARGIN_W = 0.4; // the weight of the points over or under the bid, against the game point itself
	const BIAS = 3; // how much likelier the bidder holds a given trump out than another hand
	const SEARCH = {
		medium: { n: 8, z: 1, deep: false, bids: 12, bidAt: 0.5 },
		hard: { n: 24, z: 1, deep: false, bids: 40, bidAt: 0.5 },
	};

	const suitOf = (id) => SUITS[id >> 3];
	const rankOf = (id) => RANKS[id & 7];
	/** 0 is the highest (a J). */
	const order = (id) => id & 7;
	const pointsOf = (id) => POINTS[rankOf(id)] ?? 0;
	const cardOf = (suit, rank) => SUITS.indexOf(suit) * 8 + RANKS.indexOf(rank);
	const nameOf = (id) => `${rankOf(id)}${SUIT_MARKS[suitOf(id)]}`;
	const sideOf = (seat) => seat % 2;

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

	/**
	 * Who wins `trick` ([{ seat, card }…], the first led): the highest trump
	 * when `trump` is a suit, else the highest card of the suit led.
	 */
	function trickWinner(trick, trump) {
		// The best so far is always of the suit led, or a trump.
		let best = trick[0];
		for (const p of trick.slice(1)) {
			const a = suitOf(p.card);
			const b = suitOf(best.card);
			if (trump && a === trump && b !== trump) best = p;
			else if (a === b && order(p.card) < order(best.card)) best = p;
		}
		return best.seat;
	}

	const DEFAULT_HOUSE = { pair: true, goal: 3, seventh: true };
	/** The rules from anything (kept on a phone, carried over): the pair and the seventh card on or off, a target offered; the rest the defaults. */
	function cleanHouse(h) {
		const ok = h && typeof h === "object" && !Array.isArray(h);
		const flag = (k) => (ok && typeof h[k] === "boolean" ? h[k] : DEFAULT_HOUSE[k]);
		return { pair: flag("pair"), goal: ok && GOALS.includes(h.goal) ? h.goal : DEFAULT_HOUSE.goal, seventh: flag("seventh") };
	}
	/** Why `patch` is not a change of the rules; null when it is. */
	function houseProblem(patch) {
		if (!patch || typeof patch !== "object" || Array.isArray(patch)) return "no such rule";
		for (const [k, v] of Object.entries(patch)) if (!(((k === "pair" || k === "seventh") && typeof v === "boolean") || (k === "goal" && GOALS.includes(v)))) return "no such rule";
		return null;
	}

	/**
	 * The managed rules (docs/sdk-v2.md, Layer 2). `isHost(id)`: whether that
	 * player may set the house rules and deal. `last()`: the rules last played
	 * on the host's phone, or null (the page keeps them in the game's storage).
	 */
	function game({ isHost = () => true, last = () => null, level = "medium" } = {}) {
		let s = null;

		const seatOf = (id) => s.seats.indexOf(id);
		const next = (i) => (i + 1) % 4;

		function event(e) {
			s.n++;
			s.last = { n: s.n, ...e };
			s.log.push(s.last);
			if (s.log.length > LOG) s.log.splice(0, s.log.length - LOG);
		}

		function deal4(deck) {
			for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) s.hands[(s.dealer + 1 + i) % 4].push(deck.pop());
		}

		/** A new hand: shuffle, four each, the auction from the player after the dealer. */
		function newHand() {
			const r = rng(s.rng);
			const deck = Array.from({ length: 32 }, (_, i) => i);
			for (let i = deck.length - 1; i > 0; i--) {
				const j = r.int(i + 1);
				[deck[i], deck[j]] = [deck[j], deck[i]];
			}
			s.hands = [[], [], [], []];
			deal4(deck);
			s.stock = deck;
			s.rng = r.state();
			s.hand++;
			s.phase = "bid";
			s.turn = next(s.dealer);
			s.high = 0;
			s.highBy = -1;
			s.passed = [false, false, false, false];
			s.bids = [];
			s.bidder = -1;
			s.bid = 0;
			s.trump = null;
			s.aside = null;
			s.seventh = false;
			s.revealed = false;
			s.revealedBy = -1;
			s.mustTrump = -1;
			s.pair = null;
			s.trick = [];
			s.lastTrick = null;
			s.done = []; // the tricks played, for the bots to count the cards
			s.trickNo = 0;
			s.points = [0, 0];
			s.tricks = [0, 0];
			s.outcome = null;
			event({ kind: "deal", seat: s.dealer, hand: s.hand });
		}

		const hasSuit = (i, suit) => s.hands[i].some((c) => suitOf(c) === suit);
		const led = () => (s.trick.length ? suitOf(s.trick[0].card) : null);
		/** The cards seat `i` may play now. */
		function legal(i) {
			if (s.phase !== "play" || i !== s.turn) return [];
			const hand = s.hands[i];
			if (!hand.length) return i === s.bidder && s.aside !== null ? [s.aside] : [];
			if (s.mustTrump === i && s.revealed && hasSuit(i, s.trump)) return hand.filter((c) => suitOf(c) === s.trump);
			const l = led();
			if (l && hasSuit(i, l)) return hand.filter((c) => suitOf(c) === l);
			return [...hand];
		}
		const canReveal = (i) => s.phase === "play" && i === s.turn && !s.revealed && s.trick.length > 0 && !hasSuit(i, led()) && s.hands[i].length > 0;
		const canPair = (i) =>
			s.phase === "play" &&
			s.house.pair &&
			i === s.turn &&
			s.revealed &&
			!s.pair &&
			s.tricks[sideOf(i)] > 0 &&
			s.hands[i].includes(cardOf(s.trump, "K")) &&
			s.hands[i].includes(cardOf(s.trump, "Q"));

		function reveal(i) {
			s.revealed = true;
			s.revealedBy = i;
			if (s.aside !== null) {
				s.hands[s.bidder].push(s.aside);
				s.aside = null;
			}
			s.mustTrump = hasSuit(i, s.trump) ? i : -1;
			event({ kind: "reveal", seat: i, by: s.bidder, suit: s.trump });
		}

		function endTrick() {
			const trump = s.revealed ? s.trump : null;
			const w = trickWinner(s.trick, trump);
			const pts = s.trick.reduce((a, p) => a + pointsOf(p.card), 0);
			s.points[sideOf(w)] += pts;
			s.tricks[sideOf(w)]++;
			s.trickNo++;
			(s.done ??= []).push(s.trick.map((p) => ({ ...p })));
			s.lastTrick = { cards: s.trick.map((p) => ({ ...p })), winner: w, points: pts, n: s.trickNo };
			s.trick = [];
			s.turn = w;
			event({ kind: "trick", seat: w, points: pts, trick: s.trickNo });
			if (s.trickNo === 8) endHand();
		}

		/** Each side's largest deficit this game, for the arcade's Comeback (seatFacts). */
		function noteBehind() {
			const b = s.behind ?? [0, 0];
			s.behind = [Math.max(b[0], s.score[1] - s.score[0]), Math.max(b[1], s.score[0] - s.score[1])];
		}

		function endHand() {
			const side = sideOf(s.bidder);
			const made = s.points[side] >= s.bid;
			const to = made ? side : 1 - side;
			noteBehind();
			s.score[to]++;
			noteBehind();
			s.outcome = { side, bid: s.bid, points: s.points[side], made, to };
			s.history.push({ ...s.outcome, bidder: s.bidder, trump: s.trump });
			event({ kind: "hand", seat: s.bidder, made, points: s.points[side], bid: s.bid });
			s.phase = s.score[to] >= s.house.goal ? "over" : "hand-over";
			s.turn = -1;
		}

		/** One move by seat `me`: nothing when allowed, else the reason. */
		function move(a, me) {
			if (s.phase === "bid") {
				if (me !== s.turn) return "not your turn";
				if (a.pass === true) {
					const others = s.passed.filter(Boolean).length;
					if (others === 3 && s.high === 0) return `everyone else passed: bid at least ${MIN_BID}`;
					s.passed[me] = true;
					s.bids.push({ seat: me, bid: 0 });
					event({ kind: "pass", seat: me });
				} else if (a.bid !== undefined) {
					const n = a.bid;
					if (!Number.isInteger(n) || n < Math.max(MIN_BID, s.high + 1) || n > MAX_BID) return `bid ${Math.max(MIN_BID, s.high + 1)} to ${MAX_BID}`;
					s.high = n;
					s.highBy = me;
					s.bids.push({ seat: me, bid: n });
					event({ kind: "bid", seat: me, bid: n });
				} else return "bid or pass";
				const left = [0, 1, 2, 3].filter((i) => !s.passed[i]);
				if (left.length === 1 && s.high > 0) {
					s.bidder = s.highBy;
					s.bid = s.high;
					s.phase = "trump";
					s.turn = s.bidder;
					event({ kind: "won", seat: s.bidder, bid: s.bid });
					return;
				}
				let t = next(me);
				while (s.passed[t]) t = next(t);
				s.turn = t;
				return;
			}
			if (s.phase === "trump") {
				if (me !== s.bidder) return "the bidder is picking the trump";
				if (a.seventh === true) {
					if (!s.house.seventh) return "the seventh card is off at this table";
					// The seventh card: dealt, then laid aside unseen, the bidder's
					// seventh card (the third of their second four).
					deal4(s.stock);
					s.stock = [];
					s.seventh = true;
					s.aside = s.hands[me].splice(6, 1)[0];
					s.trump = suitOf(s.aside);
					s.phase = "play";
					s.turn = next(s.dealer);
					event({ kind: "trump", seat: me, seventh: true });
					return;
				}
				if (!Number.isInteger(a.trump) || !s.hands[me].includes(a.trump)) return "lay one of your cards aside for the trump";
				s.hands[me].splice(s.hands[me].indexOf(a.trump), 1);
				s.aside = a.trump;
				s.trump = suitOf(a.trump);
				deal4(s.stock);
				s.stock = [];
				s.phase = "play";
				s.turn = next(s.dealer);
				event({ kind: "trump", seat: me });
				return;
			}
			if (s.phase !== "play") return "not now";
			if (me !== s.turn) return "not your turn";
			if (a.reveal === true) {
				if (s.revealed) return "the trump is already shown";
				if (!canReveal(me)) return s.trick.length ? "you can follow suit" : "lead any card: the trump can be asked for only when you can't follow";
				reveal(me);
				return;
			}
			if (a.pair === true) {
				if (!canPair(me)) return "no pair to show now";
				const mine = sideOf(me) === sideOf(s.bidder);
				const was = s.bid;
				s.bid = mine ? Math.max(MIN_BID, s.bid - PAIR) : Math.min(MAX_BID, s.bid + PAIR);
				s.pair = { seat: me, from: was, to: s.bid };
				event({ kind: "pair", seat: me, from: was, to: s.bid });
				return;
			}
			if (a.play === undefined) return "play a card";
			// The seventh card is played unseen: the bidder's view calls it -1.
			const id = a.play === -1 && s.seventh && me === s.bidder && s.aside !== null ? s.aside : a.play;
			const ok = legal(me);
			if (!ok.includes(id)) {
				if (!s.hands[me].includes(id) && id !== s.aside) return "that card is not in your hand";
				if (s.mustTrump === me) return "you asked for the trump: play one";
				return "follow suit";
			}
			if (id === s.aside) {
				// The bidder's last card is the one laid aside (the seventh card too): playing it shows the trump.
				s.aside = null;
				s.revealed = true;
				s.revealedBy = me;
				event({ kind: "reveal", seat: me, by: me, suit: s.trump });
			} else s.hands[me].splice(s.hands[me].indexOf(id), 1);
			s.trick.push({ seat: me, card: id });
			if (s.mustTrump === me) s.mustTrump = -1;
			event({ kind: "play", seat: me, card: id });
			if (s.trick.length === 4) endTrick();
			else s.turn = next(me);
		}


		// Strength levels (a later Easy / Medium / Hard setting can pick them): easy is
		// the first bot written, kept as it was; medium and hard count the cards.
		// `level` is one for every bot, or one for each seat.
		const levelOf = (i) => {
			const lv = s?.level ?? "medium"; // in the state, so an heir plays as the host did; an old snapshot has none
			const l = Array.isArray(lv) ? lv[i] : lv;
			return LEVELS.includes(l) ? l : "medium";
		};
		const clever = (i) => levelOf(i) !== "easy"; // medium and hard bid and choose the trump alike


		/** The easy bot (the first one written, kept as it was): what it would bid on its four cards: its estimate of what its side can make. */
		function easyEstimate(hand) {
			const by = Object.fromEntries(SUITS.map((x) => [x, hand.filter((c) => suitOf(c) === x)]));
			const best = SUITS.reduce((a, b) => (by[b].length > by[a].length || (by[b].length === by[a].length && by[b].reduce((t, c) => t + pointsOf(c), 0) > by[a].reduce((t, c) => t + pointsOf(c), 0)) ? b : a));
			let v = 13;
			for (const c of hand) v += { J: 2.4, 9: 1.4, A: 0.8, 10: 0.6 }[rankOf(c)] ?? 0;
			v += Math.max(0, by[best].length - 1) * 1.3;
			if (by[best].some((c) => rankOf(c) === "J")) v += 1;
			return { bid: Math.min(24, Math.floor(v)), suit: best };
		}
		function easyBid(i) {
			const forced = s.passed.filter(Boolean).length === 3 && s.high === 0;
			const want = Math.max(MIN_BID, s.high + 1);
			let { bid } = easyEstimate(s.hands[i]);
			if (s.highBy >= 0 && sideOf(s.highBy) === sideOf(i)) bid -= 2; // do not outbid a partner lightly
			if (forced) return { bid: MIN_BID };
			return want <= bid ? { bid: want } : { pass: true };
		}
		function easyTrump(i) {
			const { suit } = easyEstimate(s.hands[i]);
			const mine = s.hands[i].filter((c) => suitOf(c) === suit);
			// No clear suit (four suits, or two small cards of one): leave it to the seventh card.
			if (s.house.seventh && (mine.length < 2 || (mine.length === 2 && !mine.some((c) => order(c) <= 1)))) return { seventh: true };
			// Lay aside the weakest card of the suit: it comes back when shown.
			const pool = mine.length ? mine : s.hands[i];
			return { trump: pool.reduce((a, b) => (order(b) > order(a) ? b : a)) };
		}
		/** The trump as this seat knows it: the bidder (unless it is the seventh card), everyone once shown. */
		const knownTrump = (i) => (s.revealed || (i === s.bidder && !s.seventh) ? s.trump : null);
		function easyPlay(i) {
			if (canPair(i)) return { pair: true };
			const ok = legal(i);
			const low = (list) => list.reduce((a, b) => (pointsOf(b) < pointsOf(a) || (pointsOf(b) === pointsOf(a) && order(b) > order(a)) ? b : a));
			const high = (list) => list.reduce((a, b) => (pointsOf(b) > pointsOf(a) || (pointsOf(b) === pointsOf(a) && order(b) < order(a)) ? b : a));
			const trump = knownTrump(i);
			if (!s.trick.length) {
				// Lead a J (it cannot be beaten in its suit); else a low card of a long side suit.
				const js = ok.filter((c) => rankOf(c) === "J" && suitOf(c) !== trump);
				if (js.length) return { play: js[0] };
				const side = ok.filter((c) => suitOf(c) !== trump);
				const pool = side.length ? side : ok;
				const lowNo = pool.filter((c) => !pointsOf(c));
				return { play: low(lowNo.length ? lowNo : pool) };
			}
			const counting = s.revealed ? s.trump : null;
			const now = trickWinner(s.trick, counting);
			const partner = sideOf(now) === sideOf(i);
			const last = s.trick.length === 3;
			const pts = s.trick.reduce((a, p) => a + pointsOf(p.card), 0);
			const beats = (c) => trickWinner([...s.trick, { seat: i, card: c }], counting) === i;
			const following = hasSuit(i, led());
			const partnerSafe = partner && (last || (s.trick.find((p) => p.seat === now) && rankOf(s.trick.find((p) => p.seat === now).card) === "J"));
			if (following) {
				if (partnerSafe) return { play: high(ok) };
				const win = ok.filter(beats);
				if (win.length && (pts > 0 || last || win.some((c) => rankOf(c) === "J"))) return { play: win.reduce((a, b) => (order(b) > order(a) ? b : a)) };
				return { play: low(ok) };
			}
			// Can't follow.
			if (partnerSafe) {
				const side = ok.filter((c) => suitOf(c) !== trump);
				return { play: high(side.length ? side : ok) };
			}
			if (!s.revealed && canReveal(i)) {
				const holds = knownTrump(i) ? true : null; // the bidder knows (not the seventh card); anyone else asks blind
				if ((holds && pts >= 1 && hasSuit(i, s.trump)) || (holds === null && pts >= 2 && !partner)) return { reveal: true };
			}
			if (s.revealed && !partner) {
				const win = ok.filter((c) => suitOf(c) === s.trump && beats(c));
				if (win.length && pts > 0) return { play: win.reduce((a, b) => (order(b) > order(a) ? b : a)) };
			}
			const side = ok.filter((c) => suitOf(c) !== trump);
			return { play: low(side.length ? side : ok) };
		}

		// The hard (and medium) bot: it counts the cards, knows each suit's boss
		// (the highest still out), who has shown a void, and plays for them.

		/** What a suit is worth as trump: its top cards, its length, a K+Q pair. */
		function suitStrength(cards) {
			const has = (r) => cards.some((c) => rankOf(c) === r);
			let v = cards.length * 1.1;
			for (const c of cards) v += { J: 3, 9: 2, A: 1, 10: 1, K: 0.4, Q: 0.3, 8: 0.1 }[rankOf(c)] ?? 0;
			if (has("J")) v += 1;
			if (has("J") && has("9")) v += 1.5;
			if (has("K") && has("Q")) v += 0.6;
			return v;
		}
		const decentTrump = (cards) => cards.length >= 3 || (cards.length === 2 && cards.some((c) => order(c) <= 1));
		/** The best trump suit of `hand` by strength, with that strength. */
		function bestSuit(hand) {
			let best = null;
			for (const x of SUITS) {
				const cards = hand.filter((c) => suitOf(c) === x);
				const v = suitStrength(cards);
				if (!best || v > best.v) best = { suit: x, cards, v };
			}
			return best;
		}
		/** What a bot would bid on its four cards: its estimate of what its side can make. */
		function estimate(hand) {
			const { suit, cards } = bestSuit(hand);
			let v = 13;
			for (const c of hand) v += { J: 2.2, 9: 1.3, A: 0.7, 10: 0.5 }[rankOf(c)] ?? 0;
			v += Math.max(0, cards.length - 1) * 1.2;
			if (cards.some((c) => rankOf(c) === "J")) v += 1;
			if (cards.some((c) => rankOf(c) === "9")) v += 0.5;
			return { bid: Math.min(23, Math.floor(v)), suit };
		}
		function hardBid(i) {
			const forced = s.passed.filter(Boolean).length === 3 && s.high === 0;
			if (forced) return { bid: MIN_BID };
			const want = Math.max(MIN_BID, s.high + 1);
			let { bid } = estimate(s.hands[i]);
			// A partner already holds the bid: raise them only on a clearly better hand.
			if (s.highBy >= 0 && sideOf(s.highBy) === sideOf(i)) bid -= 2;
			// An opponent far up the bidding has shown strength: a thin hand lets them have it.
			else if (s.highBy >= 0 && s.high >= 20) bid -= 1;
			// Far above what the hand is worth: pass without counting. Else count how often it makes `want`.
			if (want > bid + 3) return { pass: true };
			const cfg = SEARCH[levelOf(i)];
			const odds = bidOdds(i, want, cfg.bids);
			const partner = s.highBy >= 0 && sideOf(s.highBy) === sideOf(i);
			return odds >= cfg.bidAt + (partner ? 0.1 : 0) ? { bid: want } : { pass: true };
		}
		function hardTrump(i) {
			const { cards } = bestSuit(s.hands[i]);
			// No decent suit: leave it to the seventh card.
			if (s.house.seventh && !decentTrump(cards)) return { seventh: true };
			const pool = cards.length ? cards : s.hands[i];
			return { trump: pool.reduce((a, b) => (order(b) > order(a) ? b : a)) };
		}

		/**
		 * What seat `i` may know of the cards: those it has seen (its own hand,
		 * the tricks played and the one in play) and so those still out, and the
		 * suits each seat has shown it can't follow. Public information only.
		 */
		function memory(i) {
			const seen = new Set(s.hands[i]);
			if (i === s.bidder && s.aside != null && !s.seventh) seen.add(s.aside);
			const voids = [new Set(), new Set(), new Set(), new Set()];
			for (const t of [...(s.done ?? []), s.trick]) {
				if (!t.length) continue;
				const l = suitOf(t[0].card);
				for (const p of t) {
					seen.add(p.card);
					if (suitOf(p.card) !== l) voids[p.seat].add(l);
				}
			}
			const unseen = [];
			for (let c = 0; c < 32; c++) if (!seen.has(c)) unseen.push(c);
			const unseenIn = (suit) => unseen.filter((c) => suitOf(c) === suit);
			/** Nothing out beats it in its suit. */
			const boss = (c) => !unseen.some((u) => suitOf(u) === suitOf(c) && order(u) < order(c));
			// Each card out is in one of the three other hands: the odds a hand of
			// `h` cards (the tricks left) holds none of `u` of the `n` cards out.
			const none = (n, u, h) => {
				let v = 1;
				for (let k = 0; k < Math.min(h, n); k++) v *= Math.max(0, n - u - k) / (n - k);
				return v;
			};
			const left = 8 - s.trickNo;
			/** How likely seat `r` has no card of `suit`. */
			const voidP = (r, suit) => (voids[r].has(suit) ? 1 : none(unseen.length, unseenIn(suit).length, left));
			/** How likely a hand that has no card of `suit` holds one of `of` (a list out). */
			const holdsGivenVoid = (of, suit) => 1 - none(unseen.length - unseenIn(suit).length, of.length, left);
			/** How likely a hand holds one of `of`. */
			const holds = (of) => 1 - none(unseen.length, of.length, left);
			return { unseen, voids, unseenIn, boss, voidP, holds, holdsGivenVoid };
		}

		/** The rules of thumb: play from what the bot can see and count. */
		function heuristicPlay(i) {
			if (canPair(i)) return { pair: true };
			const ok = legal(i);
			if (ok.length === 1 && !canReveal(i)) return { play: ok[0] };
			const m = memory(i);
			const T = knownTrump(i); // the trump as I know it
			const active = s.revealed ? s.trump : null; // the trump as it counts now
			const hand = s.hands[i];
			const mineIn = (suit) => hand.filter((c) => suitOf(c) === suit);
			const opps = [(i + 1) % 4, (i + 3) % 4];
			const L = s.trick.length ? suitOf(s.trick[0].card) : null;
			// The K and Q of the trump are kept for the pair until it is shown.
			const hold = new Set();
			if (T && s.house.pair && !s.pair && hand.includes(cardOf(T, "K")) && hand.includes(cardOf(T, "Q"))) hold.add(cardOf(T, "K")).add(cardOf(T, "Q"));
			const spare = (list) => {
				const x = list.filter((c) => !hold.has(c));
				return x.length ? x : list;
			};
			const rankLow = (list) => list.reduce((a, b) => (order(b) > order(a) ? b : a));
			/** The cheapest card to give away: no points, then the lowest. */
			const low = (list) => {
				const l = spare(list);
				return l.reduce((a, b) => (pointsOf(b) < pointsOf(a) || (pointsOf(b) === pointsOf(a) && order(b) > order(a)) ? b : a));
			};
			const best = (list, f) => list.reduce((a, b) => (f(b) > f(a) ? b : a));
			/**
			 * How likely an opponent among `rs` still beats `card` as it stands:
			 * `led` is the suit led, `t` the trump that counts now. A trump still
			 * hidden may be asked for by a hand with no card of the suit led.
			 */
			function risk(card, rs, t, led) {
				const S = suitOf(card);
				const ruffT = t ?? T;
				let safe = 1;
				for (const r of rs) {
					let p = 0;
					const higher = m.unseen.filter((u) => suitOf(u) === S && order(u) < order(card));
					if (S === t) p = m.voids[r].has(t) ? 0 : m.holds(higher) * (led === t ? 1 : m.voidP(r, led));
					else if (S === led) {
						p = m.voids[r].has(led) ? 0 : m.holds(higher) * (1 - m.voidP(r, led));
						const ours = ruffT && ruffT !== led && !m.voids[r].has(ruffT);
						// Asking for a trump takes a hand with one and a reason; unknown to me, a trump is a guess.
						const out = ours ? m.unseenIn(ruffT) : [];
						const chance = ours ? m.holdsGivenVoid(out, led) * (t ? 1 : 0.6) : !ruffT && !s.revealed ? 0.3 : 0;
						p = 1 - (1 - p) * (1 - m.voidP(r, led) * chance);
					}
					safe *= 1 - p;
				}
				return 1 - safe;
			}
			const sure = 0.3;

			if (!s.trick.length) {
				// Lead a boss (nothing out beats it) when it is worth a J's or 9's points and may not be ruffed (an A or 10 is worth more kept to take theirs); else a low card of a short side suit.
				const outPts = (suit) => m.unseenIn(suit).reduce((a, c) => a + pointsOf(c), 0);
				const score = (c) => {
					const suit = suitOf(c);
					const p = pointsOf(c);
					let v;
					if (m.boss(c)) {
						const r = risk(c, opps, active, suit);
						v = (1 - 2 * r) * (p + 0.4 * outPts(suit)) - 2.5;
						// The bidding side draws the trumps with a boss one.
						if (T && suit === T && sideOf(i) === sideOf(s.bidder) && m.unseenIn(T).length) v += 1.5;
					} else {
						v = -0.3 - p * 1.5 - mineIn(suit).length * 0.3 + order(c) * 0.02;
						if (T && suit === T) v -= 1.5;
						else if (T && m.unseenIn(T).length && opps.some((r) => m.voids[r].has(suit))) v -= 0.5;
					}
					return v - (hold.has(c) ? 3 : 0);
				};
				return { play: best(ok, score) };
			}

			const now = trickWinner(s.trick, active);
			const winCard = s.trick.find((p) => p.seat === now).card;
			const partner = sideOf(now) === sideOf(i);
			const rest = [1, 2, 3].map((k) => (i + k) % 4).filter((r) => !s.trick.some((p) => p.seat === r));
			const oppRest = rest.filter((r) => sideOf(r) !== sideOf(i));
			const last = rest.length === 0;
			const pts = s.trick.reduce((a, p) => a + pointsOf(p.card), 0);
			const ledPtsOut = m.unseenIn(L).reduce((a, c) => a + pointsOf(c), 0);
			const beats = (c, t = active) => trickWinner([...s.trick, { seat: i, card: c }], t) === i;
			const safeNow = partner && risk(winCard, oppRest, active, L) < sure;
			const feed = (list) => best(spare(list), (c) => pointsOf(c) * 4 + order(c) * 0.1);
			/** The lowest of `win` that nothing left can beat, else null. */
			const safest = (win, t) => {
				const sw = win.filter((c) => risk(c, oppRest, t, L) < sure);
				return sw.length ? rankLow(sw) : null;
			};

			if (hasSuit(i, L)) {
				if (safeNow) return { play: feed(ok) };
				const win = ok.filter((c) => beats(c));
				if (win.length) {
					const sw = safest(win, active);
					if (!partner) {
						if (last || sw) return { play: sw ?? rankLow(win) };
						if (pts > 0) return { play: rankLow(win) }; // a fight for the points
					} else if (sw && pts > 0) return { play: sw }; // partner may be beaten: take it for sure
				}
				return { play: low(ok) };
			}

			// Can't follow.
			const side = T ? ok.filter((c) => suitOf(c) !== T) : ok;
			/** Throw the card that costs least: no points, nothing guarded or boss, from a long suit. */
			const discard = (list) =>
				best(
					spare(list),
					(c) => -(pointsOf(c) * 4 + (m.boss(c) ? 5 : 0) + (mineIn(suitOf(c)).length <= 2 && mineIn(suitOf(c)).some((x) => x !== c && order(x) <= 3) ? 3 : 0) - mineIn(suitOf(c)).length * 0.15 + (7 - order(c)) * 0.05),
				);
			if (safeNow) return { play: side.length ? feed(side) : low(ok) };

			if (active) {
				// Ruff, or overtrump, with the lowest trump that wins.
				const win = ok.filter((c) => suitOf(c) === active && beats(c));
				if (win.length) {
					const sw = safest(win, active);
					const w = rankLow(win);
					if (!partner) {
						if (pts > 0 && (sw || pts >= 2 || last)) return { play: sw ?? w };
						// A trick with nothing in it still gains the lead, for a trump that is no points.
						if (pts === 0 && ((last && !pointsOf(w)) || (sw && !pointsOf(sw)) || (sw && ledPtsOut > 0 && rest.length))) return { play: sw ?? w };
					} else if (sw && pts > 0) return { play: sw };
				}
				if (!side.length) return { play: rankLow(ok) };
			} else if (canReveal(i) && !partner) {
				if (T) {
					// The bidder knows its trump: show it when one wins a trick worth it.
					const win = hand.filter((c) => suitOf(c) === T && beats(c, T));
					if (win.length) {
						const sw = safest(win, T);
						if (pts >= 1 && (sw || pts >= 2 || last)) return { reveal: true };
						if (pts === 0 && sw && ledPtsOut >= 2 && rest.length) return { reveal: true };
					}
				} else if (pts >= 2) {
					// Asking blind makes whoever holds a trump play it, but the bidding side's secret is out and a trump may win: worth it for a trick with points in it.
					return { reveal: true };
				}
			}
			return { play: discard(side.length ? side : ok) };
		}

		/**
		 * The hard bot's play: the medium bot's choice checked by trying each
		 * move on a few deals of the cards still out (only ones that fit what
		 * the bot has seen: the counts in each hand, the voids shown, the trump
		 * a guess while hidden), the hand played out by the easy bot, and
		 * keeping the move that wins the hand most often.
		 */
		/** A copy of a sampled hand's state, for one rollout. */
		const cloneSim = (b) => ({
			...b,
			house: { ...b.house },
			hands: b.hands.map((h) => [...h]),
			stock: b.stock ? [...b.stock] : null,
			pair: b.pair ? { ...b.pair } : null,
			trick: b.trick.map((p) => ({ ...p })),
			done: b.done.map((tr) => tr.map((p) => ({ ...p }))),
			points: [...b.points],
			tricks: [...b.tricks],
			score: [0, 0],
			behind: [0, 0],
			history: [],
			log: [],
			seats: b.seats,
		});
		function searchPlay(i, cfg) {
			if (canPair(i)) return { pair: true };
			const ok = legal(i);
			if (ok.length === 1 && !canReveal(i)) return { play: ok[0] };
			const pick = heuristicPlay(i);
			const m = memory(i);
			const sizes = s.hands.map((h) => h.length);
			// An aside card nobody shown it to this seat: the bidder's other card is out of its hand, and one of the cards out.
			const hidden = !s.revealed && s.aside != null && !(i === s.bidder && !s.seventh);
			const others = [0, 1, 2, 3].filter((r) => r !== i);
			if (m.unseen.length !== others.reduce((a, r) => a + sizes[r], 0) + (hidden ? 1 : 0)) return pick;
			const cands = ok.map((c) => ({ play: c }));
			if (canReveal(i)) cands.push({ reveal: true });
			const same = (a, b) => a.play === b.play && a.reveal === b.reveal;
			const r = rng((s.n * 2654435761 + i * 40503 + s.trickNo * 97 + s.trick.length) >>> 0);
			const mine = sideOf(i);
			const real = s;
			const got = cands.map(() => []); // each move's result in each deal
			let worlds = 0;
			for (let w = 0; w < cfg.n; w++) {
				// One deal of the cards out.
				const pool = [...m.unseen];
				for (let k = pool.length - 1; k > 0; k--) {
					const j = r.int(k + 1);
					[pool[k], pool[j]] = [pool[j], pool[k]];
				}
				const aside = hidden ? pool.pop() : s.aside;
				const tsuit = s.revealed ? s.trump : hidden ? suitOf(aside) : null;
				let hands = null;
				for (let tries = 0; tries < 6 && !hands; tries++) {
					const cap = sizes.slice();
					const got = [[], [], [], []];
					let fit = true;
					for (const c of pool) {
						const want = others.filter((q) => cap[q] > 0 && !m.voids[q].has(suitOf(c)));
						if (!want.length) {
							fit = false;
							break;
						}
						// The bidder chose the trump for its length: it holds more of it than most.
						const wt = want.map((q) => (q === s.bidder && suitOf(c) === tsuit ? BIAS : 1));
						let pickw = r.next() * wt.reduce((a, b) => a + b, 0);
						let k = 0;
						while (k < want.length - 1 && (pickw -= wt[k]) >= 0) k++;
						const q = want[k];
						got[q].push(c);
						cap[q]--;
					}
					if (fit) hands = got;
					else if (tries === 5) {
						// No deal fits the voids: deal them anyway.
						const cap2 = sizes.slice();
						hands = [[], [], [], []];
						for (const c of pool) {
							const want = others.filter((q) => cap2[q] > 0);
							const q = want[r.int(want.length)];
							hands[q].push(c);
							cap2[q]--;
						}
					}
				}
				hands[i] = [...s.hands[i]];
				const base = {
					phase: "play",
					house: { ...s.house },
					hand: s.hand,
					hands,
					bidder: s.bidder,
					bid: s.bid,
					trump: s.revealed ? s.trump : hidden ? suitOf(aside) : s.trump,
					aside: s.revealed ? null : aside,
					seventh: s.seventh,
					revealed: s.revealed,
					revealedBy: s.revealedBy,
					mustTrump: s.mustTrump,
					pair: s.pair ? { ...s.pair } : null,
					trick: s.trick.map((p) => ({ ...p })),
					lastTrick: null,
					done: (s.done ?? []).map((tr) => tr.map((p) => ({ ...p }))),
					trickNo: s.trickNo,
					points: [...s.points],
					tricks: [...s.tricks],
					turn: s.turn,
					score: [0, 0],
					behind: [0, 0],
					history: [],
					log: [],
					n: 0,
					last: null,
					outcome: null,
					seats: [...s.seats],
					level: s.level,
				};
				worlds++;
				for (const g of got) g[worlds - 1] = -2;
				try {
					for (let k = 0; k < cands.length; k++) {
						s = cloneSim(base);
						if (move(cands[k], i) != null) continue;
						for (let g = 0; g < 40 && s.phase === "play"; g++) {
							const t = s.turn;
							if (move(cfg.deep ? heuristicPlay(t) : easyPlay(t), t) != null) break;
						}
						if (s.phase === "play") continue;
						const bs = sideOf(s.bidder);
						const made = s.points[bs] >= s.bid;
						const won = (made ? bs : 1 - bs) === mine ? 1 : -1;
						// The game point at stake, and how far the bid was made or missed by (a smoother thing to compare).
						got[k][worlds - 1] = won + MARGIN_W * (bs === mine ? s.points[bs] - s.bid : s.bid - s.points[bs]);
					}
				} finally {
					s = real;
				}
			}
			if (!worlds) return pick;
			const mean = (k) => got[k].reduce((a, b) => a + b, 0) / worlds;
			let bestK = 0;
			for (let k = 1; k < cands.length; k++) if (mean(k) > mean(bestK)) bestK = k;
			const pickK = cands.findIndex((c) => same(c, pick));
			// The rules of thumb's move stands unless another is better by more than the deals' scatter.
			if (pickK >= 0 && pickK !== bestK) {
				const d = got[bestK].map((x, w) => x - got[pickK][w]);
				const md = d.reduce((a, b) => a + b, 0) / worlds;
				const se = Math.sqrt(d.reduce((a, b) => a + (b - md) * (b - md), 0) / Math.max(1, worlds - 1) / worlds);
				if (md - cfg.z * se < 0) return pick;
			}
			return cands[bestK];
		}

		/**
		 * How often `i` makes `want` as the bidder: its four cards dealt the rest
		 * of the pack at random (three other hands, the second four to come), the
		 * trump picked as the bot picks it, then the hand played out by the easy bot.
		 */
		function bidOdds(i, want, n) {
			const mine = [...s.hands[i]];
			const rest = [];
			for (let c = 0; c < 32; c++) if (!mine.includes(c)) rest.push(c);
			const r = rng((s.n * 2654435761 + i * 40503 + want * 7 + 13) >>> 0);
			const real = s;
			let made = 0;
			let ran = 0;
			try {
				for (let w = 0; w < n; w++) {
					for (let k = rest.length - 1; k > 0; k--) {
						const j = r.int(k + 1);
						[rest[k], rest[j]] = [rest[j], rest[k]];
					}
					const hands = [[], [], [], []];
					let at = 0;
					for (let q = 0; q < 4; q++) if (q !== i) hands[q] = rest.slice(at, (at += 4));
					hands[i] = mine;
					const base = {
						phase: "trump",
						house: { ...real.house },
						hand: real.hand,
						dealer: real.dealer,
						hands,
						stock: rest.slice(at),
						bidder: i,
						bid: want,
						high: want,
						highBy: i,
						trump: null,
						aside: null,
						seventh: false,
						revealed: false,
						revealedBy: -1,
						mustTrump: -1,
						pair: null,
						trick: [],
						lastTrick: null,
						done: [],
						trickNo: 0,
						points: [0, 0],
						tricks: [0, 0],
						turn: i,
						score: [0, 0],
						behind: [0, 0],
						history: [],
						log: [],
						n: 0,
						last: null,
						outcome: null,
						seats: real.seats,
						level: real.level,
					};
					s = cloneSim(base);
					if (move(hardTrump(i), i) != null) continue;
					for (let g = 0; g < 40 && s.phase === "play"; g++) {
						const t = s.turn;
						if (move(easyPlay(t), t) != null) break;
					}
					if (s.phase === "play") continue;
					ran++;
					if (s.points[sideOf(i)] >= s.bid) made++;
				}
			} finally {
				s = real;
			}
			return ran ? made / ran : 0;
		}

		function botBid(i) {
			return clever(i) ? hardBid(i) : easyBid(i);
		}
		function botTrump(i) {
			return clever(i) ? hardTrump(i) : easyTrump(i);
		}
		function botPlay(i) {
			const l = levelOf(i);
			return l === "easy" ? easyPlay(i) : searchPlay(i, SEARCH[l]);
		}

		function botMove(i) {
			if (s.phase === "bid") return botBid(i);
			if (s.phase === "trump") return botTrump(i);
			if (s.phase === "play") return botPlay(i);
			return null;
		}

		/** Seats that left are played for, and a bot left on turn by its own move moves on (the platform asks once a turn). */
		function carryOn(mover) {
			for (let k = 0; k < 40 && ["bid", "trump", "play"].includes(s.phase); k++) {
				const t = s.turn;
				if (!(s.gone[t] || (t === mover && s.bots[t]))) break;
				const a = botMove(t);
				if (!a || move(a, t) != null) break;
			}
		}

		return {
			init({ seats, seed, match, first, opts }) {
				// The bot level: the player's choice for the match (the platform's opts.botLevel), else the
				// level already in the state (an heir restored from a snapshot, then a rematch), else the one the game was made with.
				const okLevel = (v) => (LEVELS.includes(v) || Array.isArray(v) ? v : undefined);
				const lv = (opts && LEVELS.includes(opts.botLevel) ? opts.botLevel : undefined) ?? okLevel(s?.level) ?? okLevel(level) ?? "medium";
				const ids = seats.map((p) => p.id);
				// Who starts (docs/sdk-v2.md): `first` bids and leads first, so the
				// dealer sits before them; from an older shell, the deal moves on
				// one seat from the last match's first dealer.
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
				// person with three bots with the rules last played on the host's
				// phone, or the defaults.
				const prev = s;
				const people = seats.filter((p) => !p.bot).length;
				let saved = null;
				try {
					saved = prev ? (prev.next ?? prev.house) : last();
				} catch {}
				const straight = ids.length === 4 && (prev ? (match ?? 0) > 0 : people === 1);
				s = {
					match: (match ?? 0) + 1,
					phase: "setup",
					house: cleanHouse(saved),
					next: null, // the rules picked at the end for PLAY AGAIN (setNext)
					seats: ids,
					level: Array.isArray(lv) ? [...lv] : lv,
					// A PERSON beside the host (`local`, docs/sdk-v2.md "People on the
					// host's phone") is a bot id the platform plays for them: not a bot here,
					// so carryOn never finishes their turn for them (Rummy's discard after a draw).
					bots: seats.map((p) => !!p.bot && !p.local),
					gone: ids.map(() => false),
					dealer,
					firstDealerId: ids[dealer] ?? null,
					score: [0, 0],
					behind: [0, 0], // each side's largest deficit this game
					history: [],
					hand: 0,
					hands: [[], [], [], []],
					turn: -1,
					log: [],
					last: null,
					n: 0,
					rng: (sd ^ 0x29292929) >>> 0,
				};
				if (straight) {
					newHand();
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
						if (s.seats.length !== 4) return "29 needs four players";
						newHand();
						carryOn(-1);
					}
					return;
				}
				if (s.phase === "hand-over") {
					if (a.next === undefined) return "the hand is over";
					if (a.next !== s.hand) return "stale";
					s.dealer = next(s.dealer);
					newHand();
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
				const open = s.phase === "hand-over" || s.phase === "over";
				return {
					match: s.match,
					phase: s.phase,
					house: { ...s.house },
					seats: [...s.seats],
					bots: [...s.bots],
					gone: [...s.gone],
					you,
					dealer: s.dealer,
					hand: s.hand,
					turn: s.turn,
					cards: you >= 0 ? [...s.hands[you]] : [],
					counts: s.hands.map((h) => h.length),
					high: s.high ?? 0,
					highBy: s.highBy ?? -1,
					passed: s.passed ? [...s.passed] : [false, false, false, false],
					bids: (s.bids ?? []).map((b) => ({ ...b })),
					bidder: s.bidder ?? -1,
					bid: s.bid ?? 0,
					// The trump: the bidder's own secret until it is shown (the
					// seventh card a secret from the bidder too: -1, face down).
					trump: s.revealed || open || (you >= 0 && you === s.bidder && !s.seventh) ? (s.trump ?? null) : null,
					aside: s.aside != null ? (you === s.bidder && !s.seventh ? s.aside : -1) : null,
					seventh: !!s.seventh,
					revealed: !!s.revealed,
					revealedBy: s.revealedBy ?? -1,
					mustTrump: s.mustTrump ?? -1,
					pair: s.pair ? { ...s.pair } : null,
					trick: (s.trick ?? []).map((p) => ({ ...p })),
					lastTrick: s.lastTrick ? { ...s.lastTrick, cards: s.lastTrick.cards.map((p) => ({ ...p })) } : null,
					trickNo: s.trickNo ?? 0,
					points: s.points ? [...s.points] : [0, 0],
					tricks: s.tricks ? [...s.tricks] : [0, 0],
					score: [...s.score],
					outcome: s.outcome ? { ...s.outcome } : null,
					history: s.history.map((h) => ({ ...h })),
					legal: play ? legal(you).map((c) => (s.seventh && c === s.aside ? -1 : c)) : [],
					canReveal: play && you >= 0 && canReveal(you),
					canPair: play && you >= 0 && canPair(you),
					minBid: Math.max(MIN_BID, (s.high ?? 0) + 1),
					mustBid: s.phase === "bid" && s.passed.filter(Boolean).length === 3 && s.high === 0,
					log: s.log.map((e) => ({ ...e })),
				};
			},

			turn: () => (["bid", "trump", "play"].includes(s.phase) && s.turn >= 0 ? [s.seats[s.turn]] : []),

			bot: ({ seat }) => {
				const i = seatOf(seat);
				if (i < 0 || i !== s.turn) return null;
				return botMove(i);
			},

			result() {
				if (s.phase !== "over") return null;
				const w = s.score[0] > s.score[1] ? 0 : 1;
				const team = (side) => s.seats.filter((_, i) => sideOf(i) === side);
				return {
					kind: "teams",
					// Only one side scores a hand, so a game cannot end level (the game ends when one reaches the target, the other still short of it); a draw is shared out all the same.
					ranking: s.score[0] === s.score[1] ? [[...s.seats]] : [team(w), team(1 - w)],
					scores: Object.fromEntries(s.seats.map((id, i) => [id, s.score[sideOf(i)]])),
					// What game.json's achievements read (the arcade's docs/platform.md):
					// each player's side's points and the other side's.
					seatFacts: Object.fromEntries(
						s.seats.map((id, i) => [id, { ours: s.score[sideOf(i)], theirs: s.score[1 - sideOf(i)], behind: s.behind?.[sideOf(i)] ?? 0, goal: s.house.goal }]),
					),
					details: [
						{ label: "Hands played", value: s.history.length },
						{ label: "Bids made", value: s.history.filter((h) => h.made).length },
						{ label: "Pair rule", value: s.house.pair ? "on" : "off" },
						{ label: "Seventh card", value: s.house.seventh ? "on" : "off" },
					],
				};
			},

			/** The host chose SKIP TURN for someone away: their move is made for them, as a bot would. */
			skip() {
				const t = s.turn;
				if (!["bid", "trump", "play"].includes(s.phase) || t < 0) return false;
				const a = botMove(t);
				if (!a || move(a, t) != null) return false;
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
				const copy = JSON.parse(JSON.stringify(snapshot));
				s = copy.s;
			},
		};
	}

	globalThis.twentyNineRules = { DEFAULT_HOUSE, cleanHouse, LEVELS, SUITS, SUIT_NAMES, SUIT_MARKS, RANKS, POINTS, MIN_BID, MAX_BID, PAIR, GOALS, suitOf, rankOf, order, pointsOf, cardOf, nameOf, sideOf, trickWinner, game };
})();
