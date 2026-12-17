import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './liveMap.css';
import { cn } from '../../utils/cn';
import type { GeoPoint } from '../../types/location';

export interface MapMarker {
  id: string;
  position: GeoPoint;
  color: string;
  /** agent = round badge with initials; pin = place marker */
  kind?: 'agent' | 'pin';
  label?: string;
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

// Production: set VITE_MAP_TILE_URL to a commercial tile provider (see docs/live-location-tracking.md).
const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
const CHENNAI: GeoPoint = { lat: 13.0827, lng: 80.2707 };
const MOVE_ANIMATION_MS = 900;
/** Bigger jumps than this are not animated (e.g. first fix after a long gap) */
const MAX_ANIMATED_JUMP_M = 2000;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Heading is left out on purpose: it is updated in place so the pulse animation never restarts. */
const iconKey = (m: MapMarker, selected: boolean) =>
  [m.kind || 'agent', m.color, m.label || '', m.pulse ? 1 : 0, selected ? 1 : 0, m.heading == null ? 0 : 1].join('|');

const buildIcon = (m: MapMarker, selected: boolean): L.DivIcon => {
  if (m.kind === 'pin') {
    return L.divIcon({
      className: 'dcrm-marker',
      html: `<div class="dcrm-pin" style="--c:${m.color}"><span></span></div>`,
      iconSize: [28, 36],
      iconAnchor: [14, 34],
    });
  }
  const classes = ['dcrm-agent', selected ? 'is-selected' : '', m.pulse ? 'is-live' : ''].join(' ');
  return L.divIcon({
    className: 'dcrm-marker',
    html:
      `<div class="${classes}" style="--c:${m.color}">` +
      (m.heading != null ? '<span class="dcrm-agent__heading"></span>' : '') +
      `<span class="dcrm-agent__dot">${escapeHtml(m.label || '')}</span>` +
      '</div>',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
};

interface MarkerEntry {
  marker: L.Marker;
  key: string;
  raf: number | null;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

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
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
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

    for (const m of markers) {
      seen.add(m.id);
      const selected = m.id === selectedId;
      const key = iconKey(m, selected);
      const target = L.latLng(m.position.lat, m.position.lng);
      let entry = entries.get(m.id);

      if (!entry) {
        const marker = L.marker(target, {
          icon: buildIcon(m, selected),
          keyboard: true,
          title: m.title || '',
          riseOnHover: true,
          zIndexOffset: selected ? 1000 : 0,
        }).addTo(map);
        marker.on('click', () => clickRef.current?.(m.id));
        entry = { marker, key, raf: null };
        entries.set(m.id, entry);
      } else {
        if (entry.key !== key) {
          entry.marker.setIcon(buildIcon(m, selected));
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
      }

      const headingEl = entry.marker.getElement()?.querySelector<HTMLElement>('.dcrm-agent__heading');
      if (headingEl && m.heading != null) headingEl.style.transform = `rotate(${m.heading}deg)`;
      if (m.title) entry.marker.getElement()?.setAttribute('title', m.title);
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
      if (!accuracyCircle.current) {
        accuracyCircle.current = L.circle(center, {
          radius: sel.accuracyM,
          color: sel.color,
          weight: 1,
          opacity: 0.4,
          fillOpacity: 0.08,
          interactive: false,
        }).addTo(map);
      } else {
        accuracyCircle.current.setLatLng(center).setRadius(sel.accuracyM);
        accuracyCircle.current.setStyle({ color: sel.color });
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
        color: p.color,
        weight: 4,
        opacity: 0.85,
        dashArray: p.dashed ? '6 8' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      };
      const existing = layers.get(p.id);
      if (existing) {
        existing.setLatLngs(latLngs);
        existing.setStyle(style);
      } else {
        layers.set(p.id, L.polyline(latLngs, style).addTo(map));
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
      className={cn('dcrm-map isolate w-full h-full bg-canvas', className)}
    />
  );
};

export default LiveMap;
