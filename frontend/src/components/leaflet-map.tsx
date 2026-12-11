"use client";

import L from "leaflet";
import Link from "next/link";
import { useCallback, useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";

import type { Business } from "@/lib/types";

const markerIcon = L.divIcon({
  className: "quanh-day-map-icon",
  html: '<span class="quanh-day-map-pin" aria-hidden="true">●</span>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

type MapBounds = { west: number; south: number; east: number; north: number };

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

export function LeafletMap({
  businesses,
  onBoundsChange,
  center = [20.9944, 105.9482],
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  center?: [number, number];
}) {
  const reportBounds = useCallback((bounds: MapBounds) => onBoundsChange?.(bounds), [onBoundsChange]);

  return (
    <MapContainer
      center={center}
      className="h-full min-h-[420px] w-full rounded-2xl"
      scrollWheelZoom
      zoom={15}
    >
      <MapRecenter center={center} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <BoundsReporter onChange={reportBounds} />
      {businesses.filter(hasCoordinates).map((business) => (
        <Marker key={business.id} icon={markerIcon} position={[business.lat, business.lng]}>
          <Popup>
            <div className="min-w-40">
              <Link className="font-semibold text-orange-700" href={`/businesses/${business.slug}`}>
                {business.name}
              </Link>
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
