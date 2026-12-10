# Rummy

Indian Rummy with 13 cards. Two to six players; bots fill empty seats. Make your hand into sequences and sets, then declare.

## The cards
- Two packs and four printed jokers: 108 cards (104 with only the cut joker wild, below).
- **The deal.** Everyone gets 13 cards. One card is turned up to start the discard pile; the rest are the stock.
- **The wild joker.** One more card is cut and laid face up under the stock (it is the stock's last card). Every card of its rank, in any suit, is wild for the deal, and so are the printed jokers. If the cut card is a printed joker, aces are wild.
- **Values.** A, K, Q and J count 10; number cards their number; jokers 0.

## A turn
- **Draw** one card: the top of the stock, or the top of the discard pile. A joker on the pile (printed, or of the wild rank) can't be taken.
- **Discard** one card onto the pile.
- When the stock runs out, the pile (all but its top card) is shuffled into a new stock.

## Melds
- **Sequence:** three or more cards of one suit in a row. The ace goes low (A-2-3) or high (Q-K-A), never round the corner (K-A-2).
- **Pure sequence:** a sequence with no joker standing in. A wild card in its own place counts as itself, so 4♥ 5♥ 6♥ is pure even when fives are wild.
- **Set:** three or four cards of one rank, all in different suits (two 7♥ can't be in one set).
- A joker can stand in for any card in a sequence or a set, but a pure sequence has none.

## Declaring
- On your turn, after drawing, tap **DECLARE**: lay your 13 cards in groups and discard the 14th to finish.
- A declaration needs **every card in a meld**, **at least two sequences**, and **at least one of them pure**.
- **A wrong declaration** costs 80 points. Your hand is dead for the deal and the others play on. With one player left, they win the deal.

## Dropping
- On your turn, before you draw, you may **DROP** out of the deal: 20 points if you have not drawn yet this deal, 40 after that (a middle drop).
- With one player left, they win the deal.

## The count
When someone declares, they score 0. Everyone else still in the deal counts the cards not in melds, arranged for them as well as their cards allow:
- **No pure sequence:** every card counts.
- **A pure sequence but no second sequence:** only pure sequences are left out.
- **A pure sequence and a second sequence:** every meld is left out.

Nobody counts more than 80 in one deal.

## The game
The host picks before the first game:
- **Pool 101** (to begin with): the counts add up deal after deal. Reach 101 and you are out. The last player left wins.
- **One deal:** the lowest count wins.

And, under **More options**:
- **Pool to:** **101** (to begin with) or **201**. Out at 201 instead of 101; drops (20, 40) and a wrong declaration (80) cost the same.
- **Wild:** **printed jokers and the cut joker** (to begin with), or **the cut joker only**. With the cut joker only, the printed jokers are taken out of the deck: two packs, 104 cards, so every wild card is of the cut card's rank (and the cut card can never be a printed joker). (The rule books we checked, pagat.com and Wikipedia, don't cover this variant; taking the printed jokers out, rather than leaving them in as dead cards, is our choice: it is the plain two-pack game.)

**PLAY AGAIN** keeps the rules. At the end, **CHANGE** on the host's screen picks them for the next game. Playing alone against bots, the game starts straight away with the rules you last played. The deal moves on one seat each deal.

## Example
Fives are wild. Asha holds A♥ 2♥ 3♥ (pure), 6♠ 7♠ 5♣ (the 5♣ stands in for the 8♠), 9♦ 9♣ 9♠, and Q♦ Q♣ Q♥ and the K♠. She draws the Q♠, which makes four queens, discards the K♠ and declares: two sequences, one pure, and every card in a meld. Ben holds 10-J-Q♣ (pure) and a set of kings, but no second sequence, so his kings count along with the rest of his cards.

## Controls
- Playing with someone beside you on one phone: pass it when the screen says **Pass to …**, and let them tap **TAP WHEN READY** with nobody else looking. Each of you sees only your own cards.
- **Draw:** drag a card from the stock or the pile into your hand, to where it should go; or tap the stock or the pile.
- **Arrange:** drag cards within a group, from one group to another, or onto **+** to start a new group. Or tap a card and use **◀ ▶** (the arrow keys work too) and **NEW GROUP**. Each group is labelled: *pure seq*, *seq*, *set*, or — when it is no meld. **SORT** lays your hand in its best melds.
- **Discard:** drag a card onto the pile, or tap it, then **DISCARD** (or tap the pile).
- **Declare:** drag your finishing card onto **FINISH**, or tap it, then **DECLARE**. FINISH and DECLARE light up when your groups and one loose card make a declaration. A declaration that would be wrong asks first, since it costs 80.
- **DROP** shows its cost on your turn before you draw; tap it twice to drop.
- After a deal everyone's hand is shown: melds, the cards that counted, and the totals. **NEXT DEAL** moves on, or the table moves on by itself after 15 seconds.
