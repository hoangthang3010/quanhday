"use client";

import { AlertCircle, ChevronDown, LocateFixed, Map as MapIcon, Minus, Search, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

import { BusinessCard } from "@/components/business-card";
import { getCategoryIcon } from "@/lib/category-icons";
import { EmptyState } from "@/components/empty-state";
import { MapShell } from "@/components/map-shell";
import { MapSearchControls } from "@/components/map-search-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getAreas, getBusinesses, getCategories } from "@/lib/api";
import type { Area, BusinessFilters, BusinessPage, Category } from "@/lib/types";
import { getGeolocationErrorMessage } from "@/lib/utils";

type Props = {
  initialFilters: BusinessFilters;
  initialView: "list" | "map";
};

type MapBounds = { west: number; south: number; east: number; north: number };

function hasTextSearch(filters: BusinessFilters) {
  return Boolean(filters.q?.trim() || filters.menu_q?.trim());
}

function withoutMapBounds(filters: BusinessFilters) {
  const next = { ...filters };
  delete next.west;
  delete next.south;
  delete next.east;
  delete next.north;
  return next;
}

function areaIsInOceanPark(slug: string | undefined, areas: Area[]) {
  if (!slug) return true;
  const root = areas.find((area) => area.slug === "ocean-park");
  let current = areas.find((area) => area.slug === slug);
  if (slug === "ocean-park") return true;
  if (!root || !current) return false;

  for (let depth = 0; current && depth <= areas.length; depth += 1) {
    if (current.id === root.id) return true;
    current = areas.find((area) => area.id === current?.parent_id);
  }
  return false;
}

export function SearchExplorer({
  initialFilters,
  initialView,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [filters, setFilters] = useState<BusinessFilters>(() =>
    hasTextSearch(initialFilters) ? withoutMapBounds(initialFilters) : initialFilters,
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [results, setResults] = useState<BusinessPage | null>(null);
  const [mapBusinesses, setMapBusinesses] = useState<BusinessPage["items"]>([]);
  const [view, setView] = useState<"list" | "map">(initialView);
  const [mapFocusRequest, setMapFocusRequest] = useState(
    initialView === "map" && hasTextSearch(initialFilters) && initialFilters.lat === undefined ? 1 : 0,
  );
  const [showAdditionalFilters, setShowAdditionalFilters] = useState(false);
  const [showMissingLocationDialog, setShowMissingLocationDialog] = useState(false);
  const [missingLocationNoticeCollapsed, setMissingLocationNoticeCollapsed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const missingLocationDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getCategories(), getAreas()])
      .then(([categoryRows, areaRows]) => {
        if (!active) return;
        setCategories(categoryRows);
        setAreas(areaRows);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setMetadataError(cause instanceof Error ? cause.message : "Không tải được danh mục và khu vực.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      getBusinesses(filters, { signal: controller.signal })
        .then((response) => setResults(response))
        .catch((cause: unknown) => {
          if (cause instanceof DOMException && cause.name === "AbortError") return;
          setError(cause instanceof Error ? cause.message : "Không tải được danh sách cơ sở.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) {
        if (value === undefined || value === null || value === "") continue;
        if (
          (key === "area" && value === "ocean-park") ||
          (key === "sort" && value === "name") ||
          (key === "page" && value === 1) ||
          (key === "page_size" && value === 24)
        ) {
          continue;
        }
        params.set(key, String(value));
      }
      if (view !== "map") params.set("view", view);

      const query = params.toString();
      const nextUrl = query ? `${pathname}?${query}` : pathname;
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        router.replace(nextUrl, { scroll: false });
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [filters, pathname, router, view]);

  useEffect(() => {
    const dialog = missingLocationDialogRef.current;
    if (!dialog) return;
    if (showMissingLocationDialog && !dialog.open) {
      dialog.showModal();
    } else if (!showMissingLocationDialog && dialog.open) {
      dialog.close();
    }
  }, [showMissingLocationDialog]);

  useEffect(() => {
    const searchAcrossArea = hasTextSearch(filters);
    const hasMapBounds =
      filters.west !== undefined &&
      filters.south !== undefined &&
      filters.east !== undefined &&
      filters.north !== undefined;
    if (view !== "map" || (!searchAcrossArea && !hasMapBounds)) {
      return;
    }

    const controller = new AbortController();
    const mapFilters = searchAcrossArea ? withoutMapBounds(filters) : filters;
    const loadMapBusinesses = async () => {
      try {
        const pageSize = 100;
        const firstPage = await getBusinesses(
          { ...mapFilters, page: 1, page_size: pageSize },
          { signal: controller.signal },
        );
        const pageCount = Math.ceil(firstPage.total / pageSize);
        const remainingPages = await Promise.all(
          Array.from({ length: pageCount - 1 }, (_, index) =>
            getBusinesses(
              { ...mapFilters, page: index + 2, page_size: pageSize },
              { signal: controller.signal },
            ),
          ),
        );

        if (!controller.signal.aborted) {
          setMapBusinesses([
            ...firstPage.items,
            ...remainingPages.flatMap((page) => page.items),
          ]);
        }
      } catch (cause: unknown) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Không tải được toàn bộ điểm trên bản đồ.");
        }
      }
    };

    void loadMapBusinesses();
    return () => controller.abort();
  }, [filters, view]);

  const categoryOptions = useMemo(() => {
    const availableCategories = categories.filter((category) => !category.coming_soon);
    const categoriesById = new Map(availableCategories.map((category) => [category.id, category]));
    return availableCategories.map((category) => {
      const parent = category.parent_id ? categoriesById.get(category.parent_id) : undefined;
      return {
        value: category.slug,
        label: parent ? `${parent.name} · ${category.name}` : category.name,
        icon: getCategoryIcon(category.slug),
      };
    });
  }, [categories]);
  const showOceanParkFocus = useMemo(
    () => areaIsInOceanPark(filters.area, areas),
    [areas, filters.area],
  );
  const pageCount = results ? Math.max(1, Math.ceil(results.total / results.page_size)) : 1;
  const initialBounds =
    filters.west !== undefined &&
    filters.south !== undefined &&
    filters.east !== undefined &&
    filters.north !== undefined
      ? {
          west: filters.west,
          south: filters.south,
          east: filters.east,
          north: filters.north,
        }
      : undefined;

  const updateFilter = useCallback(
    <K extends keyof BusinessFilters>(key: K, value: BusinessFilters[K]) => {
      setFilters((current) => ({ ...current, [key]: value, page: 1 }));
    },
    [],
  );

  const handleMapBounds = useCallback((bounds: MapBounds) => {
    setFilters((current) => {
      if (hasTextSearch(current)) return current;
      if (
        current.west !== undefined &&
        Math.abs(current.west - bounds.west) < 0.0001 &&
        Math.abs((current.south ?? 0) - bounds.south) < 0.0001 &&
        Math.abs((current.east ?? 0) - bounds.east) < 0.0001 &&
        Math.abs((current.north ?? 0) - bounds.north) < 0.0001
      ) {
        return current;
      }
      return { ...current, ...bounds, page: 1 };
    });
  }, []);

  const handleSearchQueryChange = (query: string) => {
    setFilters((current) => ({
      ...withoutMapBounds(current),
      q: query.trim() ? query : undefined,
      menu_q: undefined,
      page: 1,
    }));
    if (view === "map" && filters.lat === undefined) {
      setMapFocusRequest((request) => request + 1);
    }
  };

  const useMyLocation = () => {
    setLocationError(null);
    if (!navigator.geolocation) {
      const message = "Trình duyệt này chưa hỗ trợ định vị.";
      setLocationError(message);
      toast.error(message);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setFilters((current) => {
          const next = { ...current };
          delete next.west;
          delete next.south;
          delete next.east;
          delete next.north;
          return {
            ...next,
            lat: coords.latitude,
            lng: coords.longitude,
            radius_m: 500,
            sort: "distance",
            page: 1,
          };
        });
        toast.success("Đã bật tìm kiếm gần vị trí của bạn.");
      },
      (error) => {
        const message = getGeolocationErrorMessage(error);
        setLocationError(message);
        toast.error(message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const clearMyLocation = () => {
    setFilters((current) => {
      const next = { ...current };
      delete next.lat;
      delete next.lng;
      delete next.radius_m;
      return { ...next, sort: "name", page: 1 };
    });
  };

  const showBusinessesWithoutLocation = () => {
    setFilters((current) => {
      const next = { ...current };
      delete next.lat;
      delete next.lng;
      delete next.radius_m;
      delete next.west;
      delete next.south;
      delete next.east;
      delete next.north;
      return { ...next, has_location: false, sort: "name", page: 1 };
    });
    setShowMissingLocationDialog(false);
    setView("list");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-8 pt-3 sm:px-6 sm:pb-14 sm:pt-12">
      <div className="max-w-3xl">
        <Badge className="bg-primary/10 text-primary">OCEAN PARK · GIA LÂM</Badge>
        <p className="mt-2 text-sm text-muted-foreground sm:text-base">
          Tìm quán ăn, cửa hàng và dịch vụ quanh đây.
        </p>
      </div>

      <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm sm:gap-3 sm:p-4 lg:grid-cols-12 lg:items-center">
        <div className="col-span-2 flex min-w-0 items-center gap-2 lg:col-span-6">
          <label className="relative min-w-0 flex-1">
            <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Tìm theo tên hoặc địa chỉ"
              className="pl-11"
              onChange={(event) => handleSearchQueryChange(event.target.value)}
              placeholder="Tên địa điểm, dịch vụ, địa chỉ..."
              value={filters.q ?? filters.menu_q ?? ""}
            />
          </label>
          <Button
            className="shrink-0"
            onClick={useMyLocation}
            type="button"
            variant={filters.lat !== undefined ? "default" : "outline"}
          >
            <LocateFixed className="size-4" />
            {filters.lat !== undefined ? "Đang tìm gần bạn" : "Gần tôi"}
          </Button>
        </div>
        <div className="col-span-2 flex gap-2 lg:col-span-3">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Giá từ</span>
            <Input
              aria-label="Giá thấp nhất"
              min={0}
              onChange={(event) => updateFilter("min_price", event.target.value ? Number(event.target.value) : undefined)}
              placeholder="Giá từ"
              type="number"
              value={filters.min_price ?? ""}
            />
          </label>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Giá đến</span>
            <Input
              aria-label="Giá cao nhất"
              min={0}
              onChange={(event) => updateFilter("max_price", event.target.value ? Number(event.target.value) : undefined)}
              placeholder="Giá đến"
              type="number"
              value={filters.max_price ?? ""}
            />
          </label>
        </div>
        <Button
          aria-controls="additional-search-filters"
          aria-expanded={showAdditionalFilters}
          className="col-span-2 justify-between lg:col-span-3"
          onClick={() => setShowAdditionalFilters((current) => !current)}
          type="button"
          variant="outline"
        >
          Bộ lọc khác
          <ChevronDown
            aria-hidden="true"
            className={`size-4 transition-transform ${showAdditionalFilters ? "rotate-180" : ""}`}
          />
        </Button>
        <div
          className={showAdditionalFilters ? "col-span-full grid gap-3 md:grid-cols-2 lg:col-span-12 lg:grid-cols-4 xl:grid-cols-5" : "hidden"}
          id="additional-search-filters"
        >
          <Select
            aria-label="Danh mục"
            onValueChange={(value) => updateFilter("category", value || undefined)}
            options={[
              { value: "", label: "Tất cả địa điểm" },
              ...categoryOptions,
            ]}
            value={filters.category ?? ""}
          />
          <Input
            aria-label="Tòa nhà hoặc phân khu"
            onChange={(event) => updateFilter("sub_area", event.target.value || undefined)}
            placeholder="Tòa / phân khu"
            value={filters.sub_area ?? ""}
          />
          <label className="flex h-12 cursor-pointer items-center gap-2 rounded-xl border border-input bg-background px-4 text-sm shadow-sm transition-colors hover:border-primary/35">
            <input
              checked={filters.open_now ?? false}
              className="size-4 cursor-pointer accent-primary"
              onChange={(event) => updateFilter("open_now", event.target.checked ? true : undefined)}
              type="checkbox"
            />
            Đang mở cửa
          </label>
          <Select
            aria-label="Khu vực"
            onValueChange={(value) => updateFilter("area", value || undefined)}
            options={[
              { value: "", label: "Ocean Park" },
              ...areas.map((area) => ({ value: area.slug, label: area.name })),
            ]}
            value={filters.area ?? ""}
          />
        </div>
        {filters.lat !== undefined && (
          <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-12">
            <span className="text-sm text-muted-foreground">Bán kính</span>
            <Select
              aria-label="Bán kính tìm kiếm"
              className="h-10 w-auto min-w-28"
              containerClassName="w-auto"
              clearable={false}
              onValueChange={(value) => updateFilter("radius_m", Number(value))}
              options={[
                { value: "500", label: "500 m" },
                { value: "1000", label: "1 km" },
                { value: "3000", label: "3 km" },
              ]}
              value={String(filters.radius_m ?? 500)}
            />
            <Button onClick={clearMyLocation} type="button" variant="ghost">
              <X className="size-4" /> Bỏ vị trí
            </Button>
          </div>
        )}
        {locationError && <p className="col-span-2 text-sm text-destructive md:col-span-2 xl:col-span-5">{locationError}</p>}
      </div>

      {metadataError && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {metadataError}
        </div>
      )}
      {filters.has_location === false && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3 text-sm">
          <span>Đang xem các cơ sở chưa có tọa độ.</span>
          <Button onClick={() => updateFilter("has_location", undefined)} size="sm" variant="ghost">Xóa bộ lọc</Button>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:mt-8 sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">
            {loading ? "Đang tìm địa điểm..." : `${results?.total ?? 0} địa điểm phù hợp`}
            {filters.lat !== undefined && results && results.missing_location_count > 0 && filters.has_location !== false
              ? ` · ${results.missing_location_count} địa điểm thiếu tọa độ không nằm trong kết quả gần bạn`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex rounded-xl border border-border p-1" role="group" aria-label="Chế độ xem">
            <Button
              aria-pressed={view === "list"}
              className="h-8 px-3"
              onClick={() => setView("list")}
              size="sm"
              variant={view === "list" ? "secondary" : "ghost"}
            >
              <SlidersHorizontal className="size-4" /> Danh sách
            </Button>
            <Button
              aria-pressed={view === "map"}
              className="h-8 px-3"
              onClick={() => setView("map")}
              size="sm"
              variant={view === "map" ? "secondary" : "ghost"}
            >
              <MapIcon className="size-4" /> Bản đồ
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
          <AlertCircle className="size-4 shrink-0" /> {error}
        </div>
      )}

      <div className="mt-2 sm:mt-5">
        {view === "map" ? (
          <MapShell
            businesses={mapBusinesses}
            center={filters.lat !== undefined && filters.lng !== undefined ? [filters.lat, filters.lng] : undefined}
            distanceFrom={filters.lat !== undefined && filters.lng !== undefined ? [filters.lat, filters.lng] : undefined}
            focusOceanParkRequest={mapFocusRequest}
            initialBounds={initialBounds}
            onBoundsChange={handleMapBounds}
            radiusM={filters.lat !== undefined ? filters.radius_m : undefined}
            showOceanParkFocus={showOceanParkFocus}
            missingLocationCount={
              filters.has_location === false ? 0 : results?.missing_location_count ?? 0
            }
            missingLocationNoticeCollapsed={missingLocationNoticeCollapsed}
            onMissingLocationInfoClick={() => setShowMissingLocationDialog(true)}
            bleedOnMobile
            controls={
              <div className="flex flex-col items-center gap-2">
                <MapSearchControls
                  categories={categories.filter((category) => !category.coming_soon)}
                  filters={filters}
                  onChange={updateFilter}
                />
                {results &&
                  results.missing_location_count > 0 &&
                  filters.has_location !== false &&
                  !missingLocationNoticeCollapsed && (
                    <div className="flex items-center gap-1">
                      <Button
                        aria-haspopup="dialog"
                        className="border-amber-300/70 bg-amber-50/50 text-amber-950 shadow-md backdrop-blur-md hover:bg-amber-100/70 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-100 dark:hover:bg-amber-900/70"
                        onClick={() => setShowMissingLocationDialog(true)}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        <AlertCircle aria-hidden="true" className="size-4" />
                        {results.missing_location_count} địa điểm thiếu tọa độ
                      </Button>
                      <Button
                        aria-label="Thu nhỏ thông báo địa điểm thiếu tọa độ"
                        className="size-9 shrink-0 rounded-xl border border-amber-300/70 bg-amber-50/50 p-0 shadow-md backdrop-blur-md hover:bg-amber-100/70 dark:border-amber-900 dark:bg-amber-950/50 dark:hover:bg-amber-900/70"
                        onClick={() => setMissingLocationNoticeCollapsed(true)}
                        size="icon"
                        title="Thu nhỏ thông báo"
                        type="button"
                        variant="outline"
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </Button>
                    </div>
                )}
              </div>
            }
          />
        ) : loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {Array.from({ length: 6 }, (_, index) => <Skeleton className="h-36 rounded-2xl" key={index} />)}
          </div>
        ) : results?.items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {results.items.map((business) => (
              <BusinessCard
                business={business}
                distanceFrom={
                  filters.lat !== undefined && filters.lng !== undefined
                    ? { lat: filters.lat, lng: filters.lng }
                    : undefined
                }
                key={business.id}
              />
            ))}
          </div>
        ) : !error ? (
          <EmptyState
            title={filters.has_location === false ? "Không còn địa điểm thiếu tọa độ" : undefined}
            description={filters.has_location === false ? "Tất cả địa điểm hiện có đã được định vị." : undefined}
          />
        ) : null}
      </div>

      {view === "list" && results && pageCount > 1 && (
        <div className="mt-7 flex items-center justify-center gap-3">
          <Button
            disabled={filters.page === 1 || loading}
            onClick={() => updateFilter("page", Math.max(1, (filters.page ?? 1) - 1))}
            variant="outline"
          >
            Trang trước
          </Button>
          <span className="text-sm text-muted-foreground">Trang {filters.page} / {pageCount}</span>
          <Button
            disabled={(filters.page ?? 1) >= pageCount || loading}
            onClick={() => updateFilter("page", (filters.page ?? 1) + 1)}
            variant="outline"
          >
            Trang sau
          </Button>
        </div>
      )}

      <dialog
        aria-describedby="missing-location-description"
        aria-labelledby="missing-location-title"
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-background p-5 text-foreground shadow-2xl backdrop:bg-black/60"
        onCancel={(event) => {
          event.preventDefault();
          setShowMissingLocationDialog(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setShowMissingLocationDialog(false);
          }
        }}
        ref={missingLocationDialogRef}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold" id="missing-location-title">Địa điểm chưa có tọa độ</h2>
            <p className="mt-2 text-sm text-muted-foreground" id="missing-location-description">
              Có thêm <strong>{results?.missing_location_count ?? 0} địa điểm chưa có tọa độ</strong>, nên chưa hiển thị trên bản đồ.
            </p>
          </div>
          <Button
            aria-label="Đóng thông báo"
            className="size-9 shrink-0 p-0"
            onClick={() => setShowMissingLocationDialog(false)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setShowMissingLocationDialog(false)} type="button" variant="ghost">
            Đóng
          </Button>
          <Button onClick={showBusinessesWithoutLocation} type="button">
            Xem danh sách
          </Button>
        </div>
      </dialog>
    </div>
  );
}
