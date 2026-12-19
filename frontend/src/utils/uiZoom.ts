/**
 * The app shrinks itself with CSS `zoom` on <html> (see --ui-scale in index.css).
 * getBoundingClientRect() and window.innerWidth/innerHeight are in screen pixels,
 * while a `top`/`left` you set on an element inside the page is in zoomed pixels.
 * Convert with these helpers before using one as the other.
 */
export const getUiZoom = (): number => {
  if (typeof document === 'undefined') return 1;
  const z = parseFloat(getComputedStyle(document.documentElement).zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
};

/** A screen-pixel rect (from getBoundingClientRect) in the page's own CSS pixels. */
export const toLayoutRect = (rect: DOMRect): DOMRect => {
  const z = getUiZoom();
  if (z === 1) return rect;
  return new DOMRect(rect.x / z, rect.y / z, rect.width / z, rect.height / z);
};

/** The window size in the page's own CSS pixels. */
export const layoutViewport = (): { width: number; height: number } => {
  const z = getUiZoom();
  return { width: window.innerWidth / z, height: window.innerHeight / z };
};
