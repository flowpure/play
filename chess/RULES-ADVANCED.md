# Advanced mode — rules spec (draft 1)

Classic mode stays exactly as it is (Stockfish, Elo slider). Advanced mode is an optional switch.
Everything below applies to Advanced mode only. **Phase 1** = launch. **Phase 2** = secrets and the rest, marked ⟂.
Items marked **OPEN** still need a decision.

---

## 1. Language

| Term | Meaning |
|---|---|
| **Turn** | One player's action. Every action below costs exactly one turn unless it says **free**. |
| **Round** | Both players' turns. |
| **Card** | Drawn at random. Playing a card on one of your pieces gives it a **Class**. Costs a turn. |
| **Class** | What a piece has become (e.g. Unicorn). Permanent until the piece dies. One class per piece. |
| **Ability** | An action a class can take. Costs a turn. **Once** = once per game for that piece. |
| **Passive** | Always on. Free. |
| **Status** | A condition on a piece (Innocent, Blessed, Enchanted, Married, Irredeemable, Crowned…). Statuses can stack. |
| **Royal** | The piece carrying the **Crown**. If the royal piece is checkmated, the game is lost. At the start, the King is royal. |
| **Innocent** | No class and no captures yet. Every resurrected or promoted piece starts innocent. |
| **Irredeemable** | Captured 2+ pieces (Undead captures don't count) or has no soul. Cannot be sacrificed or resurrected. |
| **Dead** | Captured. Goes to its owner's **Graveyard** (DE: Friedhof), shown at the corner sticker. Loses class and statuses; can be resurrected. |
| **Vortex** | Where irredeemable pieces go when captured. Nothing returns from the Vortex. |
| **Trophy** | An enemy piece you captured. Trophies pay for resurrections. |
| **Sacrifice** | Spend trophies to pay a resurrection. A sacrificed trophy loses its soul forever and goes to the Vortex. Value: pawn 1, knight 3, bishop 3, rook 5, queen 9 (Unicorn: 3 + 3 = 6). |
| **Resurrect** | Bring your own dead pieces back by sacrificing trophies worth at least their total value (e.g. a sacrificed Unicorn, 6, pays for a rook, or for two knights or bishops). Leftover value is lost. Resurrected pieces are innocent and placed by the player (see §3 Placement). Anyone can resurrect: it is an action (costs a turn) for any player with enough trophies. Cleric and Tomb are cheaper special cases. |
| **Effect** | Anything that changes a piece without capturing it (marriage, potion, spell…). **Enchanted** pieces ignore effects. |
| **Ballistics** | Captures without moving onto the square (the Archess arrow). |
| **Strike** | An attack that would capture. Normally 1 strike kills; **Blessed** pieces need 2. |

## 2. Turn structure

1. Each turn you do **one** of: move a piece · play a card · use an ability.
2. Free actions (Joker's move) can be added to that, once per turn.
3. No action may leave your own royal piece in check.
4. No ability may capture a royal piece. Only a normal checkmate ends the game.
5. Triggers resolve immediately, in this order: captures → deaths → marriages → statuses.

## 3. Global rules

- **Placement** (every resurrection): the player picks the square, so it is always visible where a piece appears.
  - **Resurrection with trophies**: any free square on your own back rank (pawns: your second rank). *Only usable if that rank has a free square.*
  - **Cleric**: any free square adjacent to the Cleric. *Only usable if the Cleric has a free adjacent square.*
  - **Tomb**: any free square adjacent to the Rook. *Only usable if the Rook has a free adjacent square.*
  - Always: a pawn can never be placed on the first or last rank, and no placement may leave your own royal piece in check. A placed piece may give check.
- **Homecalling** (Emperor only): every piece returns to its **home square**, the square it started the game on. A promoted piece uses its pawn's home square, a resurrected piece its original one, a Captive the one it started on. Every piece has exactly one home square, so there are never conflicts.
- **Promotion**: free choice of piece as in classic chess. The pawn is gone (its class and kills with it); the new piece is innocent.
- **Material counter**: classes don't change a piece's value. Exceptions: the royal piece isn't counted; a piece that cannot capture (Joker, Fortress) counts 0; Blessed pieces count normally.
- **Draws**: repetition compares board and statuses; the Emperor's homecalling and every resurrection reset the 50-move counter.
- **10× streak (easter egg)**: once per game, a 10-capture streak lets you pull one non-royal enemy piece of your choice into the Vortex. This is the only gameplay effect of combos; everything else about combos stays visual.

## 4. Cards (Phase 1 set)

Shuffled at random for each player, drawn fresh every match. Start with 3. Hands are **open**: both players see both hands (no secrets in phase 1).
- **Drawing**: you draw 1 card whenever you lose a piece (pawns don't count). Trades stay even: both sides draw.
- **Hand limit**: 4. A card drawn into a full hand is discarded.
- **Swap**: discard one card and draw a new one. Costs your turn. Keeps unplayable cards (e.g. a Savior with no Captive on the board) from clogging your hand.
- **Quiet games**: after 8 rounds without a capture, both players draw 1 card.

### King
- **Kingmaker** (once): give the Crown to an adjacent piece of yours. That piece becomes royal; the former King keeps moving like a king but is no longer royal. Allowed while in check, if the new royal piece is not in check.
- **Emperor** (once each, choose one):
  - **Homecalling**: every piece on the board, both colours, returns to its home square (§3). Promotions and classes remain.
  - **Recall**: on your turn directly after the enemy's Homecalling, undo it (the board returns to before it).

### Queen
- **Archess** (once): ballistics. Shoots the first enemy piece in any straight or diagonal line from the queen, any range. Cannot hit a royal piece. Blocked by the first piece in line, of either colour. A hit is a full capture: it counts for combos, trophies and kills.
- **Empress**: the queen hands her movement to a **Joker**: she names one of your innocent pieces, and from then on moves and captures like a king herself.
  - **Joker**: cannot capture, cannot be royal, cannot become irredeemable. Moves like a queen as a **free** action once per turn, in addition to your normal turn. Blocks lines like any piece. If the Queen dies, the Joker becomes the **Bastard**: irredeemable, keeps queen movement but as its normal move (no longer free), still cannot capture. Look: the Joker's blue & pink hat turns light and dark grey with a red underline. The Joker is cannon fodder and chaos: it blocks, distracts, and soaks up attacks.

### Bishop
- **Cleric** (once): resurrect one of your dead pieces of a type the enemy has also lost, onto a free square adjacent to the Cleric. Arrives innocent. *Only usable if the Cleric has a free adjacent square and the enemy has lost a piece of that type.*
- **Priest**: marries two adjacent **enemy** pieces (a white Priest marries black pieces and vice versa; never King, Queen, royal or enchanted pieces). If one of them dies, the other dies at the end of its owner's next turn, unless the Priest who married them divorces them first (an ability, costs a turn). Only that Priest can divorce: if it dies, its marriages become permanent.

### Knight
- **Unicorn**: passive. Enchanted and Blessed. The price: as an enemy trophy it is worth 6 instead of 3 when sacrificed for a resurrection. The material counter is unaffected. Blessed means two halos: the first strike costs one halo and the attacker bounces back to its square (its turn is spent); the halo never returns; the second strike kills.
- **Automaton**: passive. Immune to ballistics. ⟂ Immune to traps.
- **Undead**: only a **dead** knight can become the Undead, and only through the Tomb. Irredeemable. Not Blessed, ever. Dies after one strike and goes to the Vortex.

### Rook
- **Tomb** (DE: Grab; once): resurrect one dead knight of yours as the Undead, onto a free square adjacent to the Rook. Enchanted. *Only usable if the Rook has a free adjacent square.*
- **Fortress**: passive, two modes. Switching costs a turn and can be done any number of times. **Guarding**: it stands still, cannot capture, no enemy can step onto the 8 squares around it (so nothing there can be captured by stepping in), only a knight can capture it, immune to ballistics. An arrow stops at it, so it also shields whatever stands behind it from ballistics. Played as a card, it starts guarding. **Free**: a normal rook. *Watch in testing: if guarding proves too strong, limit it to a set number of switches or a set duration.*

### Pawn (Phase 1)
- **Guard** (once): turn one adjacent enemy innocent into your **Captive**. A Captive moves and acts as your pawn. If freed, it returns to its original type and colour.
- **Savior** (once): free one Captive adjacent to it.

## 5. Phase 2 (secrets ⟂)

Secret, The One, Author, Watchtower, Fellow, Spy, Vision, Ranger and traps, Maid, Tunneler, Druid and potions, Wizard and spells, Holy Intervention.

Notes already agreed for phase 2:
- **The One** can be struck but never dies. If The One becomes royal (Kingmaker used before, then the King died), the game can only be won by striking The One with an innocent. If the opponent's last innocent goes to the Vortex in that situation: **Holy Intervention** (reset) or draw. **OPEN** for phase 2.
- **Tunneler** hides one layer below its square for one round; it cannot tunnel if that would leave its own royal piece in check. It captures any enemy that steps onto it.
- **Maid**: immune to traps, uncovers adjacent traps and can clean them (a turn per trap).
- **Captive → Spy**: a Captive can secretly turn into a Spy; once it has, it can't be freed back.
- Counter cards (Maid vs Ranger, Savior vs Guard, Fellow vs Watchtower) stay separate cards. Dead cards are handled by **Swap** (§4). Possible extra for phase 2: a counter card only enters your deck once the opponent has played the card it counters.

## 6. Opponent (AI)

Stockfish only understands standard chess, and its code can't express classes, crowns, resurrections or marriages without a large C++ rewrite and WASM build. Plan:
- **Moves**: ask Stockfish for its top moves on the current board and take the best one that is legal under our rules. A small own search covers pieces that move unlike chess pieces (Joker, Empress, pinned Fortress).
- **Cards and abilities**: a fixed rule set the AI follows, in priority order (e.g. "escape check with Kingmaker if no other move escapes", "Archess when it wins material and isn't recaptured", "Homecalling when behind by 5+"). Deterministic, readable, tunable per Elo.
- An alternative to check later: Fairy-Stockfish, an open-source Stockfish fork built for chess variants. It still won't cover abilities, so the rule layer is needed either way.

Online matches by invite come after publication.

## 7. Design

- Classes are **accessories** on the existing pieces, cut-out style like the effects: crown, horn, jester hat (blue & pink), halo, hood, gear, stitches. The silhouette stays recognizable. Undead (zombie) and Automaton (terminator) get partial overlays. Each has a light and a dark version so they read on both piece colours.
- Statuses are small marks: Blessed = two halo pips (one is lost per strike), Enchanted = sparkle, Married = thin ink link between the pair, Irredeemable = dark crack, Captive = shackle, Royal = crown.
- **Cards**: portrait cut-out cards (1 : φ), colour-coded by piece. Fixed layout: head (figure, name, piece), rules as short lines with keywords in orange, keyword footer (ONCE, PASSIVE, MODE, …) always at the bottom. Every keyword on a card is explained beside the board.
- **Playing a card**: the hand is a fan under the board; it lights up when the pointer comes near from outside the board, a card comes forward on direct hover. Tap the card, eligible pieces bob, tap the piece to play it.
- **Using an ability**: 1st tap selects the piece (moves show, its card stays in the side panel), 2nd tap opens its ability, every further tap the next ability, then the piece is deselected. Archess: lines to every target, solid = the halo takes the hit, dashed = a capture; tap a target to fire. Fortress: the ring it would close or lift breathes; tap the ring to switch.
- **Status on hover**: a small tag on a classed piece (lives, shots, mode, Enchanted, Irredeemable, captures), faint at once and clear after a short rest. Words now, symbols alongside.
- **Graveyard** (DE: Friedhof): tap the stone at a corner sticker. The side panel lists the fallen with their cost, trophies with their sacrifice value, the Vortex and the 10× streak.
- Reused: graves = tombstone scars, Vortex = the black hole, the king's speech bubble comments on card plays.

## 8. Build order

1. Lock this spec (open items above).
2. Rules core: pieces as individuals (id, class, statuses, kills, soul), action types (move, card, ability), triggers. Classic untouched.
3. Phase 1 cards, accessories and marks.
4. Opponent: Stockfish moves + rule layer.
5. Phase 2.

## 9. Site and access

- During development Advanced mode is reachable only through a hidden link (`chess/?advanced`). The live game stays unchanged. A hint can be added later.
- play.cnud.me currently opens chess directly. Later it becomes an overview page (like hirnholz) listing games; chess is one entry.
- The card hand sits in a bar below the board, always visible, and adapts to screen size (wraps or scrolls on phones, never covers the board).
