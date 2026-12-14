import type { Metadata } from "next";
import Link from "next/link";

import { BusinessProposalForm } from "@/components/business-proposal-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Đề xuất thêm quán",
  description: "Gửi thông tin địa điểm mới để Quanh Đây xem xét và phê duyệt.",
};

export default function NewBusinessSuggestionPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link className="text-sm font-medium text-muted-foreground hover:text-foreground" href="/">
          ← Quay lại trang chủ
        </Link>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight">Đề xuất thêm quán</h1>
        <p className="mb-6 mt-2 text-sm text-muted-foreground">
          Chia sẻ địa điểm mới. Nội dung sẽ được admin kiểm tra trước khi hiển thị.
        </p>
        <BusinessProposalForm />
      </main>
      <SiteFooter />
    </>
  );
}
