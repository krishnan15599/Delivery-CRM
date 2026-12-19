import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './liveMap.css';
import { cn } from '../../utils/cn';
import { inkOn, toMapColor } from './mapTheme';
import type { GeoPoint } from '../../types/location';

export interface MapMarker {
  id: string;
  position: GeoPoint;
  color: string;
  /** agent = round marker (badge with initials, or a small dot when there is no label); pin = place marker */
  kind?: 'agent' | 'pin';
  /** Initials shown inside the marker. Leave empty for a small dot. */
  label?: string;
  /** Shown as a tooltip on hover / keyboard focus, and read out by screen readers */
  title?: string;
  heading?: number | null;
  /** Pulsing ring = live right now */
  pulse?: boolean;
  /** Shown as a circle around the selected marker */
  accuracyM?: number | null;
}

export interface MapPath {
  id: string;
  points: GeoPoint[];
  color: string;
  dashed?: boolean;
}

export interface LiveMapProps {
  markers: MapMarker[];
  paths?: MapPath[];
  selectedId?: string | null;
  onMarkerClick?: (id: string) => void;
  /** Keep the selected marker in the middle as it moves */
  follow?: boolean;
  /** Change this value to zoom the map to show every marker and path */
  fitKey?: string | number;
  /** Off for small maps inside scrolling pages */
  scrollWheelZoom?: boolean;
  className?: string;
  ariaLabel?: string;
  defaultCenter?: GeoPoint;
  defaultZoom?: number;
}

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

// Default: standard OpenStreetMap tiles (no key), darkened with a CSS filter on the tiles only
// (`.dcrm-tiles--darken` in liveMap.css). Production: set VITE_MAP_TILE_URL to a commercial tile
// provider (see docs/live-location-tracking.md), ideally a dark style: custom tiles are shown as-is.
const CUSTOM_TILE_URL: string | undefined = import.meta.env.VITE_MAP_TILE_URL;
const TILE_URL = CUSTOM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = import.meta.env.VITE_MAP_TILE_ATTRIBUTION || OSM_ATTRIBUTION;
const TILE_OPTIONS: L.TileLayerOptions = {
  attribution: TILE_ATTRIBUTION,
  maxZoom: 19,
  className: CUSTOM_TILE_URL ? 'dcrm-tiles' : 'dcrm-tiles dcrm-tiles--darken',
};

const CHENNAI: GeoPoint = { lat: 13.0827, lng: 80.2707 };
const MOVE_ANIMATION_MS = 900;
/** Bigger jumps than this are not animated (e.g. first fix after a long gap) */
const MAX_ANIMATED_JUMP_M = 2000;
/** Markers that appear together pop in one after another */
const ENTER_STAGGER_MS = 50;
const ENTER_STAGGER_MAX_MS = 700;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** "Ramesh Kumar · On delivery" → name in bold, as in the design */
const tooltipHtml = (title: string) => {
  const i = title.indexOf(' · ');
  if (i < 0) return `<b>${escapeHtml(title)}</b>`;
  return `<b>${escapeHtml(title.slice(0, i))}</b>${escapeHtml(title.slice(i))}`;
};

type Shape = 'pin' | 'badge' | 'dot';
const shapeOf = (m: MapMarker): Shape => (m.kind === 'pin' ? 'pin' : m.label ? 'badge' : 'dot');

const ICON_GEOMETRY: Record<Shape, { size: [number, number]; anchor: [number, number]; tipOffset: [number, number] }> = {
  pin: { size: [28, 36], anchor: [14, 34], tipOffset: [0, -34] },
  badge: { size: [40, 40], anchor: [20, 20], tipOffset: [0, -20] },
  dot: { size: [36, 36], anchor: [18, 18], tipOffset: [0, -16] },
};

/** Heading is left out on purpose: it is updated in place so the pulse animation never restarts. */
const iconKey = (m: MapMarker, selected: boolean) =>
  [shapeOf(m), m.color, m.label || '', m.pulse ? 1 : 0, selected ? 1 : 0, m.heading == null ? 0 : 1].join('|');

/** `enterDelayMs` = pop-in animation when the marker first appears; null when only its look changes. */
const buildIcon = (m: MapMarker, selected: boolean, enterDelayMs: number | null): L.DivIcon => {
  const shape = shapeOf(m);
  const geo = ICON_GEOMETRY[shape];
  const color = escapeHtml(toMapColor(m.color));
  const enter = enterDelayMs === null ? '' : ' is-entering';
  const vars = `--c:${color};--ink:${inkOn(toMapColor(m.color))};--d:${enterDelayMs ?? 0}ms`;

  if (shape === 'pin') {
    return L.divIcon({
      className: 'dcrm-marker',
      html: `<div class="dcrm-pin${enter}" style="${vars}"><span></span></div>`,
      iconSize: geo.size,
      iconAnchor: geo.anchor,
    });
  }
  const classes = [
    'dcrm-agent',
    shape === 'dot' ? 'is-dot' : '',
    selected ? 'is-selected' : '',
    m.pulse ? 'is-live' : '',
    enter.trim(),
  ]
    .filter(Boolean)
    .join(' ');
  return L.divIcon({
    className: 'dcrm-marker',
    html:
      `<div class="${classes}" style="${vars}">` +
      (m.pulse ? '<span class="dcrm-agent__ping"></span>' : '') +
      (m.heading != null
        ? `<span class="dcrm-agent__heading" style="transform:rotate(${Number(m.heading) || 0}deg)"></span>`
        : '') +
      `<span class="dcrm-agent__dot">${escapeHtml(m.label || '')}</span>` +
      '</div>',
    iconSize: geo.size,
    iconAnchor: geo.anchor,
  });
};

interface MarkerEntry {
  marker: L.Marker;
  key: string;
  shape: Shape;
  title: string;
  raf: number | null;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Tooltip + accessible name. The tooltip replaces the browser's own `title` popup. */
const describeMarker = (entry: MarkerEntry, m: MapMarker, force = false) => {
  const title = m.title || '';
  if (!force && entry.title === title) return;
  entry.title = title;
  const el = entry.marker.getElement();
  if (title) el?.setAttribute('aria-label', title);
  else el?.removeAttribute('aria-label');

  if (!title) {
    entry.marker.unbindTooltip();
  } else if (!force && entry.marker.getTooltip()) {
    entry.marker.setTooltipContent(tooltipHtml(title));
  } else {
    entry.marker.unbindTooltip();
    entry.marker.bindTooltip(tooltipHtml(title), {
      direction: 'top',
      offset: ICON_GEOMETRY[entry.shape].tipOffset,
      className: 'dcrm-tip',
      opacity: 1,
    });
  }
};

export const LiveMap = ({
  markers,
  paths = [],
  selectedId = null,
  onMarkerClick,
  follow = false,
  fitKey,
  scrollWheelZoom = true,
  className,
  ariaLabel = 'Map',
  defaultCenter = CHENNAI,
  defaultZoom = 11,
}: LiveMapProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerEntries = useRef(new Map<string, MarkerEntry>());
  const pathLayers = useRef(new Map<string, L.Polyline>());
  const accuracyCircle = useRef<L.Circle | null>(null);
  const clickRef = useRef(onMarkerClick);
  const lastFitKey = useRef<string | number | undefined>(undefined);

  useEffect(() => {
    clickRef.current = onMarkerClick;
  }, [onMarkerClick]);

  // Create the map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const map = L.map(el, {
      center: [defaultCenter.lat, defaultCenter.lng],
      zoom: defaultZoom,
      zoomControl: false,
      scrollWheelZoom,
      attributionControl: true,
    });
    // Top-right: the floating AI Assistant button covers the bottom-right corner
    L.control.zoom({ position: 'topright' }).addTo(map);
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map);
    mapRef.current = map;

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);

    const entries = markerEntries.current;
    const pathsMap = pathLayers.current;
    return () => {
      observer.disconnect();
      entries.forEach((e) => e.raf && cancelAnimationFrame(e.raf));
      entries.clear();
      pathsMap.clear();
      accuracyCircle.current = null;
      // A rebuilt map (React StrictMode, remount) must zoom to fit again
      lastFitKey.current = undefined;
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; later prop changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Markers: add / move (animated) / remove
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const entries = markerEntries.current;
    const seen = new Set<string>();
    let entering = 0;

    for (const m of markers) {
      seen.add(m.id);
      const selected = m.id === selectedId;
      const key = iconKey(m, selected);
      const target = L.latLng(m.position.lat, m.position.lng);
      let entry = entries.get(m.id);

      if (!entry) {
        const delay = Math.min(entering++ * ENTER_STAGGER_MS, ENTER_STAGGER_MAX_MS);
        const marker = L.marker(target, {
          icon: buildIcon(m, selected, delay),
          keyboard: true,
          riseOnHover: true,
          zIndexOffset: selected ? 1000 : 0,
        }).addTo(map);
        marker.on('click', () => clickRef.current?.(m.id));
        // Leaflet makes markers focusable but does nothing on Enter / Space
        marker.on('keydown', (e: L.LeafletKeyboardEvent) => {
          const k = e.originalEvent.key;
          if (k === 'Enter' || k === ' ') {
            e.originalEvent.preventDefault();
            clickRef.current?.(m.id);
          }
        });
        entry = { marker, key, shape: shapeOf(m), title: '', raf: null };
        entries.set(m.id, entry);
        describeMarker(entry, m, true);
      } else {
        if (entry.key !== key) {
          const icon = buildIcon(m, selected, null);
          const el = entry.marker.getElement();
          const shape = shapeOf(m);
          if (el && shape === entry.shape) {
            // Same size: swap the inside only, so keyboard focus stays on the marker
            entry.marker.options.icon = icon;
            el.innerHTML = String(icon.options.html ?? '');
          } else {
            entry.marker.setIcon(icon);
            entry.shape = shape;
            describeMarker(entry, m, true);
          }
          entry.key = key;
        }
        entry.marker.setZIndexOffset(selected ? 1000 : 0);
        const from = entry.marker.getLatLng();
        if (!from.equals(target)) {
          if (entry.raf) cancelAnimationFrame(entry.raf);
          if (from.distanceTo(target) > MAX_ANIMATED_JUMP_M) {
            entry.marker.setLatLng(target);
          } else {
            const start = performance.now();
            const e = entry;
            const animate = (now: number) => {
              const t = Math.min(1, (now - start) / MOVE_ANIMATION_MS);
              const k = easeOut(t);
              e.marker.setLatLng([from.lat + (target.lat - from.lat) * k, from.lng + (target.lng - from.lng) * k]);
              e.raf = t < 1 ? requestAnimationFrame(animate) : null;
            };
            entry.raf = requestAnimationFrame(animate);
          }
        }
        describeMarker(entry, m);
      }

      const headingEl = entry.marker.getElement()?.querySelector<HTMLElement>('.dcrm-agent__heading');
      if (headingEl && m.heading != null) headingEl.style.transform = `rotate(${m.heading}deg)`;
    }

    entries.forEach((entry, id) => {
      if (!seen.has(id)) {
        if (entry.raf) cancelAnimationFrame(entry.raf);
        entry.marker.remove();
        entries.delete(id);
      }
    });

    // Accuracy circle around the selected agent
    const sel = markers.find((m) => m.id === selectedId);
    if (sel && sel.accuracyM && sel.accuracyM > 15) {
      const center = L.latLng(sel.position.lat, sel.position.lng);
      const color = toMapColor(sel.color);
      if (!accuracyCircle.current) {
        accuracyCircle.current = L.circle(center, {
          radius: sel.accuracyM,
          color,
          weight: 1,
          opacity: 0.5,
          fillOpacity: 0.1,
          interactive: false,
        }).addTo(map);
      } else {
        accuracyCircle.current.setLatLng(center).setRadius(sel.accuracyM);
        accuracyCircle.current.setStyle({ color });
      }
    } else if (accuracyCircle.current) {
      accuracyCircle.current.remove();
      accuracyCircle.current = null;
    }

    if (follow && sel) {
      map.panTo([sel.position.lat, sel.position.lng], { animate: true, duration: 0.8 });
    }
  }, [markers, selectedId, follow]);

  // Route lines
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = pathLayers.current;
    const seen = new Set<string>();
    for (const p of paths) {
      seen.add(p.id);
      const latLngs = p.points.map((pt) => L.latLng(pt.lat, pt.lng));
      const style: L.PolylineOptions = {
        color: toMapColor(p.color),
        weight: 4,
        opacity: 0.9,
        dashArray: p.dashed ? '6 6' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      };
      const existing = layers.get(p.id);
      if (existing) {
        existing.setLatLngs(latLngs);
        existing.setStyle(style);
      } else {
        layers.set(
          p.id,
          L.polyline(latLngs, { ...style, className: p.dashed ? 'dcrm-route is-dashed' : 'dcrm-route' }).addTo(map)
        );
      }
    }
    layers.forEach((layer, id) => {
      if (!seen.has(id)) {
        layer.remove();
        layers.delete(id);
      }
    });
  }, [paths]);

  // Zoom to fit everything when fitKey changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitKey === undefined || fitKey === lastFitKey.current) return;
    const points: L.LatLngExpression[] = [
      ...markers.map((m) => [m.position.lat, m.position.lng] as [number, number]),
      ...paths.flatMap((p) => p.points.map((pt) => [pt.lat, pt.lng] as [number, number])),
    ];
    if (points.length === 0) return;
    lastFitKey.current = fitKey;
    const bounds = L.latLngBounds(points);
    if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
      map.setView(bounds.getCenter(), 15);
    } else {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
    }
  }, [fitKey, markers, paths]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      className={cn('dcrm-map isolate w-full h-full bg-[#0C1218]', className)}
    />
  );
};

export default LiveMap;
