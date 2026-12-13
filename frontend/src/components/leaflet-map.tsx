"use client";

import L from "leaflet";
import Link from "next/link";
import { useCallback, useEffect } from "react";
import { LocateFixed } from "lucide-react";
import { Circle, MapContainer, Marker, Popup, Rectangle, TileLayer, useMap, useMapEvents } from "react-leaflet";

import type { Business } from "@/lib/types";
import { formatPriceLevel, getCategoryLabel, serviceModeLabels } from "@/lib/utils";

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

function businessMarkerIcon(business: Business) {
  const icon = CATEGORY_ICONS[business.category_slug] ?? "📍";
  const categoryStyle = CATEGORY_MARKER_STYLES[business.category_slug] ?? "default";
  const stateClass = typeof business.is_open_now !== "boolean" ? "unknown" : business.is_open_now ? "open" : "closed";

  return L.divIcon({
    className: "quanh-day-map-icon",
    html: `<span class="quanh-day-map-marker ${categoryStyle}"><span aria-hidden="true">${icon}</span><span class="quanh-day-map-status ${stateClass}"></span></span>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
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

function MapActions({ highlightOceanPark }: { highlightOceanPark: boolean }) {
  const map = useMap();
  if (!highlightOceanPark) return null;

  return (
    <div className="leaflet-top leaflet-right pointer-events-none z-[1000] p-3">
      <button
        aria-label="Đưa bản đồ về khu vực Ocean Park"
        className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-background/95 px-3 text-sm font-semibold shadow-md transition-colors hover:bg-secondary"
        onClick={(event) => {
          event.stopPropagation();
          map.fitBounds(OCEAN_PARK_BOUNDS, { padding: [32, 32], maxZoom: 16.5, animate: true });
        }}
        type="button"
      >
        <LocateFixed className="size-4 text-primary" />
        Focus Ocean Park
      </button>
    </div>
  );
}

function distanceMeters(latitude: number, longitude: number, center: [number, number]) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const [centerLatitude, centerLongitude] = center;
  const latDelta = radians(latitude - centerLatitude);
  const lngDelta = radians(longitude - centerLongitude);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(radians(centerLatitude)) *
      Math.cos(radians(latitude)) *
      Math.sin(lngDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(meters: number) {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function LeafletMap({
  businesses,
  onBoundsChange,
  center = [20.9955, 105.9455],
  radiusM,
  highlightOceanPark = false,
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  center?: [number, number];
  radiusM?: number;
  highlightOceanPark?: boolean;
}) {
  const reportBounds = useCallback((bounds: MapBounds) => onBoundsChange?.(bounds), [onBoundsChange]);

  return (
    <MapContainer
      center={center}
      className="h-full min-h-[420px] w-full rounded-2xl"
      scrollWheelZoom
      zoom={16}
    >
      <MapRecenter center={center} />
      {highlightOceanPark && (
        <Rectangle
          bounds={OCEAN_PARK_BOUNDS}
          pathOptions={{ color: "#d85d32", fillColor: "#f97316", fillOpacity: 0.14, weight: 2, dashArray: "7 6" }}
        />
      )}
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
        url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
      />
      <BoundsReporter onChange={reportBounds} />
      <MapActions highlightOceanPark={highlightOceanPark} />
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
              <p className={`mt-1 text-xs font-medium ${typeof business.is_open_now !== "boolean" ? "text-gray-500" : business.is_open_now ? "text-emerald-700" : "text-rose-700"}`}>
                {typeof business.is_open_now !== "boolean" ? "Chưa rõ giờ mở cửa" : business.is_open_now ? "Đang mở cửa" : "Đã đóng cửa"}
              </p>
              {radiusM !== undefined && (
                <p className="mt-1 text-xs text-gray-600">
                  Cách bạn {formatDistance(distanceMeters(business.lat, business.lng, center))}
                </p>
              )}
              {(business.service_modes ?? []).length > 0 && (
                <p className="mt-1 text-xs text-gray-600">
                  {(business.service_modes ?? []).map((mode) => serviceModeLabels[mode]).join(" · ")}
                </p>
              )}
              <p className="mt-1 text-xs text-gray-600">{formatPriceLevel(business.price_level)}</p>
              {business.address && <p className="mt-1 text-xs text-gray-600">{business.address}</p>}
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

function hasCoordinates(business: Business): business is Business & { lat: number; lng: number } {
  return business.has_location && business.lat !== null && business.lng !== null;
}
