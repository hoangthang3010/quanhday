"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { MapPin, Search } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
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
  const { api } = useAuth();
  const [query, setQuery] = useState(address ?? "");
  const [results, setResults] = useState<AddressResult[]>([]);
  const [pastedCoordinates, setPastedCoordinates] = useState("");
  const [searching, setSearching] = useState(false);

  const search = async () => {
    if (query.trim().length < 3) {
      toast.error("Nhập ít nhất 3 ký tự để tìm địa chỉ.");
      return;
    }
    setSearching(true);
    try {
      const response = await api<{ results: AddressResult[]; attribution: string }>(
        `/geocoding/search?q=${encodeURIComponent(query.trim())}`,
      );
      setResults(response.results);
      if (response.results.length === 0) toast.info("Không tìm thấy địa chỉ phù hợp.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tìm địa chỉ.");
    } finally {
      setSearching(false);
    }
  };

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
    toast.success("Đã cập nhật tọa độ.");
  };

  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <div>
        <h3 className="font-semibold">Vị trí trên bản đồ</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Chọn điểm trên bản đồ, tìm bằng Nominatim hoặc dán lat, lng. Bản đồ © OpenStreetMap.
        </p>
      </div>
      <div className="flex gap-2">
        <Input
          aria-label="Tìm địa chỉ"
          onChange={(event) => {
            setQuery(event.target.value);
            onAddressChange?.(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void search();
            }
          }}
          placeholder="Tìm địa chỉ..."
          value={query}
        />
        <Button disabled={searching} onClick={() => void search()} type="button" variant="outline">
          <Search className="size-4" />
          Tìm
        </Button>
      </div>
      {results.length > 0 && (
        <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-border p-2">
          {results.map((result) => (
            <li key={`${result.lat},${result.lng}`}>
              <Button
                className="h-auto w-full justify-start whitespace-normal px-3 py-2 text-left font-normal leading-relaxed"
                onClick={() => {
                  onChange(result.lat, result.lng);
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
      <div className="flex gap-2">
        <Input
          aria-label="Dán tọa độ lat, lng"
          onChange={(event) => setPastedCoordinates(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              pasteCoordinates();
            }
          }}
          placeholder="Ví dụ: 20.9955, 105.9455"
          value={pastedCoordinates}
        />
        <Button onClick={pasteCoordinates} type="button" variant="outline">
          <MapPin className="size-4" />
          Áp dụng
        </Button>
      </div>
      <LocationPickerMap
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
    </section>
  );
}
