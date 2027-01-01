import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>Quanh Đây · Khám phá dịch vụ quanh đây</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link className="hover:text-foreground" href="/suggestions/new">Đề xuất thêm dịch vụ</Link>
          <Link className="hover:text-foreground" href="/search">Khám phá</Link>
          <Link className="hover:text-foreground" href="/admin/login">Quản trị</Link>
          <span>© {new Date().getFullYear()} Quanh Đây</span>
        </div>
      </div>
    </footer>
  );
}
