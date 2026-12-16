"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

const pin = L.divIcon({
  className: "quanh-day-map-icon",
  html: '<span class="quanh-day-map-pin" aria-hidden="true"></span>',
  iconSize: [32, 40],
  iconAnchor: [16, 40],
});

function MapClick({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onChange(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function Recenter({ center, focusKey }: { center: [number, number]; focusKey: number }) {
  const map = useMap();
  const latestCenter = useRef(center);

  useEffect(() => {
    latestCenter.current = center;
  }, [center]);
  useEffect(() => {
    map.setView(latestCenter.current, map.getZoom(), { animate: false });
  }, [focusKey, map]);
  return null;
}

export function LocationPickerMap({
  lat,
  lng,
  focusKey,
  onChange,
}: {
  lat: number | null;
  lng: number | null;
  focusKey: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const center: [number, number] =
    lat !== null && lng !== null ? [lat, lng] : [20.9955, 105.9455];
  const markerRef = useRef<L.Marker>(null);

  return (
    <MapContainer
      center={center}
      className="h-[420px] min-h-[420px] w-full rounded-2xl border border-border shadow-sm md:h-[560px] md:min-h-[560px]"
      scrollWheelZoom
      zoom={16}
    >
      <Recenter center={center} focusKey={focusKey} />
      <MapClick onChange={onChange} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
      />
      {lat !== null && lng !== null && (
        <Marker
          draggable
          eventHandlers={{
            dragend() {
              const position = markerRef.current?.getLatLng();
              if (position) onChange(position.lat, position.lng);
            },
          }}
          icon={pin}
          position={[lat, lng]}
          ref={markerRef}
        />
      )}
    </MapContainer>
  );
}
