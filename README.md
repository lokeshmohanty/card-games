# card-games

Card games for [the arcade](https://www.lokeshmohanty.in/games/), in a
repository of their own. It is registered exactly as anyone's repository
would be (`registry/lokeshmohanty/card-games.json` in
[lokeshmohanty/games](https://github.com/lokeshmohanty/games)), like its
sibling [lokeshmohanty/web-games](https://github.com/lokeshmohanty/web-games).

| Game | Folder | Players | What it is |
|---|---|---|---|
| Guess What | [`guess-what/`](guess-what) | 2–8 | A picture clue party game: everyone sees the picture but the guesser, who picks it from nine. Across phones (clues out loud or typed), or on one phone with people sharing it. 343 pictures in six categories (Emoji 11 or older, so Android 9 draws them), none repeated until all are seen |
| 29 | [`twenty-nine/`](twenty-nine) | 4 | The traditional Indian trick-taking game: two partnerships, bids 16–28, a hidden trump shown on demand, J 3 · 9 2 · A 1 · 10 1; the pair rule and the seventh card as options |
| Bridge | [`bridge/`](bridge) | 4 | Contract bridge scored as Chicago: two partnerships, an auction from 1♣ to 7NT with doubles and redoubles, the dummy face up and played by the declarer, four deals with the vulnerability changing and part-scores carried towards game; 1, 2 or 3 Chicagos, or never vulnerable |
| Rummy | [`rummy/`](rummy) | 2–6 | Indian Rummy, 13 cards: two packs and four jokers, a cut card's rank wild, sequences and sets, declare with two sequences (one pure); drops 20/40, a wrong show 80. Pool 101 or 201, or one deal; printed jokers wild or only the cut joker. Drag to arrange, draw, discard and declare |

Every game is multiplayer: alone, bots fill the other seats (they bid, play,
give clues and guess). At the quick table a bot seat can instead be a PERSON
beside you, on your phone: in 29, Bridge and Rummy (`"sameDevice": "private"`)
the arcade passes the phone behind a cover, so each person sees only their
own hand (the bidder's hidden trump stays theirs; a person can declare at
Bridge and play the dummy, which is face up for everyone as usual); Guess
What plays them as a one-phone game. All of them are SDK v2 **managed** games
([docs/sdk-v2.md](https://github.com/lokeshmohanty/games/blob/main/docs/sdk-v2.md)):
the rules (`init / apply / view / turn / bot / result / snapshot / restore`)
run on the host, and each phone sees only its own view — its own hand, the
trump only once it is shown, the picture only if it is not guessing.

Each folder is one game:

```
game.json          the manifest (id, name, kind, seats, licence, "sdk": 2…)
index.html         the entry page — only the game's own scripts
<game>-rules.js    the rules and the bots: no document, no platform
<game>.js          the page: arcade.managed(rules) and the table
RULES.md           how to play, shown by the arcade on a first open and behind "?"
preview.gif        the portal card
test-<game>.mjs    rules tests (not served)
```

Guess What's pictures are in `guess-what/guess-what-pictures.js`: emoji,
each with its names and three clues for the bots. Add more there.

## Play one from your machine

```sh
curl -fsSLO https://www.lokeshmohanty.in/games/sdk/dev-server.mjs
node dev-server.mjs
```

and open the link it prints for a game: the live arcade loads it from this
folder. Edit, reload. **PLAY A BOT** to play alone; **INVITE A FRIEND** and
open the invite in a second tab to play yourself.

## Picking cards up

The card games share one thing, the drag layer, `shared/cards.js`: pick a
card up and it lifts under the finger, the hand slides apart to make room,
and it drops onto the trick or the pile, or springs back; the stock and the
discard pile can be dragged into the hand; Rummy's hand is groups. It also
deals, flies other players' cards in from their seats (face down, turned up
on the way) and sweeps a trick to its taker; flies a card someone draws or
lays aside from where it was to their seat (`depart`); and shows each view
once the last one's cards have landed (`paced`), so every move another
player or a quick bot makes is seen happening, in order. `debug().motions`
lists what was set moving, for tests. Each game draws its own cards and hands the elements over (29,
Bridge and Rummy use it; a tap still plays everywhere). The arcade
copies only a game's own folder, so each carries a checked-in copy,
`cards.js`, written by `node shared/sync.mjs` — edit `shared/cards.js`,
never a copy, then run it.

## Test

The rules tests need nothing but Node, and so does the check that every
game's `cards.js` is still `shared/cards.js`:

```sh
node shared/sync.mjs --check && for t in */test-*.mjs; do node "$t" || exit 1; done
```

And the arcade's own check, with a browser, from a checkout of
`lokeshmohanty/games`:

```sh
just validate-game ../card-games/twenty-nine  # or every folder at once
```

## Ideas for later

Suggested, not built: Bluff, Kachuful (Judgement), Hearts.

## Shipping a change

Commit and push here, then open a pull request on `lokeshmohanty/games`
bumping `"commit"` in `registry/lokeshmohanty/card-games.json` to the new
sha. The workflow is the same for anyone: see
[CONTRIBUTING.md](https://github.com/lokeshmohanty/games/blob/main/CONTRIBUTING.md).

MIT licensed.
