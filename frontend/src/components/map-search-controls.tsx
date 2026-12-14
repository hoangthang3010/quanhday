"use client";

import { LocateFixed, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Area, BusinessFilters, Category } from "@/lib/types";

type Props = {
  filters: BusinessFilters;
  categories: Category[];
  areas: Area[];
  onChange: <K extends keyof BusinessFilters>(key: K, value: BusinessFilters[K]) => void;
  onUseMyLocation: () => void;
  onClearMyLocation: () => void;
};

export function MapSearchControls({
  filters,
  categories,
  areas,
  onChange,
  onUseMyLocation,
  onClearMyLocation,
}: Props) {
  const [open, setOpen] = useState(false);
  const activeFilterCount = [
    filters.lat !== undefined,
    filters.open_now === true,
    filters.category !== undefined,
    filters.min_price !== undefined,
    filters.max_price !== undefined,
    filters.area !== undefined,
    filters.sub_area !== undefined,
  ].filter(Boolean).length;

  return (
    <div className="w-72 max-w-[calc(100vw-2rem)]">
      <Button
        aria-expanded={open}
        className="ml-auto flex bg-background/95 shadow-md"
        onClick={() => setOpen((current) => !current)}
        type="button"
        variant="outline"
      >
        <SlidersHorizontal className="size-4" />
        Bộ lọc
        {activeFilterCount > 0 && (
          <span className="grid size-5 place-items-center rounded-full bg-primary text-xs text-primary-foreground">
            {activeFilterCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="mt-2 max-h-[300px] space-y-3 overflow-y-auto rounded-2xl border border-border bg-background/95 p-3 shadow-xl backdrop-blur">
          <div className="flex gap-2">
            <Button className="min-w-0 flex-1" onClick={onUseMyLocation} type="button" variant="secondary">
              <LocateFixed className="size-4" />
              {filters.lat !== undefined ? "Cập nhật vị trí" : "Gần tôi"}
            </Button>
            {filters.lat !== undefined && (
              <Button
                aria-label="Bỏ vị trí gần tôi"
                onClick={onClearMyLocation}
                size="icon"
                type="button"
                variant="ghost"
              >
                <X className="size-4" />
              </Button>
            )}
          </div>

          {filters.lat !== undefined && (
            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              Bán kính tìm kiếm
              <Select
                aria-label="Bán kính tìm kiếm trên bản đồ"
                className="h-10"
                onValueChange={(value) => onChange("radius_m", Number(value))}
                options={[
                  { value: "500", label: "500 m" },
                  { value: "1000", label: "1 km" },
                  { value: "3000", label: "3 km" },
                ]}
                value={String(filters.radius_m ?? 500)}
              />
            </label>
          )}

          <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm">
            <input
              checked={filters.open_now ?? false}
              className="size-4 accent-primary"
              onChange={(event) => onChange("open_now", event.target.checked ? true : undefined)}
              type="checkbox"
            />
            Đang mở cửa
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            Danh mục
            <Select
              aria-label="Danh mục trên bản đồ"
              className="h-10"
              onValueChange={(value) => onChange("category", value || undefined)}
              options={[
                { value: "", label: "Tất cả ăn uống" },
                ...categories.map((category) => ({ value: category.slug, label: category.name })),
              ]}
              value={filters.category ?? ""}
            />
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            Khu vực
            <Select
              aria-label="Khu vực trên bản đồ"
              className="h-10"
              onValueChange={(value) => onChange("area", value || undefined)}
              options={[
                { value: "", label: "Ocean Park" },
                ...areas.map((area) => ({ value: area.slug, label: area.name })),
              ]}
              value={filters.area ?? ""}
            />
          </label>

          <Input
            aria-label="Tòa nhà hoặc phân khu trên bản đồ"
            onChange={(event) => onChange("sub_area", event.target.value || undefined)}
            placeholder="Tòa / phân khu"
            value={filters.sub_area ?? ""}
          />

          <div className="flex gap-2">
            <Input
              aria-label="Giá thấp nhất trên bản đồ"
              min={0}
              onChange={(event) => onChange("min_price", event.target.value ? Number(event.target.value) : undefined)}
              placeholder="Giá từ"
              type="number"
              value={filters.min_price ?? ""}
            />
            <Input
              aria-label="Giá cao nhất trên bản đồ"
              min={0}
              onChange={(event) => onChange("max_price", event.target.value ? Number(event.target.value) : undefined)}
              placeholder="Giá đến"
              type="number"
              value={filters.max_price ?? ""}
            />
          </div>
        </div>
      )}
    </div>
  );
}
