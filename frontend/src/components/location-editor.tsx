"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { toast } from "sonner";

import { searchAddresses } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { AddressResult } from "@/lib/types";

const LocationPickerMap = dynamic(
  () => import("@/components/location-picker-map").then((module) => module.LocationPickerMap),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-xl" /> },
);

export function LocationEditor({
  lat,
  lng,
  address,
  onChange,
  onAddressChange,
}: {
  lat: number | null;
  lng: number | null;
  address?: string | null;
  onChange: (lat: number | null, lng: number | null) => void;
  onAddressChange?: (address: string) => void;
}) {
  const [query, setQuery] = useState(address ?? "");
  const [results, setResults] = useState<AddressResult[]>([]);
  const [pastedCoordinates, setPastedCoordinates] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [focusKey, setFocusKey] = useState(0);

  const search = async () => {
    if (query.trim().length < 3) {
      toast.error("Nhập ít nhất 3 ký tự để tìm địa chỉ.");
      return;
    }
    setSearching(true);
    try {
      const response = await searchAddresses(query.trim());
      setResults(response.results);
      if (response.results.length === 0) toast.info("Không tìm thấy địa chỉ phù hợp.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tìm địa chỉ.");
    } finally {
      setSearching(false);
    }
  };

  const focusMap = () => setFocusKey((current) => current + 1);

  const pasteCoordinates = () => {
    const values = pastedCoordinates.split(",").map((part) => Number(part.trim()));
    if (
      values.length !== 2 ||
      !Number.isFinite(values[0]) ||
      !Number.isFinite(values[1]) ||
      values[0] < -90 ||
      values[0] > 90 ||
      values[1] < -180 ||
      values[1] > 180 ||
      (values[0] === 0 && values[1] === 0)
    ) {
      toast.error("Tọa độ cần theo dạng lat, lng và nằm trong phạm vi hợp lệ.");
      return;
    }
    onChange(values[0], values[1]);
    focusMap();
    toast.success("Đã cập nhật tọa độ.");
  };

  const locateCurrentPosition = () => {
    if (!navigator.geolocation) {
      toast.error("Trình duyệt không hỗ trợ lấy vị trí hiện tại.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange(coords.latitude, coords.longitude);
        focusMap();
        setLocating(false);
        toast.success("Đã ghim vị trí hiện tại.");
      },
      (error) => {
        setLocating(false);
        toast.error(
          error.code === error.PERMISSION_DENIED
            ? "Bạn chưa cấp quyền truy cập vị trí."
            : "Không lấy được vị trí hiện tại. Vui lòng thử lại hoặc ghim trên bản đồ.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
    );
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-background p-4 sm:p-5">
      <div>
        <h3 className="font-semibold">Vị trí trên bản đồ</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Chạm vào bản đồ để đặt ghim, kéo ghim để chỉnh vị trí, hoặc tìm địa chỉ để chọn kết quả.
        </p>
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        Địa chỉ
        <Input
          aria-label="Địa chỉ hoặc tìm địa điểm"
          autoComplete="street-address"
          maxLength={2000}
          onChange={(event) => {
            setQuery(event.target.value);
            setResults([]);
            onAddressChange?.(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void search();
            }
          }}
          placeholder="Nhập địa chỉ, sau đó chọn Tìm địa chỉ"
          value={query}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button disabled={searching} onClick={() => void search()} type="button" variant="outline">
          <Search className="size-4" />
          {searching ? "Đang tìm..." : "Tìm địa chỉ"}
        </Button>
        <Button
          disabled={locating}
          onClick={locateCurrentPosition}
          type="button"
          variant="outline"
        >
          <LocateFixed className={`size-4 ${locating ? "animate-pulse" : ""}`} />
          {locating ? "Đang xác định..." : "Vị trí hiện tại"}
        </Button>
      </div>
      {results.length > 0 && (
        <ul className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-border bg-card p-2">
          <li className="px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Chọn địa chỉ phù hợp
          </li>
          {results.map((result) => (
            <li key={`${result.lat},${result.lng}`}>
              <Button
                className="h-auto w-full justify-start whitespace-normal px-3 py-2 text-left font-normal leading-relaxed"
                onClick={() => {
                  onChange(result.lat, result.lng);
                  focusMap();
                  onAddressChange?.(result.display_name);
                  setQuery(result.display_name);
                  setResults([]);
                }}
                type="button"
                variant="ghost"
              >
                {result.display_name}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Dán tọa độ lat, lng"
          className="sm:flex-1"
          onChange={(event) => setPastedCoordinates(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              pasteCoordinates();
            }
          }}
          placeholder="Hoặc dán tọa độ, ví dụ: 20.9955, 105.9455"
          value={pastedCoordinates}
        />
        <Button onClick={pasteCoordinates} type="button" variant="outline">
          <MapPin className="size-4" />
          Dùng tọa độ
        </Button>
      </div>
      <LocationPickerMap
        focusKey={focusKey}
        lat={lat}
        lng={lng}
        onChange={(nextLat, nextLng) => onChange(nextLat, nextLng)}
      />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {lat !== null && lng !== null ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : "Chưa ghim vị trí"}
        </span>
        {lat !== null && lng !== null && (
          <Button className="h-auto px-2 py-1" onClick={() => onChange(null, null)} type="button" variant="link">
            Xóa tọa độ
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Tìm địa chỉ dùng OpenStreetMap Nominatim. Bản đồ © OpenStreetMap contributors.
      </p>
    </section>
  );
}
