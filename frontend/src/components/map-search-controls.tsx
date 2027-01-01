"use client";

import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getCategoryIcon } from "@/lib/category-icons";
import type { BusinessFilters, Category } from "@/lib/types";

type Props = {
  filters: BusinessFilters;
  categories: Category[];
  onChange: <K extends keyof BusinessFilters>(key: K, value: BusinessFilters[K]) => void;
};

const fieldClassName = "h-9 rounded-xl border border-border bg-background/95 shadow-md";

export function MapSearchControls({
  filters,
  categories,
  onChange,
}: Props) {
  return (
    <div aria-label="Bộ lọc bản đồ" className="flex flex-wrap items-center justify-center gap-1" role="group">
      <label
        className={`${fieldClassName} flex cursor-pointer items-center gap-1.5 px-2`}
        title="Chỉ hiện địa điểm đang mở"
      >
        <input
          aria-label="Chỉ hiện địa điểm đang mở"
          checked={filters.open_now ?? false}
          className="size-3.5 accent-primary"
          onChange={(event) => onChange("open_now", event.target.checked ? true : undefined)}
          type="checkbox"
        />
        <span className="whitespace-nowrap text-xs font-medium">
          {filters.open_now ? "Đang mở" : "Mở cửa"}
        </span>
      </label>

      <div
        aria-label="Danh mục trên bản đồ"
        className={`${fieldClassName} flex items-center gap-0.5 px-1`}
        role="group"
      >
        <span className="text-[11px] font-medium text-muted-foreground">Loại</span>
        <Select
          aria-label="Danh mục trên bản đồ"
          className="h-7 w-36 border-0 bg-transparent px-1 text-xs shadow-none"
          containerClassName="w-36"
          centered
          keepOpenOnMapInteraction
          onValueChange={(value) => onChange("category", value || undefined)}
          options={[
            { value: "", label: "Tất cả địa điểm" },
            ...categories.map((category) => ({
              value: category.slug,
              label: category.parent_id
                ? `${categories.find((parent) => parent.id === category.parent_id)?.name ?? ""} · ${category.name}`
                : category.name,
              icon: getCategoryIcon(category.slug),
            })),
          ]}
          value={filters.category ?? ""}
        />
      </div>

      <Input
        aria-label="Tòa nhà hoặc phân khu trên bản đồ"
        className={`${fieldClassName} w-20 px-2 text-xs`}
        onChange={(event) => onChange("sub_area", event.target.value || undefined)}
        placeholder="Tòa/khu"
        value={filters.sub_area ?? ""}
      />
    </div>
  );
}
