"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowDownToLine, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function PwaInstallButton() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [didInstall, setDidInstall] = useState(false);
  const isStandalone = useSyncExternalStore(
    (onStoreChange) => {
      const mediaQuery = window.matchMedia("(display-mode: standalone)");
      mediaQuery.addEventListener("change", onStoreChange);
      return () => mediaQuery.removeEventListener("change", onStoreChange);
    },
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => false,
  );
  const isInstalled = isStandalone || didInstall;

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setDidInstall(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const installApp = async () => {
    if (!installPrompt) {
      const isIos =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      window.alert(
        isIos
          ? 'Để cài ứng dụng trên iPhone, hãy mở trang này bằng Safari, chạm nút Chia sẻ rồi chọn "Thêm vào màn hình chính".'
          : /Android/i.test(navigator.userAgent)
            ? 'Để cài ứng dụng trên Android, hãy mở menu của Chrome rồi chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".'
            : 'Mở menu của trình duyệt rồi chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".',
      );
      return;
    }

    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (outcome === "accepted") setDidInstall(true);
    } catch (error) {
      console.error("Could not open the PWA installation prompt.", error);
      window.alert("Không thể mở lời nhắc cài đặt. Vui lòng thử lại sau.");
    }
  };

  return (
    <Button
      aria-label="Cài ứng dụng"
      className="h-9 w-9 gap-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
      onClick={installApp}
      size="sm"
      title="Cài ứng dụng"
      type="button"
      variant="outline"
    >
      <span aria-hidden="true" className="relative inline-flex size-5 shrink-0 items-center justify-center">
        <Smartphone className="size-5" />
        <ArrowDownToLine className="absolute -bottom-1 -right-1 size-3 rounded-sm bg-background text-primary" />
      </span>
      <span className="hidden sm:inline">Cài app</span>
    </Button>
  );
}
