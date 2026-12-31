"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export function MobileBackButton({ fallbackHref }: { fallbackHref: string }) {
  const router = useRouter();

  return (
    <Button
      aria-label="Quay lại"
      className="sm:hidden"
      onClick={() => {
        if (window.history.length > 1) {
          router.back();
        } else {
          router.push(fallbackHref);
        }
      }}
      size="sm"
      type="button"
      variant="outline"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Quay lại
    </Button>
  );
}
