/** Palette from 03-art-and-audio §2, plus a few neutrals for placeholder art. */
export const PAL = {
  night0: '#06080f',
  night1: '#0d1326',
  night2: '#191d2b',
  snow0: '#dfe6e9',
  snow1: '#ced6e0',
  ice: '#70a1ff',
  warm0: '#ff7b00',
  warm1: '#ffa502',
  warm2: '#e59838',
  alarm: '#ff4757',
  police: '#3742fa',
  garland: '#2ed573',
  // Neutrals for placeholder sprites and UI.
  panel: '#2a3045',
  panelDark: '#20263a',
  hoodie: '#23232c',
  skinShadow: '#3b2e2a',
  coat: '#6b4a2f',
  white: '#f2f2f2',
  grey: '#8a93a6',
  uiBg: 'rgba(6, 8, 15, 0.88)',
} as const;

/** Font for all UI text. Falls back to monospace until PressStart2P is in public/assets. */
export const FONT = '"Press Start 2P", monospace';
