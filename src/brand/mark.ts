/**
 * The PK mark — single source of truth. Used by the Logo component and scripts/build-brand.mjs.
 *
 * Drawn on a 48-unit grid: a rounded tile with a violet gradient, white "PK" letters leaning slightly
 * forward, an orbit swoosh under the letters and a four-point sparkle top right (the "AI" touch).
 * Letters are solid shapes (the P has no counter) so the mark still reads at 16px.
 */

export const MARK_SIZE = 48;
export const MARK_RADIUS = 13;

/** Tile gradient, top-left to bottom-right. Dark enough that the white letters stay crisp. */
export const GRADIENT = [
  { offset: 0, colour: '#4B32C8' },
  { offset: 0.55, colour: '#7656EE' },
  { offset: 1, colour: '#A98BFF' },
] as const;

/** Letter shapes, as one path each (drawn upright in a 30 × 24 box, then transformed). */
export const P_PATH = 'M9 12h5a7.5 7.5 0 0 1 0 15v9H9z';
export const K_PATH = 'M24.5 12H29v12l5-12h5l-5.5 12 5.5 12h-5l-5-12v12h-4.5z';
/** Scale the letters down to leave room for the swoosh and sparkle, and lean them forward 8°. */
export const LETTERS_TRANSFORM = 'translate(23.5 22.5) skewX(-8) scale(0.78) translate(-24 -24)';

/** Orbit swoosh: the near half of a tilted orbit, from lower left up towards the sparkle. Stroke, not fill. */
export const SWOOSH_PATH = 'M5 30.5A21 8 -27 0 0 41.5 13.5';
export const SWOOSH_WIDTH = 2.2;
/** A tile-coloured band under the swoosh, so it cuts a clean gap where it crosses the letters. */
export const SWOOSH_GAP = 5.2;

/** Four-point sparkle centred at (38.5, 10.5). */
export const SPARKLE_PATH =
  'M38.5 4.5c.5 3.4 2.6 5.5 6 6-3.4.5-5.5 2.6-6 6-.5-3.4-2.6-5.5-6-6 3.4-.5 5.5-2.6 6-6z';

/** Rounded tile as a path, for the one-colour knockout. */
export const TILE_PATH =
  'M13 0h22a13 13 0 0 1 13 13v22a13 13 0 0 1-13 13H13A13 13 0 0 1 0 35V13A13 13 0 0 1 13 0z';

/** Glyph box inside the 48 grid after LETTERS_TRANSFORM: top and bottom of the letters (for the wordmark). */
export const GLYPH_TOP = 13.14;
export const GLYPH_BOTTOM = 31.86;
