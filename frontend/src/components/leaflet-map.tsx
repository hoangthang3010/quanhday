"use client";

import L from "leaflet";
import Link from "next/link";
import { useCallback, useEffect } from "react";
import { LocateFixed } from "lucide-react";
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";

import type { Business } from "@/lib/types";
import {
  distanceInMeters,
  formatDistance,
  formatPriceLevel,
  getCategoryLabel,
  getOpeningStatus,
  openingStatusBadgeClasses,
  openingStatusLabels,
  serviceModeLabels,
} from "@/lib/utils";

const OCEAN_PARK_BOUNDS: [[number, number], [number, number]] = [
  [20.9840728, 105.9334479],
  [21.0047847, 105.9628773],
];
const CATEGORY_ICONS: Record<string, string> = {
  "quan-an": "🍜",
  cafe: "☕",
  "nha-hang": "🍽️",
  "tra-sua": "🧋",
  "fast-food": "🍔",
  bakery: "🥐",
};
const CATEGORY_MARKER_STYLES: Record<string, string> = {
  "quan-an": "food",
  cafe: "cafe",
  "nha-hang": "restaurant",
  "tra-sua": "tea",
  "fast-food": "fast-food",
  bakery: "bakery",
};
type MapBounds = { west: number; south: number; east: number; north: number };

function OpeningStatusTag({ business }: { business: Business }) {
  const status = getOpeningStatus(business.opening_status, business.is_open_now);
  if (status === "unknown") return null;

  return (
    <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${openingStatusBadgeClasses[status]}`}>
      {openingStatusLabels[status]}
    </span>
  );
}

function businessMarkerIcon(business: Business) {
  const icon = CATEGORY_ICONS[business.category_slug] ?? "📍";
  const categoryStyle = CATEGORY_MARKER_STYLES[business.category_slug] ?? "default";
  const stateClass = getOpeningStatus(business.opening_status, business.is_open_now);

  return L.divIcon({
    className: "quanh-day-map-icon",
    html: `<span class="quanh-day-map-marker ${categoryStyle} ${stateClass}"><span class="quanh-day-map-marker-icon" aria-hidden="true">${icon}</span><span class="quanh-day-map-status ${stateClass}"></span><span class="quanh-day-map-name">${escapeHtml(business.name)}</span></span>`,
    iconSize: [36, 42],
    iconAnchor: [18, 42],
  });
}

function BoundsReporter({ onChange }: { onChange?: (bounds: MapBounds) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const bounds = map.getBounds();
      onChange?.({
        west: bounds.getWest(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        north: bounds.getNorth(),
      });
    },
  });

  useEffect(() => {
    const bounds = map.getBounds();
    onChange?.({
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    });
  }, [map, onChange]);

  return null;
}

function MapRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  const [latitude, longitude] = center;

  useEffect(() => {
    map.setView([latitude, longitude], map.getZoom(), { animate: false });
  }, [latitude, longitude, map]);

  return null;
}

function MapActions({ showOceanParkFocus }: { showOceanParkFocus: boolean }) {
  const map = useMap();
  if (!showOceanParkFocus) return null;

  return (
    <div className="leaflet-top leaflet-right pointer-events-none z-[1000] p-3">
      <button
        aria-label="Đưa bản đồ về khu vực Ocean Park"
        className="pointer-events-auto inline-flex size-9 items-center justify-center rounded-xl border border-border bg-background/95 shadow-md transition-colors hover:bg-secondary"
        onClick={(event) => {
          event.stopPropagation();
          map.fitBounds(OCEAN_PARK_BOUNDS, { padding: [32, 32], maxZoom: 16.5, animate: true });
        }}
        title="Focus Ocean Park"
        type="button"
      >
        <LocateFixed className="size-4 text-primary" />
      </button>
    </div>
  );
}

export function LeafletMap({
  businesses,
  onBoundsChange,
  center = [20.9955, 105.9455],
  radiusM,
  showOceanParkFocus = false,
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  center?: [number, number];
  radiusM?: number;
  showOceanParkFocus?: boolean;
}) {
  const reportBounds = useCallback((bounds: MapBounds) => onBoundsChange?.(bounds), [onBoundsChange]);

  return (
    <MapContainer
      center={center}
      className="h-full min-h-[420px] w-full rounded-2xl"
      maxZoom={22}
      scrollWheelZoom
      zoomControl={false}
      zoom={16}
    >
      <MapRecenter center={center} />
      <ZoomControl position="bottomleft" />
      {radiusM !== undefined && radiusM > 0 && (
        <Circle
          center={center}
          interactive={false}
          pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.08, weight: 2 }}
          radius={radiusM}
        />
      )}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxNativeZoom={19}
        maxZoom={22}
        url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
      />
      <BoundsReporter onChange={reportBounds} />
      <MapActions showOceanParkFocus={showOceanParkFocus} />
      {businesses.filter(hasCoordinates).map((business) => (
        <Marker
          alt={`${getCategoryLabel(business)}: ${business.name}`}
          icon={businessMarkerIcon(business)}
          key={business.id}
          position={[business.lat, business.lng]}
          title={`${getCategoryLabel(business)} · ${business.name}`}
        >
          <Popup>
            <div className="min-w-40">
              <p className="text-xs font-semibold text-primary">
                {getCategoryLabel(business)}
              </p>
              <Link className="font-semibold text-orange-700" href={`/businesses/${business.slug}`}>
                {business.name}
              </Link>
              <p className="mt-2"><OpeningStatusTag business={business} /></p>
              {radiusM !== undefined && (
                <p className="mt-1 text-xs text-gray-600">
                  Cách bạn khoảng{" "}
                  {formatDistance(
                    distanceInMeters(center[0], center[1], business.lat, business.lng),
                  )}{" "}
                  · đường thẳng
                </p>
              )}
              <p className="mt-1 text-xs text-gray-600">
                {(business.service_modes ?? []).length > 0
                  ? (business.service_modes ?? []).map((mode) => serviceModeLabels[mode]).join(" · ")
                  : "Hình thức phục vụ: chưa cập nhật"}
              </p>
              <p className="mt-1 text-xs text-gray-600">{formatPriceLevel(business.price_level)}</p>
              {business.address && <p className="mt-1 text-xs text-gray-600">{business.address}</p>}
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

function hasCoordinates(business: Business): business is Business & { lat: number; lng: number } {
  return business.has_location && business.lat !== null && business.lng !== null;
}
