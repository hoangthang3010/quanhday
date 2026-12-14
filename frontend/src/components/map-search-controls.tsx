"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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
    <div aria-label="Bộ lọc bản đồ" className="flex flex-wrap items-center justify-end gap-1.5" role="group">
      <Button
        aria-pressed={filters.open_now ?? false}
        aria-label="Chỉ hiện quán đang mở"
        className={`${fieldClassName} px-2.5`}
        onClick={() => onChange("open_now", filters.open_now ? undefined : true)}
        type="button"
        variant={filters.open_now ? "secondary" : "outline"}
      >
        {filters.open_now ? "Đang mở" : "Mở cửa"}
      </Button>

      <div
        aria-label="Danh mục trên bản đồ"
        className={`${fieldClassName} flex items-center gap-1 px-1.5`}
        role="group"
      >
        <span className="text-[11px] font-medium text-muted-foreground">Loại</span>
        <Select
          aria-label="Danh mục trên bản đồ"
          className="h-8 w-[5.5rem] border-0 bg-transparent px-1 text-xs shadow-none"
          containerClassName="w-[5.5rem]"
          onValueChange={(value) => onChange("category", value || undefined)}
          options={[
            { value: "", label: "Tất cả" },
            ...categories.map((category) => ({ value: category.slug, label: category.name })),
          ]}
          value={filters.category ?? ""}
        />
      </div>

      <Input
        aria-label="Tòa nhà hoặc phân khu trên bản đồ"
        className={`${fieldClassName} w-28 px-2.5 text-xs`}
        onChange={(event) => onChange("sub_area", event.target.value || undefined)}
        placeholder="Tòa / khu"
        value={filters.sub_area ?? ""}
      />
    </div>
  );
}
