# play.cnud.me

Small browser games. Plain HTML/CSS/JS, no build step, hosted on GitHub Pages.

- `chess/`: chess against the computer, with combo effects (an optional Advanced mode with cards is in the works)

## chess/
| File | Job |
|---|---|
| `rules.js` | Rulebook as data plus the kernel |
| `app.js` | Board, pieces, input, animation, game flow |
| `style.css` | Everything visual |
| `opponent.js` | Uses Stockfish if `engine/stockfish.js` exists, otherwise the built-in engine |
| `engine.js` | Built-in fallback engine |
| `engine/` | Stockfish goes here (see its README) |
| `pieces/` | The 12 piece images |

## Credits
- Engine: [Stockfish](https://stockfishchess.org) (GPLv3), browser build [stockfish.js](https://github.com/nmrugg/stockfish.js) by Nathan Rugg.
- Pieces: based on the Cburnett set by Colin M.L. Burnett (Wikimedia Commons, GPLv2+ / BSD / GFDL), refined for this game.

Credits are also shown at the bottom of the chess page.

