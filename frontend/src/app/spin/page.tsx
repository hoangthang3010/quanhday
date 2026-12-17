import type { Metadata } from "next";

import { FoodRoulette } from "@/components/food-roulette";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Vòng quay chọn món ăn",
  description: "Không biết ăn gì thì để tôi. Quay vòng xoay để chọn ngẫu nhiên một loại món ăn.",
};

export default function SpinPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <FoodRoulette />
      </main>
      <SiteFooter />
    </>
  );
}
