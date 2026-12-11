"use client";

import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

const pin = L.divIcon({
  className: "quanh-day-map-icon",
  html: '<span class="quanh-day-map-pin" aria-hidden="true">●</span>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

function MapClick({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onChange(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: false });
  }, [center, map]);
  return null;
}

export function LocationPickerMap({
  lat,
  lng,
  onChange,
}: {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
}) {
  const center: [number, number] =
    lat !== null && lng !== null ? [lat, lng] : [20.9944, 105.9482];
  return (
    <MapContainer center={center} className="h-72 w-full rounded-xl" scrollWheelZoom zoom={16}>
      <Recenter center={center} />
      <MapClick onChange={onChange} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {lat !== null && lng !== null && <Marker icon={pin} position={[lat, lng]} />}
    </MapContainer>
  );
}
