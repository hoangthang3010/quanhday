import Link from "next/link";

import { LoginForm } from "@/components/login-form";
import { SiteHeader } from "@/components/site-header";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = {
  title: "Đăng nhập quản trị",
  description: "Đăng nhập khu vực quản trị Quanh Đây.",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-4 py-12 sm:py-20">
        <Card>
          <CardContent className="p-6 sm:p-8">
            <p className="text-sm font-semibold text-primary">KHU VỰC QUẢN TRỊ</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Đăng nhập admin</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Dành riêng cho tài khoản quản trị viên.
            </p>
            <LoginForm adminOnly />
            <Link className="mt-5 block text-center text-sm text-muted-foreground hover:text-foreground" href="/">
              Quay lại Quanh Đây
            </Link>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
