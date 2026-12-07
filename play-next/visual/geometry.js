/* PLAY Next: single source of truth for the T010 / 8x8 geometry.
 * This module is deliberately independent of the chess rules and UI.
 * Coordinates: file 0=a, rank 0=1 (white's bottom rank).
 * The arena illustration is never warped to the board.
 */
(function (root) {
  'use strict';
  const geometry = Object.freeze({
    files: 8, ranks: 8, tile: 48, boardPixels: 384,
    arenaPixels: 557, boardX: 84, boardY: 89
  });

  function screenCell(file, rank, flipped) {
    if (!Number.isInteger(file) || !Number.isInteger(rank) ||
        file < 0 || file > 7 || rank < 0 || rank > 7) return null;
    return Object.freeze(flipped
      ? { column: 7 - file, row: rank }
      : { column: file, row: 7 - rank });
  }

  function cellFromPoint(clientX, clientY, rect, flipped) {
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const column = Math.floor((clientX - rect.left) / rect.width * 8);
    const row = Math.floor((clientY - rect.top) / rect.height * 8);
    if (column < 0 || row < 0 || column >= 8 || row >= 8) return null;
    return Object.freeze(flipped
      ? { file: 7 - column, rank: row }
      : { file: column, rank: 7 - row });
  }

  function arenaRect(boardRect) {
    if (!boardRect || boardRect.width <= 0 || boardRect.height <= 0) return null;
    const sx = boardRect.width / geometry.boardPixels;
    const sy = boardRect.height / geometry.boardPixels;
    return Object.freeze({
      left: boardRect.left - geometry.boardX * sx,
      top: boardRect.top - geometry.boardY * sy,
      width: geometry.arenaPixels * sx,
      height: geometry.arenaPixels * sy
    });
  }

  const api = Object.freeze({ grid: geometry, screenCell, cellFromPoint, arenaRect });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.PlayNextGeometry = api;
})(typeof window !== 'undefined' ? window : null);
