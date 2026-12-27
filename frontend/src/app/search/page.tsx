import type { Metadata } from "next";

import { SearchExplorer } from "@/components/search-explorer";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Tìm quán ăn, cửa hàng và dịch vụ tại Ocean Park",
  description: "Tìm quán ăn, cửa hàng và dịch vụ tại Vinhomes Ocean Park, Gia Lâm.",
  alternates: { canonical: "/search" },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const firstValue = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

  return (
    <>
      <SiteHeader />
      <main>
        <SearchExplorer
          initialArea={firstValue(params.area) ?? "ocean-park"}
          initialCategory={firstValue(params.category)}
          initialMenuQuery={firstValue(params.menu_q)}
          initialQuery={firstValue(params.q)}
        />
      </main>
      <SiteFooter />
    </>
  );
}
