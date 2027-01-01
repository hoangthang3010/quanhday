"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

import { Button } from "@/components/ui/button";

export function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const updateVisibility = () => setVisible(window.scrollY > 400);
    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateVisibility);
  }, []);

  if (!visible) return null;

  return (
    <Button
      aria-label="Lên đầu trang"
      className="fixed bottom-20 right-4 z-[1300] size-11 rounded-full bg-background/90 p-0 shadow-lg backdrop-blur-sm sm:bottom-6 sm:right-6"
      onClick={() => {
        const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth";
        window.scrollTo({ top: 0, behavior });
      }}
      size="icon"
      title="Lên đầu trang"
      type="button"
      variant="outline"
    >
      <ArrowUp aria-hidden="true" className="size-5" />
    </Button>
  );
}
