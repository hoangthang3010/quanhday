"use client";

import { AlertCircle, LocateFixed, Map as MapIcon, Search, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { BusinessCard } from "@/components/business-card";
import { EmptyState } from "@/components/empty-state";
import { MapShell } from "@/components/map-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getAreas, getBusinesses, getCategories } from "@/lib/api";
import type { Area, BusinessFilters, BusinessPage, Category } from "@/lib/types";

type Props = {
  initialQuery?: string;
  initialCategory?: string;
  initialArea?: string;
};

type MapBounds = { west: number; south: number; east: number; north: number };

export function SearchExplorer({ initialQuery = "", initialCategory = "", initialArea = "" }: Props) {
  const [filters, setFilters] = useState<BusinessFilters>({
    q: initialQuery,
    category: initialCategory,
    area: initialArea,
    sort: "name",
    page: 1,
    page_size: 24,
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [results, setResults] = useState<BusinessPage | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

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

  const foodCategory = categories.find((category) => category.slug === "an-uong");
  const foodSubcategories = useMemo(
    () => categories.filter((category) => category.parent_id === foodCategory?.id && !category.coming_soon),
    [categories, foodCategory?.id],
  );
  const pageCount = results ? Math.max(1, Math.ceil(results.total / results.page_size)) : 1;

  const updateFilter = useCallback(
    <K extends keyof BusinessFilters>(key: K, value: BusinessFilters[K]) => {
      setFilters((current) => ({ ...current, [key]: value, page: 1 }));
    },
    [],
  );

  const handleMapBounds = useCallback((bounds: MapBounds) => {
    setFilters((current) => {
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
            radius_m: 3000,
            sort: "distance",
            page: 1,
          };
        });
        toast.success("Đã bật tìm kiếm gần vị trí của bạn.");
      },
      () => {
        const message = "Không lấy được vị trí. Hãy cấp quyền định vị hoặc thử lại.";
        setLocationError(message);
        toast.error(message);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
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
    setView("list");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12">
      <div className="max-w-3xl">
        <Badge className="bg-primary/10 text-primary">OCEAN PARK · GIA LÂM</Badge>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Tìm một nơi thật hợp gu</h1>
        <p className="mt-2 text-muted-foreground">Khám phá quán ăn, cà phê và những địa điểm quanh bạn.</p>
      </div>

      <div className="mt-7 grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm md:grid-cols-2 xl:grid-cols-5">
        <label className="relative xl:col-span-2">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Tìm theo tên hoặc địa chỉ"
            className="pl-11"
            onChange={(event) => updateFilter("q", event.target.value || undefined)}
            placeholder="Tên quán, món ăn, địa chỉ..."
            value={filters.q ?? ""}
          />
        </label>
        <select
          aria-label="Danh mục"
          className="h-12 rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(event) => updateFilter("category", event.target.value || undefined)}
          value={filters.category ?? ""}
        >
          <option value="">Tất cả ăn uống</option>
          {foodSubcategories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
        </select>
        <select
          aria-label="Khu vực"
          className="h-12 rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(event) => updateFilter("area", event.target.value || undefined)}
          value={filters.area ?? ""}
        >
          <option value="">Ocean Park</option>
          {areas.map((area) => <option key={area.id} value={area.slug}>{area.name}</option>)}
        </select>
        <Input
          aria-label="Tòa nhà hoặc phân khu"
          onChange={(event) => updateFilter("sub_area", event.target.value || undefined)}
          placeholder="Tòa / phân khu"
          value={filters.sub_area ?? ""}
        />
        <label className="flex h-12 items-center gap-2 rounded-xl border border-input px-3 text-sm">
          <input
            checked={filters.open_now ?? false}
            className="size-4 accent-primary"
            onChange={(event) => updateFilter("open_now", event.target.checked ? true : undefined)}
            type="checkbox"
          />
          Đang mở cửa
        </label>
        <div className="flex gap-2 xl:col-span-2">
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
        <div className="flex flex-wrap gap-2 xl:col-span-3">
          <Button onClick={useMyLocation} type="button" variant={filters.lat !== undefined ? "default" : "outline"}>
            <LocateFixed className="size-4" /> {filters.lat !== undefined ? "Đang tìm gần bạn" : "Gần tôi"}
          </Button>
          {filters.lat !== undefined && (
            <Button onClick={clearMyLocation} type="button" variant="ghost"><X className="size-4" /> Bỏ vị trí</Button>
          )}
          {locationError && <p className="self-center text-sm text-destructive">{locationError}</p>}
        </div>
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
      {results && view === "map" && results.missing_location_count > 0 && filters.has_location !== false && (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Có thêm <strong>{results.missing_location_count} quán chưa có tọa độ</strong>, nên chưa hiển thị trên bản đồ.
          </p>
          <Button onClick={showBusinessesWithoutLocation} size="sm" variant="outline">
            Xem danh sách quán đó
          </Button>
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {loading ? "Đang tìm địa điểm..." : `${results?.total ?? 0} địa điểm phù hợp`}
            {filters.lat !== undefined && results && results.missing_location_count > 0 && filters.has_location !== false
              ? ` · ${results.missing_location_count} quán thiếu tọa độ không nằm trong kết quả gần bạn`
              : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="sort-order">Sắp xếp</label>
          <select
            className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
            id="sort-order"
            onChange={(event) => updateFilter("sort", event.target.value as BusinessFilters["sort"])}
            value={filters.sort ?? "name"}
          >
            <option value="name">Tên quán</option>
            <option value="newest">Mới cập nhật</option>
            {filters.lat !== undefined && <option value="distance">Gần nhất</option>}
          </select>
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

      <div className="mt-5">
        {view === "map" ? (
          <MapShell
            businesses={results?.items ?? []}
            center={filters.lat !== undefined && filters.lng !== undefined ? [filters.lat, filters.lng] : undefined}
            onBoundsChange={handleMapBounds}
          />
        ) : loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {Array.from({ length: 6 }, (_, index) => <Skeleton className="h-36 rounded-2xl" key={index} />)}
          </div>
        ) : results?.items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {results.items.map((business) => <BusinessCard business={business} key={business.id} />)}
          </div>
        ) : !error ? (
          <EmptyState
            title={filters.has_location === false ? "Không còn quán thiếu tọa độ" : undefined}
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
    </div>
  );
}
