import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BusinessProposalForm } from "@/components/business-proposal-form";
import { MobileBackButton } from "@/components/mobile-back-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getBusiness, getBusinessMenu, isNotFound } from "@/lib/api";
import type { Business, MenuItem } from "@/lib/types";

export const metadata: Metadata = {
  title: "Góp ý chỉnh sửa thông tin",
  description: "Gửi thông tin cập nhật về địa điểm để admin xem xét.",
  robots: { index: false, follow: false },
};

export default async function SuggestBusinessEditPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let business: Business;
  let menu: MenuItem[];
  try {
    business = await getBusiness(slug);
    menu = await getBusinessMenu(business.id);
  } catch (error) {
    if (isNotFound(error)) notFound();
    throw error;
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <MobileBackButton fallbackHref={`/businesses/${business.slug}`} />
        <Link
          className="hidden text-sm font-medium text-muted-foreground hover:text-foreground sm:inline"
          href={`/businesses/${business.slug}`}
        >
          ← Quay lại {business.name}
        </Link>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight">Góp ý chỉnh sửa</h1>
        <p className="mb-6 mt-2 text-sm text-muted-foreground">
          Đề xuất cập nhật cho {business.name}. Thông tin chỉ thay đổi sau khi admin duyệt.
        </p>
        <BusinessProposalForm business={business} menu={menu} />
      </main>
      <SiteFooter />
    </>
  );
}
