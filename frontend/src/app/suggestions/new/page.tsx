import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MapPin, Sparkles } from "lucide-react";

import { BusinessProposalForm } from "@/components/business-proposal-form";
import { MobileBackButton } from "@/components/mobile-back-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Đề xuất thêm dịch vụ",
  description: "Gửi thông tin địa điểm mới để Quanh Đây xem xét và phê duyệt.",
  robots: { index: false, follow: false },
};

export default function NewBusinessSuggestionPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-7 sm:px-6 sm:py-12">
        <MobileBackButton fallbackHref="/" />
        <Button asChild className="-ml-3 hidden sm:inline-flex" variant="ghost">
          <Link href="/">
            <ArrowLeft className="size-4" />
            Trang chủ
          </Link>
        </Button>
        <div className="mb-7 mt-5">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold uppercase tracking-wide text-secondary-foreground">
            <Sparkles className="size-3.5" />
            Cùng cộng đồng LocalHub
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Đề xuất thêm dịch vụ
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            Chia sẻ địa điểm yêu thích để mọi người quanh Ocean Park dễ tìm thấy.
          </p>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5 text-primary" />
            Bạn có thể gửi đề xuất ngay cả khi chưa biết chính xác vị trí.
          </p>
        </div>
        <BusinessProposalForm />
      </main>
      <SiteFooter />
    </>
  );
}
