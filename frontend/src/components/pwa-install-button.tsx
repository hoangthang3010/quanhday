"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";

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
      aria-label={isInstalled ? "Ứng dụng đã được cài đặt" : "Cài ứng dụng"}
      className="gap-1.5 px-2 sm:px-3"
      disabled={isInstalled}
      onClick={installApp}
      size="sm"
      title={isInstalled ? "Ứng dụng đã được cài đặt" : "Cài ứng dụng"}
      type="button"
      variant="outline"
    >
      <Download aria-hidden="true" className="size-4" />
      {isInstalled ? "Đã cài" : "Cài app"}
    </Button>
  );
}
