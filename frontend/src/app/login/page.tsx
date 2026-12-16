import Link from "next/link";

import { LoginForm } from "@/components/login-form";
import { SiteHeader } from "@/components/site-header";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = {
  title: "Đăng nhập",
  description: "Đăng nhập Quanh Đây để quản lý cơ sở kinh doanh.",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-4 py-12 sm:py-20">
        <Card>
          <CardContent className="p-6 sm:p-8">
            <p className="text-sm font-semibold text-primary">QUANH ĐÂY DÀNH CHO CHỦ QUÁN</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Quản lý cơ sở của bạn</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Tạo tài khoản để cập nhật thông tin, giờ mở cửa và menu.
            </p>
            <LoginForm />
            <Link className="mt-5 block text-center text-sm text-muted-foreground hover:text-foreground" href="/">
              Quay lại Quanh Đây
            </Link>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
