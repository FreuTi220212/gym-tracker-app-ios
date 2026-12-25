/**
 * Apple look (user request): iOS dark system colors and shapes, blue accent from AI Glass (design-system/tokens.css).
 * Text uses the system font, SF Pro on the iPhone.
 */
export const color = {
  /** Not pure black, easier on the eyes (user request). The cards stay as they are. */
  ground: '#0e0e10',
  surface: '#1c1c1e',
  raised: '#2c2c2e',
  glass: 'rgba(44,44,46,0.55)',
  text: '#ffffff',
  sub: 'rgba(255,255,255,0.62)',
  hairline: 'rgba(255,255,255,0.14)',
  fill: 'rgba(255,255,255,0.16)',
  faint: 'rgba(235,235,245,0.3)',
  thumb: '#636366',
  ring: 'rgba(255,255,255,0.4)',
  accent: '#0a84ff',
  accentStrong: '#0064d1',
  /** Only the W of warm-up sets, amber, picked by the user. */
  warmup: '#ffb300',
  /** Only the trophy of records (user request). */
  gold: '#f0b429',
  /** Row of a finished set. */
  done: 'rgba(10,132,255,0.22)',
  scrim: 'rgba(0,0,0,0.55)',
};
export const space = { s1: 6, s2: 10, s3: 16, s4: 24 };
export const radius = { md: 12, lg: 26, pill: 999 };
