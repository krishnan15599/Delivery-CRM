/** Marker and route colours on the dark map (v3 design). */
export const MAP_COLORS = {
  onDelivery: '#C8F05A',
  available: '#5AB4FF',
  stale: '#FF9F43',
  off: '#8B98A9',
  inactive: '#4A5566',
} as const;

/**
 * Light-theme colours some callers still pass (utils/geo MARKER_COLORS).
 * They are shown in the matching design colour so every map looks the same.
 */
const LEGACY_COLORS: Record<string, string> = {
  '#6e4fe0': MAP_COLORS.onDelivery,
  '#12a150': MAP_COLORS.available,
  '#d97706': MAP_COLORS.stale,
  '#98a2b3': MAP_COLORS.off,
};

export const toMapColor = (color: string): string => LEGACY_COLORS[color.trim().toLowerCase()] ?? color;

const DARK_INK = '#0A0E13';
const LIGHT_INK = '#E6EDF3';

const luminance = (hex: string): number | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};

/** Dark or light text, whichever has more contrast on the given fill. */
export const inkOn = (fill: string): string => {
  const l = luminance(fill);
  if (l === null) return DARK_INK;
  const onDark = (l + 0.05) / (0.0043 + 0.05);
  const onLight = (0.84 + 0.05) / (l + 0.05);
  return onDark >= onLight ? DARK_INK : LIGHT_INK;
};
