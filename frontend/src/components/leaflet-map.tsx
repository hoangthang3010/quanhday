"use client";

import L from "leaflet";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Crosshair,
  LocateFixed,
  MapPinned,
  Minus,
  Plus,
  Utensils,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DirectionsButton } from "@/components/directions-button";
import { Button } from "@/components/ui/button";
import {
  AttributionControl,
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

import type { Business } from "@/lib/types";
import {
  distanceInMeters,
  formatDistance,
  formatBusinessPrice,
  getCategoryLabel,
  getGeolocationErrorMessage,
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
type LocatedBusiness = Business & { lat: number; lng: number };

function OpeningStatusTag({ business }: { business: Business }) {
  const status = getOpeningStatus(business.opening_status, business.is_open_now);
  if (status === "unknown") return null;

  return (
    <span className={`inline-flex shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-4 ${openingStatusBadgeClasses[status]}`}>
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

function MapActions({
  showOceanParkFocus,
  radiusM,
  onLocationChange,
}: {
  showOceanParkFocus: boolean;
  radiusM?: number;
  onLocationChange: (location: [number, number]) => void;
}) {
  const map = useMap();
  const [locating, setLocating] = useState(false);

  const locateUser = () => {
    if (!navigator.geolocation) {
      toast.error("Trình duyệt này chưa hỗ trợ định vị.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const location: [number, number] = [coords.latitude, coords.longitude];
        onLocationChange(location);
        map.setView(location, Math.max(map.getZoom(), 17), { animate: true });
        toast.success("Đã cập nhật vị trí của bạn trên bản đồ.");
        setLocating(false);
      },
      (error) => {
        toast.error(getGeolocationErrorMessage(error));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <>
      <div className="leaflet-bottom leaflet-right pointer-events-none z-[1000] p-2">
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          <button
            aria-label="Hiển thị vị trí hiện tại của bạn"
            aria-busy={locating}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-background/95 shadow-md transition-colors hover:bg-secondary disabled:opacity-60"
            disabled={locating}
            onClick={(event) => {
              event.stopPropagation();
              locateUser();
            }}
            title="Vị trí hiện tại"
            type="button"
          >
            <LocateFixed className={`size-4 text-primary ${locating ? "animate-pulse" : ""}`} />
          </button>
          <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-background/95 shadow-md">
            <button
              aria-label="Zoom in"
              className="inline-flex size-9 items-center justify-center transition-colors hover:bg-secondary"
              onClick={(event) => {
                event.stopPropagation();
                map.zoomIn();
              }}
              type="button"
            >
              <Plus className="size-4" />
            </button>
            <div className="mx-1 border-t border-border" />
            <button
              aria-label="Zoom out"
              className="inline-flex size-9 items-center justify-center transition-colors hover:bg-secondary"
              onClick={(event) => {
                event.stopPropagation();
                map.zoomOut();
              }}
              type="button"
            >
              <Minus className="size-4" />
            </button>
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-1 left-1/2 z-[1200] -translate-x-1/2">
        <div className="pointer-events-auto inline-flex max-w-[calc(100vw-5rem)] items-center gap-1.5 whitespace-nowrap rounded-full border border-border/70 bg-background/95 px-3 py-1.5 text-xs font-medium shadow-sm">
          <span className="text-primary">Ocean Park</span>
          {radiusM !== undefined && (
            <span className="text-muted-foreground">
              · {radiusM >= 1000 ? `${radiusM / 1000} km` : `${radiusM} m`}
            </span>
          )}
          {showOceanParkFocus && (
            <button
              aria-label="Đưa bản đồ về khu vực Ocean Park"
              className="inline-flex size-5 items-center justify-center rounded-full text-primary transition-colors hover:bg-secondary"
              onClick={(event) => {
                event.stopPropagation();
                map.fitBounds(OCEAN_PARK_BOUNDS, {
                  padding: [32, 32],
                  maxZoom: 16.5,
                  animate: true,
                });
              }}
              title="Focus Ocean Park"
              type="button"
            >
              <Crosshair className="size-3.5" />
            </button>
          )}
        </div>
      </div>
      <AttributionControl prefix={false} position="bottomleft" />
    </>
  );
}

export function LeafletMap({
  businesses,
  onBoundsChange,
  center,
  distanceFrom,
  radiusM,
  showOceanParkFocus = false,
  showPopupActions = true,
  className,
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  center?: [number, number];
  distanceFrom?: [number, number];
  radiusM?: number;
  showOceanParkFocus?: boolean;
  showPopupActions?: boolean;
  className?: string;
}) {
  const mapCenter: [number, number] = center ?? [20.9955, 105.9455];
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches,
  );
  const [selectedBusiness, setSelectedBusiness] = useState<LocatedBusiness | null>(null);
  const mobileDialogRef = useRef<HTMLDialogElement>(null);
  const distanceOrigin = distanceFrom ?? userLocation;
  const reportBounds = useCallback((bounds: MapBounds) => onBoundsChange?.(bounds), [onBoundsChange]);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    const updateViewport = () => {
      setIsMobile(mobileQuery.matches);
      if (!mobileQuery.matches) setSelectedBusiness(null);
    };
    mobileQuery.addEventListener("change", updateViewport);
    return () => mobileQuery.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    if (isMobile && selectedBusiness && !dialog.open) {
      dialog.showModal();
    } else if ((!isMobile || !selectedBusiness) && dialog.open) {
      dialog.close();
    }
  }, [isMobile, selectedBusiness]);

  return (
    <MapContainer
      center={mapCenter}
      className={`h-full min-h-[420px] w-full ${className ?? "rounded-2xl"}`}
      maxZoom={22}
      scrollWheelZoom
      attributionControl={false}
      zoomControl={false}
      zoom={16}
    >
      <MapRecenter center={mapCenter} />
      {radiusM !== undefined && radiusM > 0 && (
        <Circle
          center={mapCenter}
          interactive={false}
          pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.08, weight: 2 }}
          radius={radiusM}
        />
      )}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" title="OpenStreetMap contributors">OpenStreetMap</a>'
        maxNativeZoom={19}
        maxZoom={22}
        url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
      />
      <BoundsReporter onChange={reportBounds} />
      <MapActions
        onLocationChange={setUserLocation}
        radiusM={radiusM}
        showOceanParkFocus={showOceanParkFocus}
      />
      {userLocation && (
        <CircleMarker
          center={userLocation}
          radius={8}
          pathOptions={{
            color: "#ffffff",
            fillColor: "#2563eb",
            fillOpacity: 1,
            weight: 3,
          }}
        />
      )}
      {businesses.filter(hasCoordinates).map((business) => (
        <Marker
          alt={`${getCategoryLabel(business)}: ${business.name}`}
          eventHandlers={isMobile ? { click: () => setSelectedBusiness(business) } : undefined}
          icon={businessMarkerIcon(business)}
          key={business.id}
          position={[business.lat, business.lng]}
          title={`${getCategoryLabel(business)} · ${business.name}`}
        >
          {!isMobile && (
            <Popup autoPanPaddingTopLeft={[8, 64]}>
              <BusinessPopupContent
                business={business}
                distanceOrigin={distanceOrigin}
                showActions={showPopupActions}
              />
            </Popup>
          )}
        </Marker>
      ))}
      <dialog
        aria-labelledby="mobile-marker-title"
        className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-background p-4 text-foreground shadow-2xl backdrop:bg-black/60 md:hidden"
        onCancel={(event) => {
          event.preventDefault();
          setSelectedBusiness(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setSelectedBusiness(null);
        }}
        ref={mobileDialogRef}
      >
        {selectedBusiness && (
          <>
            <div className="mb-2 flex justify-end">
              <Button
                aria-label="Đóng thông tin địa điểm"
                className="size-9 p-0"
                onClick={() => setSelectedBusiness(null)}
                size="icon"
                type="button"
                variant="ghost"
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </div>
            <BusinessPopupContent
              business={selectedBusiness}
              className="w-full"
              distanceOrigin={distanceOrigin}
              showActions={showPopupActions}
              titleId="mobile-marker-title"
            />
          </>
        )}
      </dialog>
    </MapContainer>
  );
}

function BusinessPopupContent({
  business,
  className = "w-72",
  distanceOrigin,
  showActions,
  titleId,
}: {
  business: LocatedBusiness;
  className?: string;
  distanceOrigin: [number, number] | null;
  showActions: boolean;
  titleId?: string;
}) {
  return (
    <div className={`${className} space-y-2 text-sm`}>
      <p className="text-xs font-semibold text-primary">{getCategoryLabel(business)}</p>
      <Link
        className="block font-semibold text-orange-700 hover:underline"
        href={`/businesses/${business.slug}`}
        id={titleId}
      >
        Tên quán: {business.name}
      </Link>
      {(getOpeningStatus(business.opening_status, business.is_open_now) !== "unknown" ||
        distanceOrigin != null) && (
        <div className="flex min-h-5 items-center justify-between gap-2">
          <OpeningStatusTag business={business} />
          {distanceOrigin && (
            <p className="text-right text-[11px] leading-4 text-gray-600">
              Cách bạn khoảng{" "}
              {formatDistance(
                distanceInMeters(distanceOrigin[0], distanceOrigin[1], business.lat, business.lng),
              )}
            </p>
          )}
        </div>
      )}
      <p className="text-xs leading-relaxed text-gray-700">
        <span className="font-semibold">Hình thức phục vụ:</span>{" "}
        {(business.service_modes ?? []).filter((mode) => mode !== "delivery").length > 0
          ? (business.service_modes ?? [])
              .filter((mode) => mode !== "delivery")
              .map((mode) => serviceModeLabels[mode])
              .join(", ")
          : "Chưa cập nhật"}
      </p>
      <p className="text-xs text-gray-700">
        <span className="font-semibold">Giá:</span>{" "}
        {formatBusinessPrice(business)}
      </p>
      {business.delivery_available === true && (
        <p className="text-xs leading-relaxed text-gray-700">
          <span className="font-semibold">Giao hàng:</span>{" "}
          {business.delivery_info || "Có nhận giao hàng"}
        </p>
      )}
      {business.address && (
        <p className="text-xs leading-relaxed text-gray-700">
          <span className="font-semibold">Địa chỉ:</span> {business.address}
        </p>
      )}
      {showActions && hasCoordinates(business) && (
        <>
          <div className="grid grid-cols-2 gap-2 border-t border-gray-200 pt-2">
            <Button asChild className="h-8 gap-1 px-2 text-xs" size="sm" variant="outline">
              <Link href={`/businesses/${business.slug}#menu`}>
                <Utensils aria-hidden="true" className="size-3.5 shrink-0" />
                Xem menu
              </Link>
            </Button>
            <Button asChild className="h-8 gap-1 px-2 text-xs" size="sm" variant="outline">
              <Link href={`/businesses/${business.slug}`}>
                <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                Chi tiết
              </Link>
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              asChild
              className="h-8 min-w-0 gap-1 whitespace-nowrap bg-white px-1 text-[10px] text-gray-800 hover:bg-gray-100 dark:bg-white dark:text-gray-800 dark:hover:bg-gray-100"
              size="sm"
              variant="outline"
            >
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${business.lat},${business.lng}`}
                rel="noreferrer"
                target="_blank"
              >
                <MapPinned aria-hidden="true" className="size-3.5 shrink-0" />
                Xem trên Google Maps
              </a>
            </Button>
            <DirectionsButton
              className="h-8 min-w-0 gap-1 whitespace-nowrap px-1 text-[10px]"
              lat={business.lat}
              lng={business.lng}
              size="sm"
            />
          </div>
        </>
      )}
    </div>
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

function hasCoordinates(business: Business): business is LocatedBusiness {
  return business.has_location && business.lat !== null && business.lng !== null;
}
