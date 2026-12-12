/**
 * The PK mark — single source of truth. Used by the Logo component and scripts/build-brand.mjs.
 *
 * Drawn on a 48-unit grid: a rounded tile, solid geometric "PK" letters knocked out of it, and a small
 * accent block after the K, like a text cursor (the studio writes software). Three colours only:
 * tile, letters, cursor. Letters are solid shapes (the P has no counter) so the mark reads at 16px.
 */

export const MARK_SIZE = 48;
export const MARK_RADIUS = 10;

/** Letter shapes, drawn upright in the 48 grid (x 9–39, y 12–36), then scaled by LETTERS_TRANSFORM. */
export const P_PATH = 'M9 12h5a7.5 7.5 0 0 1 0 15v9H9z';
export const K_PATH = 'M24.5 12H29v12l5-12h5l-5.5 12 5.5 12h-5l-5-12v12h-4.5z';
/** Letters at 72%, shifted left to leave room for the cursor. Result: x 13.2–34.8, y 15.4–32.6. */
export const LETTERS_TRANSFORM = 'translate(22 24) scale(0.72) translate(-24 -24)';

/** The cursor block, sitting on the letters' baseline. */
export const CURSOR = { x: 36.6, y: 29.4, width: 4.6, height: 3.2 } as const;

/** Rounded tile as a path, for the one-colour outline version. */
export const TILE_PATH =
  'M10 0h28a10 10 0 0 1 10 10v28a10 10 0 0 1-10 10H10A10 10 0 0 1 0 38V10A10 10 0 0 1 10 0z';

/** Fixed colours for exported files (favicon, app icon, OG image). On the site the Logo follows the theme. */
export const BRAND = { tile: '#0B0D10', letters: '#F4F4F2', cursor: '#7895FF' } as const;
