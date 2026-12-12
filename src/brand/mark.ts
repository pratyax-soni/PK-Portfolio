/**
 * The PK mark — single source of truth. Used by the Logo component and scripts/build-brand.mjs.
 *
 * Drawn on a 48-unit grid. The letters sit in a 30 × 24 box centred in the tile:
 *  - P: a 5-unit stem with a solid half-disc bowl (radius 7.5) — no counter, so it holds at 16px.
 *  - K: a 4.5-unit stem with a chevron whose arms keep the same stroke weight as the stems.
 * The letter height (24 units) equals the wordmark's cap height in the lockup.
 */

export const MARK_SIZE = 48;
export const MARK_RADIUS = 11;

/** Letter shapes, as one path each. */
export const P_PATH = 'M9 12h5a7.5 7.5 0 0 1 0 15v9H9z';
export const K_PATH = 'M24.5 12H29v12l5-12h5l-5.5 12 5.5 12h-5l-5-12v12h-4.5z';

/** Rounded tile as a path, so it can be combined with the letters for a one-colour knockout. */
export const TILE_PATH =
  'M11 0h26a11 11 0 0 1 11 11v26a11 11 0 0 1-11 11H11A11 11 0 0 1 0 37V11A11 11 0 0 1 11 0z';

/** Tile with the letters cut out (use with fill-rule="evenodd"). One colour, any background. */
export const KNOCKOUT_PATH = `${TILE_PATH} ${P_PATH} ${K_PATH}`;

/** Glyph box inside the 48 grid: top and bottom of the letters (for aligning a wordmark). */
export const GLYPH_TOP = 12;
export const GLYPH_BOTTOM = 36;
