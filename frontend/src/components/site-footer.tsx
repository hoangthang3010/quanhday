import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>Quanh Đây · Khám phá dịch vụ quanh bạn</p>
        <div className="flex items-center gap-4">
          <Link className="hover:text-foreground" href="/search">Khám phá</Link>
          <span>© {new Date().getFullYear()} Quanh Đây</span>
        </div>
      </div>
    </footer>
  );
}
