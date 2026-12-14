"use client";

import { LocateFixed, X } from "lucide-react";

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

const fieldClassName = "h-10 rounded-xl border border-border bg-background/95 shadow-md";

export function MapSearchControls({
  filters,
  categories,
  areas,
  onChange,
  onUseMyLocation,
  onClearMyLocation,
}: Props) {
  return (
    <div aria-label="Bộ lọc bản đồ" className="flex flex-wrap items-center gap-2" role="group">
      <Button
        className={`${fieldClassName} px-3`}
        onClick={onUseMyLocation}
        type="button"
        variant={filters.lat !== undefined ? "secondary" : "outline"}
      >
        <LocateFixed className="size-4" />
        {filters.lat !== undefined ? "Gần bạn" : "Gần tôi"}
      </Button>

      {filters.lat !== undefined && (
        <Button
          aria-label="Bỏ vị trí gần tôi"
          className={`${fieldClassName} px-2`}
          onClick={onClearMyLocation}
          type="button"
          variant="outline"
        >
          <X className="size-4" />
        </Button>
      )}

      <div
        aria-label="Bán kính tìm kiếm trên bản đồ"
        className={`${fieldClassName} flex items-center gap-1 px-2`}
        role="group"
      >
        <span className="whitespace-nowrap text-xs font-medium text-muted-foreground">Bán kính</span>
        <Select
          aria-label="Bán kính tìm kiếm trên bản đồ"
          className="h-9 w-[4.5rem] border-0 bg-transparent px-1 text-xs shadow-none"
          containerClassName="w-[4.5rem]"
          disabled={filters.lat === undefined}
          onValueChange={(value) => onChange("radius_m", Number(value))}
          options={[
            { value: "500", label: "500 m" },
            { value: "1000", label: "1 km" },
            { value: "3000", label: "3 km" },
          ]}
          value={String(filters.radius_m ?? 500)}
        />
      </div>

      <Button
        aria-pressed={filters.open_now ?? false}
        className={`${fieldClassName} px-3`}
        onClick={() => onChange("open_now", filters.open_now ? undefined : true)}
        type="button"
        variant={filters.open_now ? "secondary" : "outline"}
      >
        Đang mở cửa
      </Button>

      <div
        aria-label="Danh mục trên bản đồ"
        className={`${fieldClassName} flex items-center gap-1 px-2`}
        role="group"
      >
        <span className="text-xs font-medium text-muted-foreground">Nhóm</span>
        <Select
          aria-label="Danh mục trên bản đồ"
          className="h-9 w-[8rem] border-0 bg-transparent px-1 text-xs shadow-none"
          containerClassName="w-[8rem]"
          onValueChange={(value) => onChange("category", value || undefined)}
          options={[
            { value: "", label: "Tất cả ăn uống" },
            ...categories.map((category) => ({ value: category.slug, label: category.name })),
          ]}
          value={filters.category ?? ""}
        />
      </div>

      <div
        aria-label="Khu vực trên bản đồ"
        className={`${fieldClassName} flex items-center gap-1 px-2`}
        role="group"
      >
        <span className="text-xs font-medium text-muted-foreground">Khu vực</span>
        <Select
          aria-label="Khu vực trên bản đồ"
          className="h-9 w-[6.5rem] border-0 bg-transparent px-1 text-xs shadow-none"
          containerClassName="w-[6.5rem]"
          onValueChange={(value) => onChange("area", value || undefined)}
          options={[
            { value: "", label: "Ocean Park" },
            ...areas.map((area) => ({ value: area.slug, label: area.name })),
          ]}
          value={filters.area ?? ""}
        />
      </div>

      <Input
        aria-label="Tòa nhà hoặc phân khu trên bản đồ"
        className={`${fieldClassName} w-36 px-3 text-xs`}
        onChange={(event) => onChange("sub_area", event.target.value || undefined)}
        placeholder="Tòa / phân khu"
        value={filters.sub_area ?? ""}
      />

      <Input
        aria-label="Giá thấp nhất trên bản đồ"
        className={`${fieldClassName} w-24 px-3 text-xs`}
        min={0}
        onChange={(event) => onChange("min_price", event.target.value ? Number(event.target.value) : undefined)}
        placeholder="Giá từ"
        type="number"
        value={filters.min_price ?? ""}
      />

      <Input
        aria-label="Giá cao nhất trên bản đồ"
        className={`${fieldClassName} w-24 px-3 text-xs`}
        min={0}
        onChange={(event) => onChange("max_price", event.target.value ? Number(event.target.value) : undefined)}
        placeholder="Giá đến"
        type="number"
        value={filters.max_price ?? ""}
      />
    </div>
  );
}
