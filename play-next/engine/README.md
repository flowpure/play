# Put Stockfish here

From https://github.com/nmrugg/stockfish.js (or `npm pack stockfish`), take the
**lite single-threaded** build: one `.js` file and one `.wasm` file.

Put both in this folder and rename them:

    chess/engine/stockfish.js
    chess/engine/stockfish.wasm

Reload the game. The settings menu then shows "Engine: Stockfish …".
If it still says "Built-in", the JS is looking for the wasm under its original
name. Keep the original names and set PATH at the top of `chess/opponent.js`
to the JS filename.

Stockfish is GPLv3. Keep this repo public and keep the credit in the main README.
