import type { MetadataRoute } from "next";

import { getBusinesses } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const firstPage = await getBusinesses({ area: "ocean-park", page: 1, page_size: 100 }, { revalidate: 300 });
  const pageCount = Math.ceil(firstPage.total / firstPage.page_size);
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      getBusinesses(
        { area: "ocean-park", page: index + 2, page_size: 100 },
        { revalidate: 300 },
      ),
    ),
  );
  const businesses = [firstPage, ...remainingPages].flatMap((page) => page.items);

  return [
    { url: siteUrl, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/search`, changeFrequency: "daily", priority: 0.8 },
    ...businesses.map((business) => ({
      url: `${siteUrl}/businesses/${business.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
