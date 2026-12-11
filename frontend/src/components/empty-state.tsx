import { SearchX } from "lucide-react";

export function EmptyState({
  title = "Chưa tìm thấy địa điểm phù hợp",
  description = "Thử đổi từ khóa hoặc bộ lọc để xem thêm lựa chọn.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
        <SearchX className="size-6" />
      </span>
      <h2 className="mt-4 font-bold">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
