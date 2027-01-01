"use client";

import L from "leaflet";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Crosshair,
  Info,
  Layers,
  LocateFixed,
  Maximize2,
  MapPinned,
  Minimize2,
  Minus,
  Plus,
  Utensils,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DirectionsButton } from "@/components/directions-button";
import { getCategoryIcon } from "@/lib/category-icons";
import { Button } from "@/components/ui/button";
import {
  AttributionControl,
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

import type { Business } from "@/lib/types";
import {
  distanceInMeters,
  formatDistance,
  formatBusinessPrice,
  getBusinessBrandLogo,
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
const GROUPING_MIN_MARKER_COUNT = 400;
const GROUPING_AUTO_ENABLE_THRESHOLD = 1000;
const MAP_CONTROL_BUTTON_CLASS =
  "size-9 rounded-xl border border-border bg-background/95 p-0 shadow-md hover:bg-secondary";

function OpeningStatusTag({ business }: { business: Business }) {
  const status = getOpeningStatus(business.opening_status, business.is_open_now);
  if (status === "unknown") return null;

  return (
    <span className={`inline-flex shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-4 ${openingStatusBadgeClasses[status]}`}>
      {openingStatusLabels[status]}
    </span>
  );
}

function businessMarkerIcon(business: Business, groupSize = 1) {
  const brandLogo = getBusinessBrandLogo(business.name);
  const icon = brandLogo
    ? `<img src="${brandLogo}" alt="" />`
    : `<img src="${getCategoryIcon(business.category_slug)}" alt="" />`;
  const categoryStyle = CATEGORY_MARKER_STYLES[business.category_slug] ?? "default";
  const stateClass = getOpeningStatus(business.opening_status, business.is_open_now);

  return L.divIcon({
    className: "quanh-day-map-icon",
    html: `<span class="quanh-day-map-marker ${categoryStyle} ${stateClass}"><span class="quanh-day-map-marker-icon" aria-hidden="true">${icon}</span><span class="quanh-day-map-status ${stateClass}"></span>${groupSize > 1 ? `<span class="quanh-day-map-count" aria-hidden="true">${groupSize}</span>` : ""}<span class="quanh-day-map-name">${escapeHtml(business.name)}</span></span>`,
    iconSize: [44, 54],
    iconAnchor: [22, 54],
  });
}

function BoundsReporter({
  initialBounds,
  onChange,
}: {
  initialBounds?: MapBounds;
  onChange?: (bounds: MapBounds) => void;
}) {
  const ignoreAutoPanBoundsChange = useRef(false);
  const restoredInitialBounds = useRef(false);
  const map = useMapEvents({
    autopanstart: () => {
      ignoreAutoPanBoundsChange.current = true;
    },
    moveend: () => {
      if (ignoreAutoPanBoundsChange.current) {
        ignoreAutoPanBoundsChange.current = false;
        return;
      }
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
    if (!restoredInitialBounds.current && initialBounds) {
      restoredInitialBounds.current = true;
      map.fitBounds(
        [
          [initialBounds.south, initialBounds.west],
          [initialBounds.north, initialBounds.east],
        ],
        { animate: false },
      );
    }
    const bounds = map.getBounds();
    onChange?.({
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    });
  }, [initialBounds, map, onChange]);

  return null;
}

function ZoomReporter({ onChange }: { onChange: (zoom: number) => void }) {
  const map = useMap();
  useMapEvents({
    zoomend: () => onChange(map.getZoom()),
  });

  useEffect(() => onChange(map.getZoom()), [map, onChange]);

  return null;
}

function MapCenterReporter({ onChange }: { onChange: (center: [number, number]) => void }) {
  const map = useMap();
  const reportCenter = useCallback(() => {
    const center = map.getCenter();
    onChange([center.lat, center.lng]);
  }, [map, onChange]);

  useMapEvents({ moveend: reportCenter });
  useEffect(() => reportCenter(), [reportCenter]);

  return null;
}

function MapRecenter({
  center,
  focusOceanParkRequest,
}: {
  center: [number, number];
  focusOceanParkRequest: number;
}) {
  const map = useMap();
  const [latitude, longitude] = center;

  useEffect(() => {
    map.setView([latitude, longitude], map.getZoom(), { animate: false });
  }, [latitude, longitude, map]);

  useEffect(() => {
    if (focusOceanParkRequest === 0) return;
    map.fitBounds(OCEAN_PARK_BOUNDS, {
      padding: [32, 32],
      maxZoom: 16.5,
      animate: true,
    });
  }, [focusOceanParkRequest, map]);

  return null;
}

function MapActions({
  showOceanParkFocus,
  radiusM,
  onLocationChange,
  groupingEnabled,
  onGroupingChange,
  showGroupingToggle,
  isFullscreen,
  onFullscreenChange,
  missingLocationCount,
  missingLocationNoticeCollapsed,
  onMissingLocationInfoClick,
}: {
  showOceanParkFocus: boolean;
  radiusM?: number;
  onLocationChange: (location: [number, number]) => void;
  groupingEnabled: boolean;
  onGroupingChange: (enabled: boolean) => void;
  showGroupingToggle: boolean;
  isFullscreen: boolean;
  onFullscreenChange: (fullscreen: boolean) => void;
  missingLocationCount: number;
  missingLocationNoticeCollapsed: boolean;
  onMissingLocationInfoClick?: () => void;
}) {
  const map = useMap();
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const container = map.getContainer();
    container.classList.toggle("quanh-day-map-fullscreen", isFullscreen);
    const timer = window.setTimeout(() => map.invalidateSize({ animate: false }), 100);
    return () => {
      window.clearTimeout(timer);
      container.classList.remove("quanh-day-map-fullscreen");
    };
  }, [isFullscreen, map]);

  useEffect(() => {
    if (!isFullscreen) return;
    const originalOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onFullscreenChange(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFullscreen, onFullscreenChange]);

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
          <Button
            aria-label={isFullscreen ? "Thoát bản đồ toàn màn hình" : "Mở bản đồ toàn màn hình"}
            className={MAP_CONTROL_BUTTON_CLASS}
            onClick={(event) => {
              event.stopPropagation();
              onFullscreenChange(!isFullscreen);
            }}
            size="icon"
            title={isFullscreen ? "Thoát toàn màn hình" : "Mở toàn màn hình"}
            type="button"
            variant="outline"
          >
            {isFullscreen ? (
              <Minimize2 aria-hidden="true" className="size-4" />
            ) : (
              <Maximize2 aria-hidden="true" className="size-4" />
            )}
          </Button>
          {showGroupingToggle && (
            <Button
              aria-label={groupingEnabled ? "Bỏ gom điểm" : "Gom điểm"}
              aria-pressed={groupingEnabled}
              className={MAP_CONTROL_BUTTON_CLASS}
              onClick={(event) => {
                event.stopPropagation();
                onGroupingChange(!groupingEnabled);
              }}
              size="icon"
              title={groupingEnabled ? "Bỏ gom các địa điểm gần nhau" : "Gom các địa điểm gần nhau"}
              type="button"
              variant="outline"
            >
              <Layers aria-hidden="true" className="size-4" />
            </Button>
          )}
          <Button
            aria-label="Hiển thị vị trí hiện tại của bạn"
            aria-busy={locating}
            className={MAP_CONTROL_BUTTON_CLASS}
            disabled={locating}
            onClick={(event) => {
              event.stopPropagation();
              locateUser();
            }}
            title="Vị trí hiện tại"
            size="icon"
            type="button"
            variant="outline"
          >
            <LocateFixed className={`size-4 text-primary ${locating ? "animate-pulse" : ""}`} />
          </Button>
          {missingLocationNoticeCollapsed &&
            missingLocationCount > 0 &&
            onMissingLocationInfoClick && (
              <Button
                aria-label={`${missingLocationCount} địa điểm thiếu tọa độ`}
                className={`${MAP_CONTROL_BUTTON_CLASS} missing-location-info-fly-in`}
                onClick={(event) => {
                  event.stopPropagation();
                  onMissingLocationInfoClick();
                }}
                size="icon"
                title="Xem địa điểm thiếu tọa độ"
                type="button"
                variant="outline"
              >
                <Info aria-hidden="true" className="size-4" />
              </Button>
            )}
          <Button
            aria-label="Zoom in"
            className={MAP_CONTROL_BUTTON_CLASS}
            onClick={(event) => {
              event.stopPropagation();
              map.zoomIn();
            }}
            size="icon"
            title="Phóng to bản đồ"
            type="button"
            variant="outline"
          >
            <Plus className="size-4" />
          </Button>
          <Button
            aria-label="Zoom out"
            className={MAP_CONTROL_BUTTON_CLASS}
            onClick={(event) => {
              event.stopPropagation();
              map.zoomOut();
            }}
            size="icon"
            title="Thu nhỏ bản đồ"
            type="button"
            variant="outline"
          >
            <Minus className="size-4" />
          </Button>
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
              className="inline-flex size-7 items-center justify-center rounded-xl border border-border bg-background/75 text-primary shadow-sm transition-colors hover:bg-background/95"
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
  initialBounds,
  focusOceanParkRequest = 0,
  center,
  distanceFrom,
  radiusM,
  showOceanParkFocus = false,
  showPopupActions = true,
  missingLocationCount = 0,
  missingLocationNoticeCollapsed = false,
  onMissingLocationInfoClick,
  className,
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  initialBounds?: MapBounds;
  focusOceanParkRequest?: number;
  center?: [number, number];
  distanceFrom?: [number, number];
  radiusM?: number;
  showOceanParkFocus?: boolean;
  showPopupActions?: boolean;
  missingLocationCount?: number;
  missingLocationNoticeCollapsed?: boolean;
  onMissingLocationInfoClick?: () => void;
  className?: string;
}) {
  const mapCenter: [number, number] = center ?? [20.9955, 105.9455];
  const [viewportCenter, setViewportCenter] = useState<[number, number]>(() => mapCenter);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [zoom, setZoom] = useState(16);
  const [groupingEnabled, setGroupingEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState<LocatedBusiness | null>(null);
  const [selectedBusinessGroup, setSelectedBusinessGroup] = useState<LocatedBusiness[] | null>(null);
  const businessDialogRef = useRef<HTMLDialogElement>(null);
  const distanceOrigin = distanceFrom ?? userLocation;
  const reportBounds = useCallback((bounds: MapBounds) => onBoundsChange?.(bounds), [onBoundsChange]);
  const reportZoom = useCallback((nextZoom: number) => setZoom(nextZoom), []);
  const reportMapCenter = useCallback((nextCenter: [number, number]) => {
    setViewportCenter(nextCenter);
  }, []);
  const mappableBusinessCount = useMemo(
    () => businesses.filter(hasCoordinates).length,
    [businesses],
  );
  const groupingAvailable = mappableBusinessCount >= GROUPING_MIN_MARKER_COUNT;
  const groupingForcedByCount = mappableBusinessCount >= GROUPING_AUTO_ENABLE_THRESHOLD;
  const effectiveGroupingEnabled =
    groupingAvailable && (groupingEnabled || groupingForcedByCount);
  const businessGroups = useMemo(
    () =>
      effectiveGroupingEnabled
        ? groupBusinessesByLocation(businesses, zoom)
        : businesses.filter(hasCoordinates).map((business) => [business]),
    [businesses, effectiveGroupingEnabled, zoom],
  );

  useEffect(() => {
    const dialog = businessDialogRef.current;
    if (!dialog) return;
    if (selectedBusinessGroup && !dialog.open) {
      dialog.showModal();
    } else if (!selectedBusinessGroup && dialog.open) {
      dialog.close();
    }
  }, [selectedBusinessGroup]);

  return (
    <>
      <MapContainer
        center={mapCenter}
        className={`h-full min-h-[420px] w-full ${className ?? "rounded-2xl"}`}
        maxZoom={22}
        scrollWheelZoom
        attributionControl={false}
        zoomControl={false}
        zoom={16}
      >
        <MapRecenter center={mapCenter} focusOceanParkRequest={focusOceanParkRequest} />
        {radiusM !== undefined && radiusM > 0 && (
          <Circle
            center={mapCenter}
            interactive={false}
            pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.08, weight: 2 }}
            radius={radiusM}
          />
        )}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" title="OpenStreetMap contributors">OSM</a> contributors'
          maxNativeZoom={19}
          maxZoom={22}
          url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
        />
        <BoundsReporter initialBounds={initialBounds} onChange={reportBounds} />
        <ZoomReporter onChange={reportZoom} />
        <MapCenterReporter onChange={reportMapCenter} />
        <MapActions
          groupingEnabled={effectiveGroupingEnabled}
          onLocationChange={setUserLocation}
          onGroupingChange={setGroupingEnabled}
          isFullscreen={isFullscreen}
          onFullscreenChange={setIsFullscreen}
          missingLocationCount={missingLocationCount}
          missingLocationNoticeCollapsed={missingLocationNoticeCollapsed}
          onMissingLocationInfoClick={onMissingLocationInfoClick}
          radiusM={radiusM}
          showGroupingToggle={groupingAvailable && !groupingForcedByCount}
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
        {businessGroups.map((group) => {
          const business = group[0];
          const groupTitle = group.length > 1
            ? `${group.length} địa điểm gần nhau`
            : `${getCategoryLabel(business)} · ${business.name}`;
          return (
            <Marker
              alt={groupTitle}
              eventHandlers={{
                click: () => {
                  setSelectedBusinessGroup(group);
                  setSelectedBusiness(group.length === 1 ? business : null);
                },
              }}
              icon={businessMarkerIcon(business, group.length)}
              key={business.id}
              position={[business.lat, business.lng]}
              zIndexOffset={Math.max(
                0,
                100_000 -
                  Math.round(
                    distanceInMeters(
                      viewportCenter[0],
                      viewportCenter[1],
                      business.lat,
                      business.lng,
                    ) * 100,
                  ),
              )}
              title={groupTitle}
            />
          );
        })}
      </MapContainer>
      <dialog
        aria-labelledby="business-dialog-title"
        className={`fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-border bg-background p-4 text-foreground shadow-2xl backdrop:bg-black/60 ${selectedBusinessGroup && !selectedBusiness ? "overflow-hidden" : "overflow-y-auto"}`}
        onCancel={(event) => {
          event.preventDefault();
          setSelectedBusiness(null);
          setSelectedBusinessGroup(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setSelectedBusiness(null);
            setSelectedBusinessGroup(null);
          }
        }}
        ref={businessDialogRef}
      >
        {selectedBusiness ? (
          <>
            <div className="mb-2 flex justify-between">
              {selectedBusinessGroup && selectedBusinessGroup.length > 1 ? (
                <Button
                  className="h-9 gap-1 px-2"
                  onClick={() => setSelectedBusiness(null)}
                  type="button"
                  variant="ghost"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  Chọn địa điểm khác
                </Button>
              ) : <span />}
              <Button
                aria-label="Đóng thông tin địa điểm"
                className="size-9 p-0"
                onClick={() => {
                  setSelectedBusiness(null);
                  setSelectedBusinessGroup(null);
                }}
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
              titleId="business-dialog-title"
            />
          </>
        ) : selectedBusinessGroup ? (
          <BusinessGroupSelector
            businesses={selectedBusinessGroup}
            onSelect={setSelectedBusiness}
            onClose={() => {
              setSelectedBusiness(null);
              setSelectedBusinessGroup(null);
            }}
            titleId="business-dialog-title"
          />
        ) : null}
      </dialog>
    </>
  );
}

function BusinessGroupSelector({
  businesses,
  onSelect,
  onClose,
  titleId,
}: {
  businesses: LocatedBusiness[];
  onSelect: (business: LocatedBusiness) => void;
  onClose?: () => void;
  titleId?: string;
}) {
  return (
    <div className="w-full space-y-2">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold" id={titleId}>
          Có {businesses.length} địa điểm gần nhau. Chọn một địa điểm:
        </p>
        {onClose && (
          <Button
            aria-label="Đóng danh sách địa điểm"
            className="size-8 shrink-0 p-0"
            onClick={onClose}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        )}
      </div>
      <ul className="max-h-[calc(85dvh-6rem)] space-y-1 overflow-y-auto overscroll-contain pr-1">
        {businesses.map((business, index) => (
          <li key={business.id}>
            <Button
              className="h-auto w-full justify-start whitespace-normal px-3 py-2 text-left"
              onClick={(event) => {
                event.stopPropagation();
                onSelect(business);
              }}
              type="button"
              variant="ghost"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{business.name}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {[business.address || business.sub_area, business.category_name || getCategoryLabel(business)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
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

function groupBusinessesByLocation(businesses: Business[], zoom: number): LocatedBusiness[][] {
  const groups = new Map<string, LocatedBusiness[]>();
  const worldPixelSize = 256 * 2 ** zoom;
  const clusterPixelSize = 32;

  for (const business of businesses) {
    if (!hasCoordinates(business)) continue;
    const latitude = Math.max(-85.05112878, Math.min(85.05112878, business.lat));
    const latitudeRadians = (latitude * Math.PI) / 180;
    const x = ((business.lng + 180) / 360) * worldPixelSize;
    const y =
      ((1 -
        Math.log(
          (1 + Math.sin(latitudeRadians)) / (1 - Math.sin(latitudeRadians)),
        ) /
          (2 * Math.PI)) /
        2) *
      worldPixelSize;
    const key = `${Math.floor(x / clusterPixelSize)},${Math.floor(y / clusterPixelSize)}`;
    const group = groups.get(key);
    if (group) {
      group.push(business);
    } else {
      groups.set(key, [business]);
    }
  }

  return Array.from(groups.values());
}
