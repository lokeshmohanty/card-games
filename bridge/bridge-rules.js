// bridge/bridge-rules.js — Contract Bridge, Chicago: the deal, the auction,
// the dummy, the tricks, the score, and the bots.
//
// No document here and no platform: bridge.js (the page, still to come) hands
// `game()` to the platform as SDK v2 managed rules (docs/sdk-v2.md in
// lokeshmohanty/games), and test-bridge.mjs loads this file into Node.
//
// ## The game
//
// Four players, two partnerships sitting opposite: seats 0 and 2 (North and
// South) against seats 1 and 3 (East and West); play goes round clockwise,
// N E S W. A 52-card pack, 13 cards each, A K Q J 10 … 2 high to low.
//
// The auction: the dealer calls first, then round to the left. A call is a
// pass, a bid (a level 1–7 and a strain ♣ ♦ ♥ ♠ NT, each bid higher than the
// last: a higher level, or the same level and a higher strain), a double
// (of the last bid, made by an opponent and not yet doubled) or a redouble
// (of an opponent's double of your side's bid). Three passes after a bid end
// it: the last bid is the contract, doubled or redoubled if it was. Four
// passes at the start pass the deal out. The declarer is the player of the
// contract's side who first named its strain; their partner is the dummy.
//
// The play: the player on the declarer's left leads, then the dummy's hand is
// laid face up for everyone, and the declarer plays both hands, each in its
// own turn. Follow suit if you can; else play anything. The highest trump
// wins the trick, else the highest card of the suit led; in NT there is no
// trump. The winner leads the next. Thirteen tricks.
//
// ## Chicago
//
// A Chicago is four deals; the dealer moves one seat to the left every deal.
// Vulnerability: deal 1 neither side, deals 2 and 3 the dealer's side, deal 4
// both. A passed-out deal is dealt again by the same dealer and is not one of
// the four (Wikipedia "Chicago (bridge card game)"; pagat.com "Contract
// Bridge", Chicago: "redealt by the same dealer").
//
// The contract's points are the standard ones (Wikipedia "Bridge scoring"):
// per trick bid and made ♣ ♦ 20, ♥ ♠ 30, NT 40 for the first and 30 after,
// times 2 doubled and 4 redoubled; overtricks the trick value undoubled, 100
// a trick doubled (200 vulnerable), 200 redoubled (400 vulnerable); slams 500
// or 750 (small) and 1000 or 1500 (grand); 50 for making a doubled contract,
// 100 a redoubled one (the insult); undertricks 50 (100 vulnerable) each
// undoubled, doubled 100, 200, 200 then 300 each not vulnerable and 200 then
// 300 each vulnerable, redoubled twice that.
//
// Game and part-scores are Chicago's, the only scoring (Lokesh, 2026-12-06:
// standard Chicago, no duplicate-style option): the contract's trick points
// of a side carry from deal to deal, and the deal that brings them to 100
// or more is a game, worth 300, or 500 when that side is vulnerable on that
// deal. A game by either side wipes out both sides' part-scores. A part-score made on the fourth deal that does not
// complete a game scores 100; part-scores made earlier score nothing of their
// own. A new Chicago starts clear. (Wikipedia: "A part-score on the final
// deal which does not complete a game receives a level bonus of 100 points"
// and, after a game, "No part-score of either side may thereafter be counted
// toward game"; pagat agrees, "there is no bonus for any part scores made in
// earlier hands".) Honours are not scored.
//
// Vulnerability is Chicago's (deal 1 none, 2 and 3 the dealer's side, 4 both)
// unless the host picks "never vulnerable" (`VULS`, Lokesh 2026-12-10): then
// every deal scores as not vulnerable; the four deals, part-scores and the
// fourth deal's 100 stay as they are.
//
// The match is one Chicago, or the host picks 2 or 3 (`ROUNDS`). The higher
// total wins; equal totals are a draw. The deal moves on every game, and the
// first dealer is `first` (docs/sdk-v2.md "Who starts": the dealer calls
// first, so the dealer is the one who starts).
//
// The rules are asked only the first time (Lokesh, 2026-11-23, as Ludo and
// 29): PLAY AGAIN deals straight away with the same rules, or the ones the
// host picked at the end (`nextGame()` / `setNext()`); one person with three
// bots deals straight away with the rules last played on the host's phone
// (`last()`), or the defaults.
//
// ## The bots
//
// Natural "SAYC-lite" bidding on high-card points (A 4 K 3 Q 2 J 1) and
// shape: 1NT 15–17 balanced, 2NT 20–21, 2♣ 22+, five-card majors, else 1♣ or
// 1♦ with 12–21; raises, new suits forcing one round, 1NT 6–10, Stayman over
// 1NT, a jump to game with enough, and a slam with 33 or more between the
// two hands; overcalls on a good five-card suit, takeout doubles with shape,
// penalty doubles only when they are plain. In the play: top of a sequence,
// fourth best against NT, partner's suit; second hand low, third hand high,
// win as cheaply as possible, never trump partner's winner; the declarer
// ruffs in the short trump hand, draws trumps and cashes winners. A bot
// sees what its seat may see: its own hand, the auction, the cards played,
// and the dummy once it is down. Whatever it wants, it makes only a legal
// call or play (a call that would be refused becomes a pass).
//
// Bot levels, `game({ level })` or the platform's `init({ opts: { botLevel } })`
// (easy | medium | hard, medium unless told; kept in the state for an heir).
// Easy bids without the competitive calls (no overcalls, doubles or advances)
// and now and then plays its lowest card. Medium is the bot described above.
// Hard plays the cards by sampling: the medium bot's card is checked on deals
// of the hands it cannot see (their counts, the voids shown, the points the
// auction showed), played out by a quick rule, and replaced only by a card
// that does better by more than a standard error. bench-bridge.mjs plays one
// level against another.

(() => {
	const SUITS = ["clubs", "diamonds", "hearts", "spades"]; // low to high, as they bid
	const STRAINS = [...SUITS, "nt"];
	const SUIT_NAMES = { clubs: "Clubs", diamonds: "Diamonds", hearts: "Hearts", spades: "Spades", nt: "No Trump" };
	const SUIT_MARKS = { clubs: "♣", diamonds: "♦", hearts: "♥", spades: "♠", nt: "NT" };
	const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]; // low to high
	const SEAT_NAMES = ["North", "East", "South", "West"];
	const SEAT_MARKS = ["N", "E", "S", "W"];
	const SIDE_NAMES = ["North–South", "East–West"];
	const ROUNDS = [1, 2, 3];
	/** Vulnerability (a host's option, Lokesh 2026-12-10): Chicago's rotation, or nobody ever vulnerable. */
	const VULS = ["chicago", "never"];
	const DEALS = 4; // a Chicago
	const LOG = 16;
	const LEVELS = ["easy", "medium", "hard"];
	const BUDGET = 3000; // plays the hard bot spends on one card: its deals are fewer the more there is to try
	const Z = 1; // how many standard errors better another card must be to replace the rules of thumb's

	// A card is a number 0–51: its suit × 13 + its rank (0 the 2, 12 the A).
	const suitOf = (id) => SUITS[Math.floor(id / 13)];
	const rankOf = (id) => RANKS[id % 13];
	/** 12 is the highest (an A). */
	const order = (id) => id % 13;
	const cardOf = (suit, rank) => SUITS.indexOf(suit) * 13 + RANKS.indexOf(rank);
	const nameOf = (id) => `${rankOf(id)}${SUIT_MARKS[suitOf(id)]}`;
	const sideOf = (seat) => seat % 2;
	/** A bid's place in the auction's order: 1♣ is 0, 7NT is 34. */
	const bidRank = (level, strain) => (level - 1) * 5 + STRAINS.indexOf(strain);
	const bidOf = (rank) => ({ level: Math.floor(rank / 5) + 1, strain: STRAINS[rank % 5] });
	const bidName = (level, strain) => `${level}${SUIT_MARKS[strain]}`;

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
		let best = trick[0];
		for (const p of trick.slice(1)) {
			const a = suitOf(p.card);
			const b = suitOf(best.card);
			if (trump && a === trump && b !== trump) best = p;
			else if (a === b && order(p.card) > order(best.card)) best = p;
		}
		return best.seat;
	}

	// ------------------------------------------------------------ the score

	const trickValue = (strain) => (strain === "clubs" || strain === "diamonds" ? 20 : 30);
	/** The trick points of a contract made (below the line): doubled ×2, redoubled ×4. */
	function contractPoints(level, strain, doubled = 0) {
		const base = strain === "nt" ? 40 + 30 * (level - 1) : trickValue(strain) * level;
		return base * [1, 2, 4][doubled];
	}
	/** What `under` undertricks cost the declarer. */
	function penalty(under, doubled = 0, vul = false) {
		if (under <= 0) return 0;
		if (!doubled) return under * (vul ? 100 : 50);
		const x = vul ? 200 + 300 * (under - 1) : under === 1 ? 100 : under <= 3 ? 100 + 200 * (under - 1) : 500 + 300 * (under - 3);
		return x * doubled; // redoubled: twice the doubled schedule
	}
	/**
	 * A contract played: everything but the game and part-score bonuses,
	 * which depend on the Chicago (`dealPoints`). `doubled` 0, 1 or 2; `tricks` the
	 * declarer's side's.
	 */
	function scoreContract({ level, strain, doubled = 0, vul = false, tricks }) {
		const need = level + 6;
		if (tricks < need) {
			const under = need - tricks;
			return { made: false, need, over: 0, under, below: 0, overtricks: 0, slam: 0, insult: 0, penalty: penalty(under, doubled, vul) };
		}
		const over = tricks - need;
		return {
			made: true,
			need,
			over,
			under: 0,
			below: contractPoints(level, strain, doubled),
			overtricks: doubled ? over * (vul ? 200 : 100) * doubled : over * trickValue(strain),
			slam: level === 6 ? (vul ? 750 : 500) : level === 7 ? (vul ? 1500 : 1000) : 0,
			insult: [0, 50, 100][doubled],
			penalty: 0,
		};
	}
	/**
	 * A deal's score. `carried`: the declarer's side's part-score from earlier
	 * deals of this Chicago; `last`: the fourth deal of
	 * a Chicago. Returns the contract's items plus `game` and `part` bonuses,
	 * `points` (to the declarer's side when made, to the defenders when not)
	 * and `carried` (the declarer's side's part-score after the deal; 0 after
	 * a game, when both sides' are wiped out).
	 */
	function dealPoints({ level, strain, doubled = 0, vul = false, tricks, carried = 0, last = false }) {
		const c = scoreContract({ level, strain, doubled, vul, tricks });
		let game = 0;
		let part = 0;
		let after = carried;
		let isGame = false;
		if (c.made) {
			after = carried + c.below;
			isGame = after >= 100;
			if (isGame) {
				game = vul ? 500 : 300;
				after = 0;
			} else if (last) part = 100;
		}
		const points = c.made ? c.below + c.overtricks + c.slam + c.insult + game + part : c.penalty;
		return { ...c, game, part, isGame, points, carried: after };
	}
	/** Who is vulnerable on deal `k` (0–3) of a Chicago dealt by `dealer`: [North–South, East–West]. */
	function vulnerable(k, dealer) {
		if (k === 0) return [false, false];
		if (k === 3) return [true, true];
		return [sideOf(dealer) === 0, sideOf(dealer) === 1];
	}

	// ------------------------------------------------------------ hands, for the bots

	const hcpOf = (id) => Math.max(0, order(id) - 8); // J 1, Q 2, K 3, A 4
	const hcp = (hand) => hand.reduce((t, c) => t + hcpOf(c), 0);
	/** Lengths in ♣ ♦ ♥ ♠ order. */
	const lengths = (hand) => SUITS.map((x) => hand.filter((c) => suitOf(c) === x).length);
	/** 4-3-3-3, 4-4-3-2 or 5-3-3-2. */
	function balanced(hand) {
		const l = lengths(hand).sort((a, b) => a - b);
		return l[0] >= 2 && l[1] >= 3;
	}
	const ofSuit = (hand, suit) => hand.filter((c) => suitOf(c) === suit).sort((a, b) => order(b) - order(a)); // high to low
	/** A stopper: A, Kx, Qxx, Jxxx. */
	function stopper(hand, suit) {
		const cs = ofSuit(hand, suit);
		return cs.some((c) => rankOf(c) === "A") || (cs.length >= 2 && cs.some((c) => rankOf(c) === "K")) || (cs.length >= 3 && cs.some((c) => rankOf(c) === "Q")) || (cs.length >= 4 && cs.some((c) => rankOf(c) === "J"));
	}
	/** Five or more with two of the top five honours, or six with one of the top three. */
	function goodSuit(hand, suit) {
		const cs = ofSuit(hand, suit);
		const top5 = cs.filter((c) => order(c) >= 8).length;
		const top3 = cs.filter((c) => order(c) >= 10).length;
		return (cs.length >= 5 && top5 >= 2) || (cs.length >= 6 && top3 >= 1);
	}
	/** Points for play in `trump` with support: high cards and short side suits (void 5, singleton 3, doubleton 1). */
	function supportPoints(hand, trump) {
		const l = lengths(hand);
		let p = hcp(hand);
		for (let k = 0; k < 4; k++) if (SUITS[k] !== trump) p += [5, 3, 1][l[k]] ?? 0;
		return p;
	}
	/** High cards and a point a card beyond four in a suit. */
	const totalPoints = (hand) => hcp(hand) + lengths(hand).reduce((t, n) => t + Math.max(0, n - 4), 0);

	const DEFAULT_HOUSE = { rounds: 1, vul: "chicago" };
	/** The rules from anything (kept on a phone, carried over): a number of Chicagos and a vulnerability offered, else the defaults. */
	function cleanHouse(h) {
		const ok = h && typeof h === "object" && !Array.isArray(h);
		return { rounds: ok && ROUNDS.includes(h.rounds) ? h.rounds : DEFAULT_HOUSE.rounds, vul: ok && VULS.includes(h.vul) ? h.vul : DEFAULT_HOUSE.vul };
	}
	/** Why `patch` is not a change of the rules; null when it is. */
	function houseProblem(patch) {
		if (!patch || typeof patch !== "object" || Array.isArray(patch)) return "no such rule";
		for (const [k, v] of Object.entries(patch)) if (!((k === "rounds" && ROUNDS.includes(v)) || (k === "vul" && VULS.includes(v)))) return "no such rule";
		return null;
	}

	/**
	 * The managed rules (docs/sdk-v2.md, Layer 2). `isHost(id)`: whether that
	 * player may set the house rules and deal. `last()`: the rules last played
	 * on the host's phone, or null (the page keeps them in the game's storage).
	 */
	function game({ isHost = () => true, last = () => null, level = "medium" } = {}) {
		let s = null;

		/** The bot level of seat `i`: in the state (an heir plays as the host did), one for all or one for each seat; medium when unset. */
		const levelOf = (i) => {
			const lv = s?.level ?? "medium";
			const l = Array.isArray(lv) ? lv[i] : lv;
			return LEVELS.includes(l) ? l : "medium";
		};

		const seatOf = (id) => s.seats.indexOf(id);
		const next = (i) => (i + 1) % 4;
		const partnerOf = (i) => (i + 2) % 4;
		const playing = () => s.phase === "auction" || s.phase === "play";

		function event(e) {
			s.n++;
			s.last = { n: s.n, ...e };
			s.log.push(s.last);
			if (s.log.length > LOG) s.log.splice(0, s.log.length - LOG);
		}

		const inRound = () => s.deal % DEALS;
		/** Who is vulnerable on deal k of this Chicago: Chicago's rotation, or nobody with vulnerability off. */
		const vulOn = (k) => (s.house.vul === "never" ? [false, false] : vulnerable(k, s.dealer));
		const vul = () => vulOn(inRound());

		/** A new deal by `s.dealer`: shuffle, thirteen each, the auction from the dealer. */
		function newDeal() {
			const r = rng(s.rng);
			const deck = Array.from({ length: 52 }, (_, i) => i);
			for (let i = deck.length - 1; i > 0; i--) {
				const j = r.int(i + 1);
				[deck[i], deck[j]] = [deck[j], deck[i]];
			}
			s.hands = [[], [], [], []];
			for (let k = 0; k < 52; k++) s.hands[(s.dealer + 1 + k) % 4].push(deck[k]);
			for (const h of s.hands) h.sort((a, b) => a - b);
			s.rng = r.state();
			s.hand++;
			s.phase = "auction";
			s.turn = s.dealer;
			s.auction = [];
			s.contract = null;
			s.declarer = -1;
			s.dummy = -1;
			s.exposed = false;
			s.trick = [];
			s.lastTrick = null;
			s.trickNo = 0;
			s.tricks = [0, 0];
			s.played = [];
			s.ledBy = [[], [], [], []]; // the suits each seat has led, for the bots
			s.voids = [[], [], [], []]; // the suits each seat has shown it cannot follow (public: it played another)
			s.outcome = null;
			event({ kind: "deal", seat: s.dealer, deal: s.deal + 1, hand: s.hand });
		}

		// ------------------------------------------------------------ the auction

		/** The last bid: { seat, level, strain, k } (k its place in the auction), or null. */
		function lastBid() {
			for (let k = s.auction.length - 1; k >= 0; k--) if (s.auction[k].call === "bid") return { ...s.auction[k], k };
			return null;
		}
		/** The last call that was not a pass, or null. */
		function lastAct() {
			for (let k = s.auction.length - 1; k >= 0; k--) if (s.auction[k].call !== "pass") return s.auction[k];
			return null;
		}
		const canDouble = (i) => {
			const a = lastAct();
			return !!a && a.call === "bid" && sideOf(a.seat) !== sideOf(i);
		};
		const canRedouble = (i) => {
			const a = lastAct();
			return !!a && a.call === "double" && sideOf(a.seat) !== sideOf(i);
		};
		/** The lowest bid allowed now, or null after 7NT. */
		function minBid() {
			const b = lastBid();
			const r = b ? bidRank(b.level, b.strain) + 1 : 0;
			return r <= 34 ? bidOf(r) : null;
		}

		/** Why call `a` by seat `me` is refused, or null. */
		function callProblem(a, me) {
			if (me !== s.turn) return "not your turn";
			if (a.pass === true) return null;
			if (a.double === true) return canDouble(me) ? null : "you may double only an opponent's bid";
			if (a.redouble === true) return canRedouble(me) ? null : "you may redouble only an opponent's double";
			if (a.bid !== undefined) {
				const b = a.bid;
				if (!b || typeof b !== "object" || !Number.isInteger(b.level) || b.level < 1 || b.level > 7 || !STRAINS.includes(b.strain)) return "bid a level 1 to 7 and a strain";
				const lo = minBid();
				if (!lo || bidRank(b.level, b.strain) < bidRank(lo.level, lo.strain)) return lo ? `bid at least ${bidName(lo.level, lo.strain)}` : "nothing is higher than 7NT";
				return null;
			}
			return "bid, pass, double or redouble";
		}

		function call(a, me) {
			let e;
			if (a.pass === true) e = { seat: me, call: "pass" };
			else if (a.double === true) e = { seat: me, call: "double" };
			else if (a.redouble === true) e = { seat: me, call: "redouble" };
			else e = { seat: me, call: "bid", level: a.bid.level, strain: a.bid.strain };
			s.auction.push(e);
			event({ kind: "call", ...e });
			const n = s.auction.length;
			const b = lastBid();
			if (!b && n === 4) return passedOut();
			if (b && n >= 4 && s.auction.slice(-3).every((x) => x.call === "pass")) return endAuction(b);
			s.turn = next(me);
		}

		function passedOut() {
			s.phase = "deal-over";
			s.turn = -1;
			s.outcome = { passedOut: true };
			event({ kind: "passed-out", seat: s.dealer });
		}

		function endAuction(b) {
			const side = sideOf(b.seat);
			// The declarer: the first of the side to name the strain.
			const first = s.auction.find((x) => x.call === "bid" && x.strain === b.strain && sideOf(x.seat) === side);
			let doubled = 0;
			for (let k = b.k + 1; k < s.auction.length; k++) {
				if (s.auction[k].call === "double") doubled = 1;
				if (s.auction[k].call === "redouble") doubled = 2;
			}
			s.declarer = first.seat;
			s.dummy = partnerOf(first.seat);
			s.contract = { level: b.level, strain: b.strain, doubled, declarer: s.declarer };
			s.phase = "play";
			s.turn = next(s.declarer);
			event({ kind: "contract", seat: s.declarer, level: b.level, strain: b.strain, doubled });
		}

		// ------------------------------------------------------------ the play

		const trumpSuit = () => (s.contract && s.contract.strain !== "nt" ? s.contract.strain : null);
		/** Who acts for seat `t`: the declarer for the dummy, else the seat itself. */
		const actorOf = (t) => (s.phase === "play" && t === s.dummy ? s.declarer : t);
		const hasSuit = (i, suit) => s.hands[i].some((c) => suitOf(c) === suit);
		const led = () => (s.trick.length ? suitOf(s.trick[0].card) : null);
		/** The cards the hand on turn may play. */
		function legalOf(t) {
			if (s.phase !== "play" || t !== s.turn) return [];
			const l = led();
			if (l && hasSuit(t, l)) return s.hands[t].filter((c) => suitOf(c) === l);
			return [...s.hands[t]];
		}
		/** The cards seat `i` may play now (from the dummy too, as declarer). */
		const legalFor = (i) => (s.phase === "play" && i >= 0 && actorOf(s.turn) === i ? legalOf(s.turn) : []);

		function playProblem(a, me) {
			if (a.play === undefined) return "play a card";
			const t = s.turn;
			if (actorOf(t) !== me) return me === s.dummy ? "the declarer plays the dummy" : "not your turn";
			const id = a.play;
			if (!s.hands[t].includes(id)) {
				if (t === s.dummy && s.hands[me].includes(id)) return "play from the dummy";
				if (t !== s.dummy && me === s.declarer && s.hands[s.dummy].includes(id)) return "play from your own hand";
				return "that card is not in the hand";
			}
			if (!legalOf(t).includes(id)) return "follow suit";
			return null;
		}

		function play(id) {
			const t = s.turn;
			s.hands[t].splice(s.hands[t].indexOf(id), 1);
			if (!s.trick.length) s.ledBy[t].push(suitOf(id));
			else if (suitOf(id) !== led() && s.voids && !s.voids[t].includes(led())) s.voids[t].push(led());
			s.trick.push({ seat: t, card: id });
			s.played.push(id);
			if (!s.exposed) s.exposed = true; // the opening lead is down: so is the dummy
			event({ kind: "play", seat: t, card: id, by: actorOf(t) });
			if (s.trick.length === 4) endTrick();
			else s.turn = next(t);
		}

		function endTrick() {
			const w = trickWinner(s.trick, trumpSuit());
			s.tricks[sideOf(w)]++;
			s.trickNo++;
			s.lastTrick = { cards: s.trick.map((p) => ({ ...p })), winner: w, n: s.trickNo };
			s.trick = [];
			s.turn = w;
			event({ kind: "trick", seat: w, trick: s.trickNo });
			if (s.trickNo === 13) endDeal();
		}

		function endDeal() {
			const c = s.contract;
			const side = sideOf(s.declarer);
			const k = inRound();
			const v = vul();
			const r = dealPoints({ level: c.level, strain: c.strain, doubled: c.doubled, vul: v[side], tricks: s.tricks[side], carried: s.partials[side], last: k === DEALS - 1 });
			const to = r.made ? side : 1 - side;
			const points = [0, 0];
			points[to] = r.points;
			s.score[to] += r.points;
			if (r.made) {
				if (r.isGame) s.partials = [0, 0];
				else s.partials[side] = r.carried;
			}
			s.outcome = { ...r, contract: { ...c }, side, to, tricks: s.tricks[side], vul: [...v], points };
			s.history.push({ deal: s.deal + 1, round: Math.floor(s.deal / DEALS) + 1, inRound: k + 1, dealer: s.dealer, vul: [...v], contract: { ...c }, declarer: s.declarer, tricks: s.tricks[side], made: r.made, result: r.made ? r.over : -r.under, points });
			event({ kind: "result", seat: s.declarer, made: r.made, tricks: s.tricks[side], points: r.points });
			s.deal++;
			if (s.deal % DEALS === 0) s.partials = [0, 0]; // a Chicago is over: the next starts clear
			s.phase = s.deal >= s.house.rounds * DEALS ? "over" : "deal-over";
			s.turn = -1;
		}

		/** One move by seat `me`: nothing when allowed, else the reason. */
		function move(a, me) {
			if (s.phase === "auction") {
				const why = callProblem(a, me);
				if (why) return why;
				call(a, me);
				return;
			}
			if (s.phase !== "play") return "not now";
			const why = playProblem(a, me);
			if (why) return why;
			play(a.play);
		}

		// ------------------------------------------------------------ the bots: the auction

		const isBid = (x) => x.call === "bid";
		/** The bids seat `i` has made, in order, each with its place k in the auction. */
		const bidsBy = (i) => s.auction.map((x, k) => ({ ...x, k })).filter((x) => x.seat === i && isBid(x));
		const actsBy = (i) => s.auction.filter((x) => x.seat === i && x.call !== "pass");
		/** The first bid of the auction, or null. */
		const opening = () => {
			const k = s.auction.findIndex(isBid);
			return k < 0 ? null : { ...s.auction[k], k };
		};

		/**
		 * What seat `p`'s calls have shown, as `p`'s partner reads them: `pts`
		 * (a central estimate of their high-card points), `len` (at least this
		 * many in each suit) and `bal`. `forcing`: their last call asks partner
		 * to bid. Read by role: the opener, the responder, or a defender (who
		 * overcalls or doubles, and their partner who advances).
		 */
		function shown(p) {
			const info = { pts: 0, len: [0, 0, 0, 0], bal: false, forcing: false, passedFirst: false };
			const open = opening();
			const pp = partnerOf(p);
			const atLeast = (q, n) => {
				if (q >= 0) info.len[q] = Math.max(info.len[q], n);
			};
			const raise = (n) => (info.pts = Math.max(info.pts, n));
			let acted = false;
			for (let k = 0; k < s.auction.length; k++) {
				const x = s.auction[k];
				if (x.seat !== p) continue;
				info.forcing = false;
				if (x.call === "pass") {
					if (!acted && (!open || open.k > k)) info.passedFirst = true;
					continue;
				}
				const before = s.auction.slice(0, k);
				const bidsBefore = before.filter(isBid);
				const partnerBids = before.filter((y) => y.seat === pp && isBid(y));
				const partnerActed = before.some((y) => y.seat === pp && y.call !== "pass");
				const myBids = before.filter((y) => y.seat === p && isBid(y));
				const firstAct = !acted;
				acted = true;
				if (x.call === "double" || x.call === "redouble") {
					const tgt = bidsBefore[bidsBefore.length - 1];
					if (x.call === "double" && firstAct && !partnerActed && tgt.level <= 2 && tgt.strain !== "nt" && sideOf(open.seat) !== sideOf(p)) {
						// A takeout double: values, and three or more in each suit they have not bid.
						raise(13);
						const theirs = new Set(before.filter((y) => isBid(y) && sideOf(y.seat) !== sideOf(p)).map((y) => y.strain));
						for (let q = 0; q < 4; q++) if (!theirs.has(SUITS[q])) atLeast(q, 3);
						info.forcing = true;
					} else raise(11);
					continue;
				}
				const q = SUITS.indexOf(x.strain);
				const prev = bidsBefore[bidsBefore.length - 1];
				const jump = Math.max(0, prev ? x.level - minLevel(prev, x.strain) : x.level - 1);
				const partners = partnerBids.some((y) => y.strain === x.strain) && x.strain !== "nt";
				const own = myBids.some((y) => y.strain === x.strain);
				const role = open.seat === p ? "opener" : open.seat === pp ? "responder" : "defender";
				if (!bidsBefore.length) {
					// The opening.
					if (x.strain === "nt") Object.assign(info, { pts: x.level === 1 ? 16 : x.level === 2 ? 20.5 : 25, bal: true });
					else if (x.level === 2 && x.strain === "clubs") Object.assign(info, { pts: 23, forcing: true });
					else if (x.level === 1) {
						info.pts = 14;
						atLeast(q, q >= 2 ? 5 : q === 1 ? 4 : 3);
					} else {
						info.pts = 9;
						atLeast(q, 6);
					}
				} else if (role === "opener") {
					const o = myBids[0];
					if (o.strain === "nt" && o.level === 1 && partnerBids[0]?.level === 2 && partnerBids[0].strain === "clubs" && myBids.length === 1) {
						if (x.level === 2 && x.strain !== "diamonds") atLeast(q, 4); // the answer to Stayman
					} else if (o.strain === "nt" || (o.strain === "clubs" && o.level === 2)) {
						if (x.strain === "nt") info.bal = true;
						else atLeast(q, partners ? 3 : 5);
					} else if (partners) {
						// Raises count support points; the estimate is of high cards.
						atLeast(q, 4);
						raise([13, 15.5, 17.5][Math.min(2, jump)]);
					} else if (own) {
						atLeast(q, 6);
						if (jump) raise(17);
					} else if (x.strain === "nt") {
						info.bal = true;
						raise(x.level === 1 ? 13 : jump ? 18.5 : x.level === 2 ? 13 : 16);
					} else {
						atLeast(q, 4);
						const reverse = myBids.length === 1 && q > SUITS.indexOf(o.strain) && x.level === 2;
						if (jump) raise(19);
						else if (reverse) raise(17);
					}
				} else if (role === "responder") {
					const o = partnerBids[0];
					const first = !myBids.length;
					if (o.strain === "nt" && o.level === 1 && first) {
						if (x.level === 2 && x.strain === "clubs") Object.assign(info, { pts: 9, forcing: true }); // Stayman
						else if (x.strain === "nt") Object.assign(info, { pts: x.level === 2 ? 8.5 : x.level === 3 ? 12 : 17, bal: true });
						else if (x.level === 2) Object.assign(info, { pts: 3 }, { len: lenWith(info.len, q, 5) });
						else if (x.level === 3) Object.assign(info, { pts: 11, forcing: q >= 2 }, { len: lenWith(info.len, q, 5) });
						else Object.assign(info, { pts: x.level >= 6 ? 17 : 10 }, { len: lenWith(info.len, q, 6) });
					} else if (o.strain === "nt" && o.level === 2 && first) {
						if (x.strain === "nt") raise(x.level >= 6 ? 13 : 7);
						else {
							raise(6);
							atLeast(q, 6);
						}
					} else if (o.strain === "clubs" && o.level === 2 && first) {
						raise(x.strain === "diamonds" && x.level === 2 ? 3 : 8);
						if (!(x.strain === "diamonds" && x.level === 2)) atLeast(q, 5);
					} else if (first) {
						if (partners) {
							atLeast(q, q >= 2 ? 3 : 4);
							raise([7.5, 10.5, 12][Math.min(2, jump)]);
						} else if (x.strain === "nt") {
							info.bal = true;
							raise(x.level === 1 ? 8 : x.level === 2 ? 13 : x.level === 3 ? 16.5 : 19);
						} else {
							atLeast(q, x.level === 2 && q === 2 && o.strain === "spades" ? 5 : 4);
							raise(jump ? 17 : x.level === 1 ? 9 : 12);
							info.forcing = !info.passedFirst;
						}
					} else if (o.strain === "nt" && o.level === 1 && myBids[0].level === 2 && myBids[0].strain === "clubs" && myBids.length === 1) {
						// After Stayman's answer.
						if (x.strain === "nt") raise(x.level === 2 ? 8.5 : 12);
						else {
							atLeast(q, 4);
							raise(x.level === 3 ? 8.5 : 12);
						}
					} else if (partners) {
						atLeast(q, 3);
						if (jump && !(o.strain === "clubs" && o.level === 2)) raise(11); // after 2♣, the jump to game is the weak one
					} else if (own) {
						atLeast(q, 6);
						if (jump) raise(11);
					} else if (x.strain === "nt") {
						info.bal = true;
						raise(x.level === 2 ? 11 : 12);
					} else {
						atLeast(q, 4);
						raise(11);
						info.forcing = !info.passedFirst;
					}
				} else if (!partnerActed && firstAct) {
					// An overcall.
					if (x.strain === "nt") Object.assign(info, { pts: 16.5, bal: true });
					else {
						raise(x.level === 1 ? 11 : 13);
						atLeast(q, 5);
					}
				} else if (firstAct) {
					// Advancing partner's overcall or double.
					const doubled = !partnerBids.length;
					if (partners) {
						atLeast(q, 3);
						raise(Math.min(12, 8 + 2 * jump));
					} else if (x.strain === "nt") raise(doubled ? 8 : 10);
					else {
						atLeast(q, doubled ? 4 : 5);
						raise(doubled ? (jump ? 10 : 5) : 8);
					}
				} else if (x.strain !== "nt") atLeast(q, partners ? 3 : own ? 6 : 4);
			}
			if (!info.pts && !info.passedFirst && !acted) info.pts = open && sideOf(open.seat) === sideOf(p) ? 4 : 6; // has said nothing yet
			if (info.passedFirst && info.pts > 11) info.pts = 11;
			return info;
		}
		const lenWith = (len, q, n) => len.map((v, k) => (k === q ? Math.max(v, n) : v));
		/** The lowest level `strain` can be bid at over `high`. */
		const minLevel = (high, strain) => (STRAINS.indexOf(strain) > STRAINS.indexOf(high.strain) ? high.level : high.level + 1);
		/** The cheapest bid in `strain` now, or null. */
		function cheapest(strain) {
			const lo = minBid();
			if (!lo) return null;
			const level = STRAINS.indexOf(strain) >= STRAINS.indexOf(lo.strain) ? lo.level : lo.level + 1;
			return level <= 7 ? { level, strain } : null;
		}
		const B = (level, strain) => ({ bid: { level, strain } });
		const PASS = { pass: true };

		/** A bot's call for seat `i`: what it wants if that is legal, else a pass. */
		function botCall(i) {
			// What it wants; else where the side belongs (a response the
			// opponents bid past); else a pass, which is always allowed.
			for (const pick of [chooseCall, place]) {
				try {
					const a = pick(i);
					if (a && callProblem(a, i) == null) return a;
				} catch {}
			}
			return PASS;
		}

		function chooseCall(i) {
			const hand = s.hands[i];
			const open = opening();
			const p = partnerOf(i);
			const mine = actsBy(i);
			const partnerActs = actsBy(p);
			if (!open) return openingCall(hand);
			if (open.seat === p && !mine.length) return respond(i, open);
			if (open.seat === i && bidsBy(i).length === 1 && bidsBy(p).length === 1 && mine.length === 1) return rebid(i, open);
			// Easy bots do not know the competitive calls (overcalls, doubles, advancing them): they pass.
			const easy = levelOf(i) === "easy";
			if (sideOf(open.seat) !== sideOf(i) && !mine.length && !partnerActs.length) return easy ? PASS : enter(i);
			if (sideOf(open.seat) !== sideOf(i) && !mine.length && partnerActs.length) return easy ? PASS : advance(i);
			return place(i);
		}

		function openingCall(hand) {
			const h = hcp(hand);
			const l = lengths(hand);
			const bal = balanced(hand);
			if (h >= 22) return B(2, "clubs");
			if (bal && h >= 20 && h <= 21) return B(2, "nt");
			if (bal && h >= 15 && h <= 17) return B(1, "nt");
			if (h < 12) return PASS;
			if (l[3] >= 5 || l[2] >= 5) return B(1, l[3] >= l[2] ? "spades" : "hearts");
			if (l[1] > l[0] || (l[1] === l[0] && l[1] >= 4)) return B(1, "diamonds");
			return B(1, "clubs");
		}

		/** Partner opened; my first call. */
		function respond(i, open) {
			const hand = s.hands[i];
			const h = hcp(hand);
			const l = lengths(hand);
			const bal = balanced(hand);
			const high = lastBid();
			const interfered = high.seat !== open.seat;
			if (open.strain === "nt" && open.level === 1 && !interfered) {
				if (h >= 17) return l[3] >= 6 ? B(6, "spades") : l[2] >= 6 ? B(6, "hearts") : B(6, "nt");
				const M = l[3] >= l[2] ? 3 : 2;
				if (l[M] >= 6 && h >= 10) return B(4, SUITS[M]);
				if (l[M] >= 5 && h >= 10) return B(3, SUITS[M]);
				if ((l[2] === 4 || l[3] === 4) && h >= 8 && !(l.every((n) => n <= 4) && l.filter((n) => n === 3).length === 3)) return B(2, "clubs");
				if (h >= 10) return B(3, "nt");
				if (h >= 8) return B(2, "nt");
				const longest = [3, 2, 1].find((k) => l[k] >= 5);
				if (longest !== undefined) return B(2, SUITS[longest]);
				if (l[0] >= 6) return B(3, "clubs");
				return PASS;
			}
			if (open.strain === "nt" && open.level === 2 && !interfered) {
				if (h >= 13) return B(6, "nt");
				const M = l[3] >= l[2] ? 3 : 2;
				if (l[M] >= 6 && h >= 4) return B(4, SUITS[M]);
				return h >= 4 ? B(3, "nt") : PASS;
			}
			if (open.strain === "clubs" && open.level === 2 && !interfered) return B(2, "diamonds");
			if (open.level !== 1 || open.strain === "nt") return place(i);
			const X = open.strain;
			const q = SUITS.indexOf(X);
			const sp = supportPoints(hand, X);
			const major = q >= 2;
			if (h < 6 && sp < 6) return PASS;
			if (major && l[q] >= 3) {
				if (sp >= 19) return B(6, X);
				if (sp >= 13) return B(4, X);
				if (sp >= 11) return B(3, X);
				return B(2, X);
			}
			// A new suit at the one level: the longest five, else the cheapest four.
			const ones = [1, 2, 3].filter((k) => k > q && l[k] >= 4);
			if (ones.length && h >= 6) {
				const five = ones.filter((k) => l[k] >= 5).sort((a, b) => l[b] - l[a] || b - a);
				const pick = five.length ? five[0] : ones[0];
				if (!interfered || cheapest(SUITS[pick])?.level === 1) return B(1, SUITS[pick]);
			}
			if (!major && l[q] >= (q === 0 ? 5 : 4) && l[2] < 4 && l[3] < 4) {
				if (h >= 6 && h <= 10) return B(2, X);
				if (h >= 11 && h <= 12) return B(3, X);
			}
			if (h >= 11) {
				const twos = [0, 1, 2].filter((k) => k < q && l[k] >= (k === 2 ? 5 : 4)).sort((a, b) => l[b] - l[a] || b - a);
				if (twos.length && !(bal && h >= 13 && h <= 17 && twos.every((k) => l[k] < 5))) return B(2, SUITS[twos[0]]);
				if (bal || !twos.length) {
					if (h >= 19) return B(6, "nt");
					if (h >= 16) return B(3, "nt");
					return B(2, "nt");
				}
			}
			if (h >= 6 && h <= 10) return interfered ? (stopperIn(hand, high.strain) ? B(1, "nt") : PASS) : B(1, "nt");
			return place(i);
		}
		const stopperIn = (hand, strain) => strain === "nt" || stopper(hand, strain);

		/** I opened, partner answered; my second bid. */
		function rebid(i, open) {
			const hand = s.hands[i];
			const h = hcp(hand);
			const t = totalPoints(hand);
			const l = lengths(hand);
			const bal = balanced(hand);
			const resp = bidsBy(partnerOf(i))[0];
			const high = lastBid();
			if (high.seat !== resp.seat) return place(i); // they competed
			const X = open.strain;
			const q = SUITS.indexOf(X);
			const Y = resp.strain;
			const r = SUITS.indexOf(Y);
			if (X === "nt" && open.level === 1) {
				if (Y === "clubs" && resp.level === 2) return l[2] >= 4 ? B(2, "hearts") : l[3] >= 4 ? B(2, "spades") : B(2, "diamonds");
				if (Y === "nt" && resp.level === 2) return h >= 16 ? B(3, "nt") : PASS;
				if (resp.level === 3 && r >= 2) return l[r] >= 3 ? B(4, Y) : B(3, "nt");
				return place(i);
			}
			if (X === "clubs" && open.level === 2 && Y === "diamonds") {
				if (bal) return h >= 25 ? B(3, "nt") : B(2, "nt");
				const best = [3, 2, 1, 0].sort((a, b) => l[b] - l[a] || b - a)[0];
				return best >= 2 ? B(2, SUITS[best]) : B(3, SUITS[best]);
			}
			if (open.level !== 1 || X === "nt") return place(i);
			if (Y === X) {
				// Partner raised.
				const est = resp.level === 2 ? 8 : resp.level === 3 ? 11.5 : 13;
				if (resp.level >= 4) return t + est >= 33 ? B(6, X) : PASS;
				if (t + est >= 33) return B(6, q >= 2 ? X : "nt");
				if (t + est >= 25) return q >= 2 ? B(4, X) : B(3, "nt");
				if (resp.level === 2 && t + est >= 23) return B(3, X);
				return PASS;
			}
			if (Y === "nt") {
				if (resp.level === 1) {
					if (bal) return h >= 18 ? B(2, "nt") : PASS;
					if (l[q] >= 6) return q >= 2 && t >= 19 ? B(4, X) : t >= 16 ? B(3, X) : B(2, X);
					const lower = [0, 1, 2].filter((k) => k < q && l[k] >= 4);
					if (lower.length) return B(2, SUITS[lower[lower.length - 1]]);
					const higher = [1, 2, 3].filter((k) => k > q && l[k] >= 4);
					if (higher.length && h >= 17) return B(2, SUITS[higher[0]]);
					return PASS;
				}
				if (h + 13 >= 33) return B(6, "nt");
				if (q >= 2 && l[q] >= 6) return B(4, X);
				return resp.level === 2 ? B(3, "nt") : PASS;
			}
			const sp = supportPoints(hand, Y);
			if (resp.level === 1) {
				// A new suit at the one level: forcing.
				if (r >= 2 && l[r] >= 4) return sp >= 19 ? B(4, Y) : sp >= 16 ? B(3, Y) : B(2, Y);
				if (l[3] >= 4 && q < 3 && r < 3) return B(1, "spades");
				if (bal) return h >= 18 ? B(2, "nt") : B(1, "nt");
				if (l[q] >= 6) return t >= 19 && q >= 2 ? B(4, X) : t >= 16 ? B(3, X) : B(2, X);
				const lower = [0, 1, 2].filter((k) => k < q && k !== r && l[k] >= 4);
				if (lower.length) return B(2, SUITS[lower[lower.length - 1]]);
				const higher = [1, 2, 3].filter((k) => k > q && k !== r && l[k] >= 4);
				if (higher.length && h >= 17) return B(2, SUITS[higher[0]]);
				if (l[r] >= 4) return sp >= 16 ? B(3, Y) : B(2, Y);
				return l[q] >= 5 ? B(2, X) : B(1, "nt");
			}
			// A two-over-one: forcing.
			if (l[r] >= 4 || (r >= 2 && l[r] >= 3)) return r >= 2 && sp >= 15 ? B(4, Y) : B(3, Y);
			if (l[q] >= 6) return cheapest(X)?.level === 2 ? B(2, X) : B(3, X);
			if (bal) return h >= 15 ? B(3, "nt") : B(2, "nt");
			const other = [3, 2, 1, 0].filter((k) => k !== q && k !== r && l[k] >= 4 && cheapest(SUITS[k])?.level === 2);
			if (other.length) return B(2, SUITS[other[0]]);
			return cheapest(X)?.level === 2 ? B(2, X) : B(2, "nt");
		}

		/** The opponents opened; partner and I have said nothing. */
		function enter(i) {
			const hand = s.hands[i];
			const h = hcp(hand);
			const l = lengths(hand);
			const high = lastBid();
			if (sideOf(high.seat) === sideOf(i)) return PASS;
			const theirs = new Set(s.auction.filter((x) => isBid(x) && sideOf(x.seat) !== sideOf(i)).map((x) => x.strain));
			const pd = penaltyDouble(i);
			if (pd) return pd;
			if (high.level === 1 && high.strain !== "nt" && h >= 15 && h <= 18 && balanced(hand) && stopper(hand, high.strain) && cheapest("nt")?.level === 1) return B(1, "nt");
			// An overcall on a good suit.
			const suits = [3, 2, 1, 0].filter((k) => !theirs.has(SUITS[k]) && goodSuit(hand, SUITS[k])).sort((a, b) => l[b] - l[a] || b - a);
			for (const k of suits) {
				const c = cheapest(SUITS[k]);
				if (!c) continue;
				if (c.level === 1 && h >= 8 && h <= 17) return B(1, SUITS[k]);
				if (c.level === 2 && h >= 11 && h <= 17) return B(2, SUITS[k]);
				if (c.level === 3 && h >= 13 && h <= 17 && l[k] >= 6) return B(3, SUITS[k]);
			}
			// A takeout double: short in theirs, three or more in each other suit.
			if (canDouble(i) && high.level <= 2 && high.strain !== "nt" && h >= 12) {
				const short = [...theirs].every((x) => x === "nt" || l[SUITS.indexOf(x)] <= 2);
				const others = SUITS.filter((x) => !theirs.has(x)).every((x) => l[SUITS.indexOf(x)] >= 3);
				if (short && others) return { double: true };
			}
			return PASS;
		}

		/** Partner came in over their opening (or doubled); my first call. */
		function advance(i) {
			const hand = s.hands[i];
			const h = hcp(hand);
			const l = lengths(hand);
			const p = partnerOf(i);
			const high = lastBid();
			const theirs = new Set(s.auction.filter((x) => isBid(x) && sideOf(x.seat) !== sideOf(i)).map((x) => x.strain));
			const pLast = actsBy(p).at(-1);
			if (pLast.call === "double" && sideOf(high.seat) !== sideOf(i)) {
				if (!shown(p).forcing && lastAct() === pLast) return PASS; // a penalty double: leave it in
				const pd = penaltyDouble(i);
				if (pd) return pd;
				const free = lastAct() !== pLast; // they bid over the double: no longer forced
				if (free && h < 6) return PASS;
				const unbid = [3, 2, 1, 0].filter((k) => !theirs.has(SUITS[k])).sort((a, b) => l[b] - l[a] || b - a);
				const k = unbid[0];
				const c = cheapest(SUITS[k]);
				if (h >= 12 && k >= 2 && l[k] >= 4) return B(Math.max(4, c?.level ?? 4), SUITS[k]);
				if (h >= 12 && [...theirs].every((x) => stopperIn(hand, x))) return B(Math.max(3, cheapest("nt")?.level ?? 3), "nt");
				if (!c || (free && c.level >= 3 && h < 10)) return PASS;
				if (h >= 9 && c.level <= 2) return B(c.level + 1, SUITS[k]);
				return B(c.level, SUITS[k]);
			}
			if (pLast.call !== "bid") return place(i);
			const Y = pLast.strain;
			if (Y === "nt") return place(i);
			const r = SUITS.indexOf(Y);
			if (sideOf(high.seat) !== sideOf(i)) {
				const pd = penaltyDouble(i);
				if (pd) return pd;
			}
			if (l[r] >= 3) {
				const sp = supportPoints(hand, Y);
				const c = cheapest(Y);
				if (!c) return PASS;
				if (sp >= 13 && r >= 2) return B(Math.max(4, c.level), Y);
				if (sp >= 11) return B(Math.min(c.level + 1, 4), Y);
				if (sp >= 8) return B(c.level, Y);
				return PASS;
			}
			if (h >= 10 && [...theirs].every((x) => stopperIn(hand, x))) {
				const c = cheapest("nt");
				if (c && c.level <= (h >= 15 ? 3 : h >= 12 ? 2 : 1)) return B(h >= 15 ? 3 : c.level, "nt");
			}
			const own = [3, 2, 1, 0].filter((k) => k !== r && !theirs.has(SUITS[k]) && goodSuit(hand, SUITS[k]));
			if (own.length && h >= 8) {
				const c = cheapest(SUITS[own[0]]);
				if (c && c.level <= 2) return B(c.level, SUITS[own[0]]);
			}
			return PASS;
		}

		/**
		 * A plain penalty double of the opponents' last bid: our two hands hold
		 * the balance and I hold their trumps, or they bid too high.
		 */
		function penaltyDouble(i) {
			const high = lastBid();
			if (!high || sideOf(high.seat) === sideOf(i) || !canDouble(i)) return null;
			const hand = s.hands[i];
			const h = hcp(hand);
			const info = shown(partnerOf(i));
			const both = h + info.pts;
			const l = lengths(hand);
			if (high.strain === "nt") return high.level >= 2 && h >= 15 && both >= 24 ? { double: true } : null;
			const q = SUITS.indexOf(high.strain);
			const trumps = ofSuit(hand, high.strain);
			const honours = trumps.filter((c) => order(c) >= 9).length;
			if (high.level >= 2 && l[q] >= 5 && honours >= 2 && h >= 10) return { double: true };
			if (high.level >= 3 && l[q] >= 4 && honours >= 1 && both >= 25) return { double: true };
			return null;
		}

		/**
		 * Where should our side play, from my hand and what partner showed:
		 * { level, strain, both } — a part-score, game or slam by our points.
		 */
		function target(i) {
			const hand = s.hands[i];
			const l = lengths(hand);
			const info = shown(partnerOf(i));
			const fit = l.map((n, k) => n + info.len[k]);
			const majors = [3, 2].filter((k) => fit[k] >= 8).sort((a, b) => fit[b] - fit[a] || b - a);
			const minors = [1, 0].filter((k) => fit[k] >= 8).sort((a, b) => fit[b] - fit[a] || b - a);
			const bal = balanced(hand) || info.bal;
			let strain;
			if (majors.length) strain = SUITS[majors[0]];
			else if (minors.length && !bal) strain = SUITS[minors[0]];
			else if (bal || !minors.length) {
				const long6 = [3, 2, 1, 0].find((k) => l[k] >= 6 && !balanced(hand));
				strain = long6 !== undefined ? SUITS[long6] : "nt";
			} else strain = SUITS[minors[0]];
			const mine = strain === "nt" ? hcp(hand) : info.len[SUITS.indexOf(strain)] >= 3 ? supportPoints(hand, strain) : totalPoints(hand);
			const both = mine + info.pts;
			const k = SUITS.indexOf(strain);
			const fitN = k >= 0 ? fit[k] : 0;
			// Slams on high cards alone (33 for six, 37 for seven); games and part-scores on all the points.
			const honour = hcp(hand) + info.pts;
			let level;
			if (honour >= 37) level = 7;
			else if (honour >= 33) level = 6;
			else if (strain === "nt") level = both >= 25 ? 3 : both >= 23 ? 2 : 1;
			else if (k >= 2) level = both >= 25 ? 4 : both >= 23 || (fitN >= 9 && both >= 20) ? 3 : 2;
			else if (both >= 29) level = 5;
			else if (both >= 25) [strain, level] = ["nt", 3];
			else level = both >= 23 || (fitN >= 9 && both >= 20) ? 3 : 2;
			if (level >= 6 && strain !== "nt" && fitN < 8) strain = "nt"; // no slam in a suit without a fit
			return { level, strain, both };
		}

		/** Every later call: bid on to where our side belongs, or pass. */
		function place(i) {
			const hand = s.hands[i];
			const p = partnerOf(i);
			const high = lastBid();
			const info = shown(p);
			const act = lastAct();
			const ours = high && sideOf(high.seat) === sideOf(i);
			const tg = target(i);
			const tRank = bidRank(tg.level, tg.strain);
			const hRank = high ? bidRank(high.level, high.strain) : -1;
			const gameLevel = (x) => (x === "nt" ? 3 : SUITS.indexOf(x) >= 2 ? 4 : 5);
			if (ours) {
				if (act.call === "double" && sideOf(act.seat) !== sideOf(i) && tg.both >= 26 && high.level <= 3) return { redouble: true };
				// Partner's new suit asks for a bid, unless the opponents have bid since.
				const forced = high.seat === p && act.seat === p && info.forcing;
				if (high.level >= gameLevel(high.strain) && tg.level < 6) return PASS;
				if (high.level >= 6) return PASS;
				if (tRank > hRank) {
					if (tg.level >= 6 || tg.level >= gameLevel(tg.strain)) return B(tg.level, tg.strain);
					// A part-score: stay in partner's strain when we fit or it is NT.
					const st = high.strain;
					if (!forced && st === tg.strain) return tg.level > high.level ? B(tg.level, tg.strain) : PASS;
					if (!forced && high.seat === p && (st === "nt" ? balanced(hand) : lengths(hand)[SUITS.indexOf(st)] >= 2)) return PASS;
					const c = cheapest(tg.strain);
					if (c && c.level <= tg.level) return B(c.level, tg.strain);
				}
				if (forced) {
					const c = forcedBid(i);
					if (c) return c;
				}
				return PASS;
			}
			// They hold the contract (or nobody has bid: no opening of our own comes from here).
			if (!high) return PASS;
			const pd = penaltyDouble(i);
			if (pd) return pd;
			if (tRank > hRank) {
				const fits = tg.strain !== "nt" && lengths(hand)[SUITS.indexOf(tg.strain)] + info.len[SUITS.indexOf(tg.strain)] >= 8;
				const ownLong = tg.strain !== "nt" && goodSuit(hand, tg.strain);
				if (tg.level >= gameLevel(tg.strain) && (fits || tg.strain === "nt")) return B(tg.level, tg.strain);
				if (fits || ownLong || (tg.strain === "nt" && stopperIn(hand, high.strain) && tg.both >= 23)) {
					const c = cheapest(tg.strain);
					if (c && c.level <= tg.level) return B(c.level, tg.strain);
				}
			}
			return PASS;
		}

		/** Partner's bid asks me to bid: the cheapest sensible one. */
		function forcedBid(i) {
			const hand = s.hands[i];
			const l = lengths(hand);
			const p = partnerOf(i);
			const pBid = bidsBy(p).at(-1);
			const cands = [];
			if (pBid.strain !== "nt" && l[SUITS.indexOf(pBid.strain)] >= 3) cands.push(pBid.strain);
			for (const k of [3, 2, 1, 0]) if (l[k] >= 5) cands.push(SUITS[k]);
			cands.push("nt");
			if (pBid.strain !== "nt") cands.push(pBid.strain);
			for (const x of cands) {
				const c = cheapest(x);
				if (c && c.level <= 4) return B(c.level, x);
			}
			return null;
		}

		// ------------------------------------------------------------ the bots: the play

		/** The cards seat `i` can see that belong to its own side: its hand, and as declarer the dummy. */
		function oursSeen(t) {
			const a = [...s.hands[t]];
			if (s.exposed && (t === s.declarer || t === s.dummy)) a.push(...s.hands[partnerOf(t)]);
			return a;
		}
		/** Whether `c` is the highest card of its suit still out, for seat `t`'s eyes (cards held by its side count as its own). */
		function master(c, t) {
			const mine = new Set(oursSeen(t));
			const su = suitOf(c);
			for (let r = order(c) + 1; r < 13; r++) {
				const x = cardOf(su, RANKS[r]);
				if (!s.played.includes(x) && !mine.has(x)) return false;
			}
			return true;
		}
		const low = (list) => list.reduce((a, b) => (order(b) < order(a) ? b : a));
		const top = (list) => list.reduce((a, b) => (order(b) > order(a) ? b : a));
		/** How many of `suit` are neither played nor seen on seat `t`'s side (nor in the dummy, when it is down). */
		function outstanding(t, suit) {
			const seen = new Set([...oursSeen(t), ...s.played]);
			if (s.exposed) for (const c of s.hands[s.dummy]) seen.add(c);
			let n = 0;
			for (let r = 0; r < 13; r++) if (!seen.has(cardOf(suit, RANKS[r]))) n++;
			return n;
		}

		/** The rules of thumb: what a medium bot plays. */
		function mediumPlay() {
			const t = s.turn;
			const ok = legalOf(t);
			if (ok.length <= 1) return ok.length ? { play: ok[0] } : null;
			let c = null;
			try {
				c = s.trick.length ? follow(t, ok) : s.trickNo === 0 ? openingLead(t, ok) : sideOf(t) === sideOf(s.declarer) ? declarerLead(t, ok) : defenderLead(t, ok);
			} catch {
				c = null;
			}
			return { play: ok.includes(c) ? c : low(ok) };
		}

		/** A bot's play for the seat acting now, by its level. */
		function botPlay() {
			const me = actorOf(s.turn);
			const l = levelOf(me);
			const ok = legalOf(s.turn);
			if (ok.length <= 1) return ok.length ? { play: ok[0] } : null;
			if (l === "hard") return searchPlay(me);
			const pick = mediumPlay();
			if (l === "easy" && pick) {
				// A careless player: now and then the lowest card, whatever the situation asks.
				const r = rng((s.n * 2654435761 + me * 40503 + 7) >>> 0);
				if (r.next() < 0.22) return { play: low(ok) };
			}
			return pick;
		}

		/** A quick card for the rollouts: win cheaply when it helps, else the lowest; lead the top of the longest suit. */
		function fastPlay() {
			const t = s.turn;
			const ok = legalOf(t);
			if (ok.length === 1) return ok[0];
			const trump = trumpSuit();
			if (!s.trick.length) {
				let best = ok[0];
				let bl = -1;
				for (const x of SUITS) {
					const cs = ok.filter((c) => suitOf(c) === x);
					if (cs.length > bl && cs.length) {
						bl = cs.length;
						best = top(cs);
					}
				}
				return best;
			}
			const w = trickWinner(s.trick, trump);
			if (sideOf(w) === sideOf(t) && s.trick.length < 4) {
				// Partner winning: lowest, unless last... (always lowest)
				return low(ok.filter((c) => suitOf(c) !== trump).length ? ok.filter((c) => suitOf(c) !== trump) : ok);
			}
			const win = ok.filter((c) => trickWinner([...s.trick, { seat: t, card: c }], trump) === t);
			if (win.length) return low(win);
			const plain = ok.filter((c) => suitOf(c) !== trump);
			return low(plain.length ? plain : ok);
		}

		/**
		 * The hard bot's card: the medium bot's choice checked on deals of the
		 * hands it cannot see (the count in each, the suits shown void, and the
		 * points the auction showed), the hand played out by a quick rule, and
		 * kept unless another card does better by more than one standard error.
		 */
		function searchPlay(me) {
			const pick = mediumPlay();
			const t = s.turn;
			const ok = legalOf(t);
			const visible = new Set([me]);
			if (s.exposed) visible.add(s.dummy);
			if (me === s.declarer && s.exposed) visible.add(s.dummy);
			const hidden = [0, 1, 2, 3].filter((r) => !visible.has(r));
			const known = new Set(s.played);
			for (const r of visible) for (const c of s.hands[r]) known.add(c);
			const pool0 = [];
			for (let c = 0; c < 52; c++) if (!known.has(c)) pool0.push(c);
			const sizes = hidden.map((r) => s.hands[r].length);
			if (pool0.length !== sizes.reduce((a, b) => a + b, 0)) return pick;
			// What the auction showed: a seat that opened has points; one that passed with nothing bid before it has not.
			const first = s.auction.findIndex(isBid);
			const bounds = hidden.map((r) => {
				const k = s.auction.findIndex((x) => x.seat === r && x.call !== "pass");
				if (k >= 0 && k === first) return { min: 11, max: 40 };
				const pk = s.auction.findIndex((x) => x.seat === r && x.call === "pass");
				if (pk >= 0 && (first < 0 || pk < first)) return { min: 0, max: 12 };
				return { min: 0, max: 40 };
			});
			const remaining = (13 - s.trickNo) * 4 - s.trick.length;
			const n = Math.max(6, Math.min(24, Math.floor(BUDGET / (ok.length * remaining))));
			const r = rng((s.n * 2654435761 + me * 40503 + s.trickNo * 97) >>> 0);
			const real = s;
			const side = sideOf(me);
			const dside = sideOf(s.declarer);
			const got = ok.map(() => []);
			let worlds = 0;
			for (let w = 0; w < n; w++) {
				let hands = null;
				for (let tries = 0; tries < 24 && !hands; tries++) {
					const pool = [...pool0];
					for (let k = pool.length - 1; k > 0; k--) {
						const j = r.int(k + 1);
						[pool[k], pool[j]] = [pool[j], pool[k]];
					}
					const cap = sizes.slice();
					const got2 = hidden.map(() => []);
					let fit = true;
					for (const c of pool) {
						const want = hidden.map((_, q) => q).filter((q) => cap[q] > 0 && !(real.voids?.[hidden[q]] ?? []).includes(suitOf(c)));
						if (!want.length) {
							fit = false;
							break;
						}
						const q = want[r.int(want.length)];
						got2[q].push(c);
						cap[q]--;
					}
					if (!fit) continue;
					const okPts = got2.every((h, q) => {
						const p = hcp(h) + 0;
						return p >= bounds[q].min - (tries > 12 ? 99 : 0) && p <= bounds[q].max + (tries > 12 ? 99 : 0);
					});
					if (okPts) hands = got2;
				}
				if (!hands) continue;
				worlds++;
				const base = {
					phase: "play",
					house: { ...real.house },
					dealer: real.dealer,
					deal: real.deal,
					hand: real.hand,
					hands: [0, 1, 2, 3].map((q) => (hidden.includes(q) ? hands[hidden.indexOf(q)] : [...real.hands[q]])),
					contract: { ...real.contract },
					declarer: real.declarer,
					dummy: real.dummy,
					exposed: real.exposed,
					auction: real.auction,
					turn: real.turn,
					trick: real.trick.map((p) => ({ ...p })),
					trickNo: real.trickNo,
					tricks: [...real.tricks],
					played: [...real.played],
					ledBy: real.ledBy.map((a) => [...a]),
					voids: (real.voids ?? [[], [], [], []]).map((a) => [...a]),
					score: [0, 0],
					partials: [...real.partials],
					history: [],
					log: [],
					n: 0,
					last: null,
					outcome: null,
					seats: real.seats,
					level: real.level,
				};
				try {
					for (let k = 0; k < ok.length; k++) {
						s = { ...base, hands: base.hands.map((h) => [...h]), trick: base.trick.map((p) => ({ ...p })), tricks: [...base.tricks], played: [...base.played], ledBy: base.ledBy.map((a) => [...a]), voids: base.voids.map((a) => [...a]), partials: [...base.partials], score: [0, 0], history: [], log: [] };
						play(ok[k]);
						for (let g = 0; g < 60 && s.phase === "play"; g++) play(fastPlay());
						const margin = s.tricks[dside] - (s.contract.level + 6);
						const u = (margin >= 0 ? 2 : -2) + margin * 0.5;
						got[k].push(side === dside ? u : -u);
					}
				} finally {
					s = real;
				}
			}
			if (worlds < 2) return pick;
			const mean = (k) => got[k].reduce((a, b) => a + b, 0) / got[k].length;
			let bk = 0;
			for (let k = 1; k < ok.length; k++) if (mean(k) > mean(bk)) bk = k;
			const pk = ok.indexOf(pick?.play);
			if (pk < 0) return { play: ok[bk] };
			if (pk !== bk) {
				const d = got[bk].map((x, w) => x - got[pk][w]);
				const md = d.reduce((a, b) => a + b, 0) / d.length;
				const se = Math.sqrt(d.reduce((a, b) => a + (b - md) * (b - md), 0) / Math.max(1, d.length - 1) / d.length);
				if (md - Z * se > 0) return { play: ok[bk] };
			}
			return pick;
		}

		/** The card to lead from `cs` (one suit, high to low): top of a sequence, top of a doubleton, fourth best (or low) from an honour, else the top. */
		function leadFrom(cs) {
			if (cs.length === 1) return cs[0];
			if (order(cs[0]) >= 9 && order(cs[0]) - order(cs[1]) === 1) return cs[0];
			if (cs.length === 2) return cs[0];
			if (cs.some((c) => order(c) >= 9)) return cs.length >= 4 ? cs[3] : cs[cs.length - 1];
			return cs[0];
		}

		function openingLead(t, ok) {
			const hand = s.hands[t];
			const trump = trumpSuit();
			const p = partnerOf(t);
			const theirs = new Set(s.auction.filter((x) => isBid(x) && sideOf(x.seat) !== sideOf(t)).map((x) => x.strain));
			const partnerSuits = s.auction.filter((x) => isBid(x) && x.seat === p && x.strain !== "nt" && x.strain !== trump).map((x) => x.strain);
			for (const x of partnerSuits.reverse()) {
				const cs = ofSuit(hand, x);
				if (cs.length) return leadFrom(cs);
			}
			const sides = SUITS.filter((x) => x !== trump && hasSuit(t, x));
			if (!trump) {
				// Against NT: the longest suit, the strongest of equals, not one they bid.
				const best = sides.sort((a, b) => (theirs.has(a) ? 1 : 0) - (theirs.has(b) ? 1 : 0) || ofSuit(hand, b).length - ofSuit(hand, a).length || hcp(ofSuit(hand, b)) - hcp(ofSuit(hand, a)))[0];
				return best ? leadFrom(ofSuit(hand, best)) : low(ok);
			}
			let bestCard = null;
			let bestScore = -Infinity;
			for (const x of sides) {
				const cs = ofSuit(hand, x);
				const seq = cs.length >= 2 && order(cs[0]) >= 9 && order(cs[0]) - order(cs[1]) === 1;
				const aceAlone = rankOf(cs[0]) === "A" && !(cs.length >= 2 && rankOf(cs[1]) === "K");
				let score = 0;
				let card = leadFrom(cs);
				if (seq) score = 10 + order(cs[0]) / 10;
				else if (cs.length === 1 && hasSuit(t, trump)) score = 8;
				else if (aceAlone) score = -5;
				else if (cs.some((c) => order(c) >= 10)) score = 3;
				else score = 4;
				if (theirs.has(x)) score -= 4;
				if (aceAlone) card = cs[0];
				if (score > bestScore) [bestScore, bestCard] = [score, card];
			}
			return bestCard ?? low(ok);
		}

		function declarerLead(t, ok) {
			const trump = trumpSuit();
			const p = partnerOf(t);
			const mine = s.hands[t];
			const his = s.hands[p];
			const tr = (h) => (trump ? h.filter((c) => suitOf(c) === trump) : []);
			const oppTrumps = trump ? outstanding(t, trump) : 0;
			// Ruff a loser in the short trump hand.
			if (trump && tr(his).length && tr(his).length <= tr(mine).length) {
				for (const x of SUITS) {
					if (x === trump || hasSuit(p, x)) continue;
					const losers = ofSuit(mine, x).filter((c) => !master(c, t));
					if (losers.length) return low(losers);
				}
			}
			// Draw trumps while they have some and we have more.
			if (trump && oppTrumps > 0 && tr(mine).length + tr(his).length > oppTrumps) {
				const m = tr(mine).filter((c) => master(c, t));
				if (m.length) return top(m);
				if (tr(mine).length && tr(his).some((c) => master(c, t))) return low(tr(mine));
				if (tr(mine).length && tr(mine).length + tr(his).length >= 8) return low(tr(mine));
			}
			// Enough sure winners for the contract: take them, high from the short
			// hand first. Else set up the longest suit the two hands hold.
			const need = s.contract.level + 6 - s.tricks[sideOf(t)];
			const sides = SUITS.filter((x) => x !== trump);
			const sure = sides.reduce((n, x) => n + sureTricks(t, x), 0) + (trump ? sureTricks(t, trump) : 0);
			const lenIn = (h, x) => h.filter((c) => suitOf(c) === x).length;
			if (sure >= need || !sides.some((x) => outstanding(t, x) > 0)) {
				for (const x of sides) {
					const m = ofSuit(mine, x).filter((c) => master(c, t));
					if (m.length && (lenIn(mine, x) <= lenIn(his, x) || !ofSuit(his, x).some((c) => master(c, t)))) return top(m);
				}
				for (const x of sides) if (hasSuit(t, x) && ofSuit(his, x).some((c) => master(c, t))) return low(ofSuit(mine, x));
			}
			const long = sides.filter((x) => hasSuit(t, x) && outstanding(t, x) > 0).sort((a, b) => lenIn(mine, b) + lenIn(his, b) - (lenIn(mine, a) + lenIn(his, a)) || hcp(ofSuit(mine, b).concat(ofSuit(his, b))) - hcp(ofSuit(mine, a).concat(ofSuit(his, a))));
			for (const x of long) {
				const m = ofSuit(mine, x).filter((c) => master(c, t));
				if (m.length && lenIn(mine, x) <= lenIn(his, x)) return top(m); // high from the short hand
				return low(ofSuit(mine, x)); // toward partner's cards, or to drive out theirs
			}
			for (const x of sides) {
				const m = ofSuit(mine, x).filter((c) => master(c, t));
				if (m.length) return top(m);
			}
			// Else low from the longest side suit.
			const side = sides.filter((x) => hasSuit(t, x)).sort((a, b) => ofSuit(mine, b).length - ofSuit(mine, a).length);
			return side.length ? low(ofSuit(mine, side[0])) : low(ok);
		}

		/** The tricks seat `t`'s side takes in `suit` from the top, without losing the lead: its unbroken run of masters, no more than the longer hand holds. */
		function sureTricks(t, suit) {
			const ours = new Set(oursSeen(t));
			let run = 0;
			for (let r = 12; r >= 0; r--) {
				const c = cardOf(suit, RANKS[r]);
				if (ours.has(c)) run++;
				else if (!s.played.includes(c)) break;
			}
			const p = partnerOf(t);
			const mineN = s.hands[t].filter((c) => suitOf(c) === suit).length;
			const hisN = t === s.declarer || t === s.dummy ? s.hands[p].filter((c) => suitOf(c) === suit).length : 0;
			return Math.min(run, Math.max(mineN, hisN));
		}

		function defenderLead(t, ok) {
			const trump = trumpSuit();
			const p = partnerOf(t);
			const hand = s.hands[t];
			const dummy = s.hands[s.dummy];
			const dummyRuffs = (x) => trump && x !== trump && !dummy.some((c) => suitOf(c) === x) && dummy.some((c) => suitOf(c) === trump);
			// Cash a winner they cannot ruff.
			for (const x of SUITS) {
				if (x === trump || dummyRuffs(x)) continue;
				const m = ofSuit(hand, x).filter((c) => master(c, t));
				if (m.length && outstanding(t, x) + dummy.filter((c) => suitOf(c) === x).length > 0) return top(m);
			}
			// Return partner's suit.
			const pSuits = [...s.ledBy[p], ...s.auction.filter((x) => isBid(x) && x.seat === p && x.strain !== "nt").map((x) => x.strain)].filter((x) => x !== trump);
			for (const x of pSuits) {
				const cs = ofSuit(hand, x);
				if (cs.length) return cs.length <= 2 ? cs[0] : cs[cs.length - 1];
			}
			// Our long suit against NT; else a suit dummy cannot ruff.
			const side = SUITS.filter((x) => x !== trump && hasSuit(t, x) && !dummyRuffs(x)).sort((a, b) => ofSuit(hand, b).length - ofSuit(hand, a).length);
			if (side.length) return trump ? leadFrom(ofSuit(hand, side[0])) : low(ofSuit(hand, side[0]));
			return low(ok);
		}

		function follow(t, ok) {
			const trump = trumpSuit();
			const l = led();
			const w = trickWinner(s.trick, trump);
			const wCard = s.trick.find((x) => x.seat === w).card;
			const partnerWins = sideOf(w) === sideOf(t);
			const pos = s.trick.length; // 1 second hand, 2 third, 3 fourth
			const beats = (c) => trickWinner([...s.trick, { seat: t, card: c }], trump) === t;
			// Partner's card holds the trick: the last to play, or a card nobody left can beat in its suit.
			const safe = partnerWins && (pos === 3 || master(wCard, t));
			const following = hasSuit(t, l);
			if (following) {
				if (safe) return low(ok);
				if (partnerWins) {
					// Third hand high over partner's low card; a sure winner as cheaply as possible.
					const over = ok.filter((c) => order(c) > order(wCard) && suitOf(wCard) === l);
					const sure = over.filter((c) => master(c, t));
					return sure.length ? low(sure) : over.length ? top(over) : low(ok);
				}
				const win = ok.filter(beats);
				if (pos === 1) {
					// Second hand low; the declarer's side wins at once when its fourth hand cannot.
					if (sideOf(t) === sideOf(s.declarer) && s.exposed) {
						const fourth = s.hands[partnerOf(t)];
						const sureMine = win.filter((c) => master(c, t));
						const fourthCan = fourth.some((c) => suitOf(c) === l && order(c) > order(wCard)) || (trump && !fourth.some((c) => suitOf(c) === l) && fourth.some((c) => suitOf(c) === trump));
						if (sureMine.length && !fourthCan) return low(sureMine);
					}
					return low(ok);
				}
				if (!win.length) return low(ok);
				if (pos === 3) return low(win);
				// Third hand high: a sure winner as cheaply as possible, else the highest.
				const sure = win.filter((c) => master(c, t));
				return sure.length ? low(sure) : top(win);
			}
			// Cannot follow.
			const trumps = trump ? ok.filter((c) => suitOf(c) === trump) : [];
			const discard = () => {
				const pool = ok.filter((c) => suitOf(c) !== trump);
				const list = pool.length ? pool : ok;
				const plain = list.filter((c) => !master(c, t));
				const from = plain.length ? plain : list;
				// The lowest card, from the longest suit on a tie.
				return from.reduce((a, b) => (order(b) < order(a) || (order(b) === order(a) && ofSuit(s.hands[t], suitOf(b)).length > ofSuit(s.hands[t], suitOf(a)).length) ? b : a));
			};
			if (partnerWins) return discard(); // never trump partner's winner
			const winning = trumps.filter(beats);
			if (winning.length) return low(winning);
			return discard();
		}

		function botMove(i) {
			if (s.phase === "auction") return i === s.turn ? botCall(i) : null;
			if (s.phase === "play") return actorOf(s.turn) === i ? botPlay() : null;
			return null;
		}

		/** Seats that left are played for, and a bot left to act by its own move moves on (the platform asks once a turn). */
		function carryOn(mover) {
			for (let k = 0; k < 120 && playing(); k++) {
				const t = actorOf(s.turn);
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
				// Who starts (docs/sdk-v2.md): the dealer calls first, so `first`
				// deals; from an older shell, the deal moves on one seat from the
				// last match's first dealer.
				let dealer = ids.indexOf(first);
				if (dealer < 0 && s?.firstDealerId != null) {
					const prev = ids.indexOf(s.firstDealerId);
					dealer = ((prev >= 0 ? prev : 0) + 1) % Math.max(1, ids.length);
				}
				const sd = Math.abs(Math.floor(Number(seed) || 0));
				if (dealer < 0) dealer = sd % Math.max(1, ids.length);
				// The rules only the first time (above).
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
					level: Array.isArray(lv) ? [...lv] : lv,
					house: cleanHouse(saved),
					next: null, // the rules picked at the end for PLAY AGAIN (setNext)
					seats: ids,
					// A PERSON beside the host (`local`, docs/sdk-v2.md "People on the
					// host's phone") is a bot id the platform plays for them: not a bot here,
					// so carryOn never finishes their turn for them (Rummy's discard after a draw).
					bots: seats.map((p) => !!p.bot && !p.local),
					gone: ids.map(() => false),
					dealer,
					firstDealerId: ids[dealer] ?? null,
					deal: 0, // deals scored this match (a passed-out deal is not one)
					hand: 0, // deals dealt, passed-out ones too
					score: [0, 0],
					partials: [0, 0],
					history: [],
					hands: [[], [], [], []],
					auction: [],
					turn: -1,
					log: [],
					last: null,
					n: 0,
					rng: (sd ^ 0x0b51d6e) >>> 0,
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
						if (s.seats.length !== 4) return "bridge needs four players";
						newDeal();
						carryOn(-1);
					}
					return;
				}
				if (s.phase === "deal-over") {
					if (a.next === undefined) return "the deal is over";
					if (a.next !== s.hand) return "stale";
					// A passed-out deal is dealt again by the same dealer.
					if (!s.outcome?.passedOut) s.dealer = next(s.dealer);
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
				const auction = s.phase === "auction";
				const play = s.phase === "play";
				const shownDummy = s.dummy >= 0 && s.exposed;
				const actor = playing() && s.turn >= 0 ? actorOf(s.turn) : -1;
				const lo = auction ? minBid() : null;
				// The deal in hand, or the one just scored (the dealer moves on only with NEXT).
				const done = s.phase === "over" || (s.phase === "deal-over" && !s.outcome?.passedOut);
				const cur = Math.max(0, s.deal - (done ? 1 : 0));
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
					// Its number in the match, its Chicago, its place in that Chicago
					// (1 to 4) and who is vulnerable on it: [North–South, East–West].
					deal: cur + 1,
					round: Math.floor(cur / DEALS) + 1,
					inRound: (cur % DEALS) + 1,
					deals: s.house.rounds * DEALS,
					vul: vulOn(cur % DEALS),
					turn: s.turn,
					actor,
					cards: you >= 0 ? [...s.hands[you]] : [],
					counts: s.hands.map((h) => h.length),
					auction: s.auction.map((x) => ({ ...x })),
					contract: s.contract ? { ...s.contract } : null,
					declarer: s.declarer ?? -1,
					dummy: s.dummy ?? -1,
					// The dummy, face up for everyone once the opening lead is down.
					dummyCards: shownDummy ? [...s.hands[s.dummy]] : null,
					canCall: auction && you === s.turn,
					minBid: lo,
					canDouble: auction && you === s.turn && canDouble(you),
					canRedouble: auction && you === s.turn && canRedouble(you),
					// The cards this phone may play now, and from whose hand (its own, or the dummy's).
					legal: play ? legalFor(you) : [],
					playFrom: play && you >= 0 && actor === you ? s.turn : -1,
					trick: (s.trick ?? []).map((p) => ({ ...p })),
					lastTrick: s.lastTrick ? { ...s.lastTrick, cards: s.lastTrick.cards.map((p) => ({ ...p })) } : null,
					trickNo: s.trickNo ?? 0,
					tricks: s.tricks ? [...s.tricks] : [0, 0],
					score: [...s.score],
					partials: [...s.partials],
					outcome: s.outcome ? JSON.parse(JSON.stringify(s.outcome)) : null,
					history: s.history.map((h) => JSON.parse(JSON.stringify(h))),
					log: s.log.map((e) => ({ ...e })),
				};
			},

			turn: () => (playing() && s.turn >= 0 ? [s.seats[actorOf(s.turn)]] : []),

			bot: ({ seat }) => {
				const i = seatOf(seat);
				if (i < 0 || !playing() || actorOf(s.turn) !== i) return null;
				return botMove(i);
			},

			result() {
				if (s.phase !== "over") return null;
				const team = (side) => s.seats.filter((_, i) => sideOf(i) === side);
				const draw = s.score[0] === s.score[1];
				const w = s.score[0] > s.score[1] ? 0 : 1;
				return {
					kind: "teams",
					ranking: draw ? [[...s.seats]] : [team(w), team(1 - w)],
					scores: Object.fromEntries(s.seats.map((id, i) => [id, s.score[sideOf(i)]])),
					details: [
						{ label: "Deals played", value: s.history.length },
						{ label: "Contracts made", value: s.history.filter((h) => h.made).length },
						{ label: SIDE_NAMES[0], value: s.score[0] },
						{ label: SIDE_NAMES[1], value: s.score[1] },
						{ label: "Chicagos", value: s.house.rounds },
						{ label: "Vulnerability", value: s.house.vul === "never" ? "never" : "Chicago" },
					],
				};
			},

			/** The host chose SKIP TURN for someone away: their move is made for them, as a bot would. */
			skip() {
				if (!playing() || s.turn < 0) return false;
				const t = actorOf(s.turn);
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
			/** Not a rule: change the next game's rules once this one is over. Nothing when taken, else the reason. */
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

	globalThis.bridgeRules = {
		DEFAULT_HOUSE,
		cleanHouse,
		SUITS,
		STRAINS,
		SUIT_NAMES,
		SUIT_MARKS,
		RANKS,
		SEAT_NAMES,
		SEAT_MARKS,
		SIDE_NAMES,
		ROUNDS,
		VULS,
		DEALS,
		LEVELS,
		suitOf,
		rankOf,
		order,
		cardOf,
		nameOf,
		sideOf,
		bidRank,
		bidOf,
		bidName,
		trickWinner,
		contractPoints,
		penalty,
		scoreContract,
		dealPoints,
		vulnerable,
		hcp,
		lengths,
		balanced,
		game,
	};
})();
