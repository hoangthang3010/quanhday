"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted || !resolvedTheme) {
    return <Button aria-label="Đổi giao diện" className="size-10 p-0" variant="ghost" />;
  }

  const isDark = resolvedTheme === "dark";
  return (
    <Button
      aria-label={isDark ? "Bật giao diện sáng" : "Bật giao diện tối"}
      className="size-10 p-0"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      variant="ghost"
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}
