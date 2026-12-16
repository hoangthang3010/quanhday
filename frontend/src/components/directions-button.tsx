"use client";

import { useState } from "react";
import { LoaderCircle, Navigation } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  getGeolocationErrorMessage,
  googleMapsDirectionsUrl,
  googleMapsDirectionsUrlFrom,
} from "@/lib/utils";

export function DirectionsButton({
  lat,
  lng,
  size,
  className,
}: {
  lat: number;
  lng: number;
  size?: "default" | "sm";
  className?: string;
}) {
  const [locating, setLocating] = useState(false);

  const openDirections = () => {
    const fallbackUrl = googleMapsDirectionsUrl(lat, lng);
    const mapsWindow = window.open(fallbackUrl, "_blank");
    if (!mapsWindow) {
      toast.error("Trình duyệt đã chặn cửa sổ Google Maps. Hãy cho phép mở cửa sổ bật lên rồi thử lại.");
      return;
    }
    mapsWindow.opener = null;
    if (!navigator.geolocation) {
      toast.info("Google Maps đã mở điểm đến. Trình duyệt này không hỗ trợ định vị để tự điền điểm xuất phát.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        mapsWindow.location.replace(
          googleMapsDirectionsUrlFrom(lat, lng, {
            lat: coords.latitude,
            lng: coords.longitude,
          }),
        );
        setLocating(false);
      },
      (error) => {
        setLocating(false);
        toast.info(`Google Maps đã mở điểm đến. ${getGeolocationErrorMessage(error)}`);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  };

  return (
    <Button className={className} onClick={openDirections} size={size} type="button">
      {locating ? (
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      ) : (
        <Navigation aria-hidden="true" className="size-4" />
      )}
      {locating ? "Đang lấy vị trí..." : "Chỉ đường"}
    </Button>
  );
}
