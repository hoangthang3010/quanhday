"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState } from "react";
import { LocateFixed, LoaderCircle, MapPin, Search } from "lucide-react";
import { toast } from "sonner";

import { searchAddresses, suggestAddresses } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { AddressResult } from "@/lib/types";
import { getGeolocationErrorMessage } from "@/lib/utils";

const LocationPickerMap = dynamic(
  () => import("@/components/location-picker-map").then((module) => module.LocationPickerMap),
  { ssr: false, loading: () => <Skeleton className="h-[420px] w-full rounded-2xl md:h-[560px]" /> },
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
  const [suggestions, setSuggestions] = useState<AddressResult[]>([]);
  const [isTypingAddress, setIsTypingAddress] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const [suggestionLoaded, setSuggestionLoaded] = useState(false);
  const [pastedCoordinates, setPastedCoordinates] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const addressInputId = useId();
  const suggestionsId = useId();
  const suggestionRequestRef = useRef<AbortController | null>(null);
  const selectedAddressRef = useRef<string | null>(null);
  const lastSuggestionRequestAt = useRef(0);

  useEffect(() => {
    const normalizedQuery = query.trim();
    suggestionRequestRef.current?.abort();

    if (
      !isTypingAddress ||
      normalizedQuery.length < 3 ||
      normalizedQuery === selectedAddressRef.current
    ) {
      return;
    }

    const controller = new AbortController();
    suggestionRequestRef.current = controller;
    let throttleTimer: number | undefined;
    const debounceTimer = window.setTimeout(() => {
      const delay = Math.max(0, 1000 - (Date.now() - lastSuggestionRequestAt.current));
      throttleTimer = window.setTimeout(() => {
        lastSuggestionRequestAt.current = Date.now();
        setSuggestionLoading(true);
        void suggestAddresses(normalizedQuery, { signal: controller.signal })
          .then((response) => {
            if (!controller.signal.aborted) setSuggestions(response.results);
          })
          .catch((error: unknown) => {
            if (controller.signal.aborted) return;
            setSuggestions([]);
            setSuggestionError(
              error instanceof Error ? error.message : "Không tải được gợi ý địa chỉ.",
            );
          })
          .finally(() => {
            if (controller.signal.aborted) return;
            setSuggestionLoaded(true);
            setSuggestionLoading(false);
          });
      }, delay);
    }, 350);

    return () => {
      window.clearTimeout(debounceTimer);
      if (throttleTimer !== undefined) window.clearTimeout(throttleTimer);
      controller.abort();
    };
  }, [isTypingAddress, query]);

  const search = async () => {
    if (query.trim().length < 3) {
      toast.error("Nhập ít nhất 3 ký tự để tìm địa chỉ.");
      return;
    }
    suggestionRequestRef.current?.abort();
    setSuggestions([]);
    setIsTypingAddress(false);
    setSuggestionLoading(false);
    setSuggestionError(null);
    setSuggestionLoaded(false);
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
  const setPosition = (latitude: number, longitude: number) => {
    onChange(latitude, longitude);
    setLocationError(null);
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
    setPosition(values[0], values[1]);
    focusMap();
    toast.success("Đã cập nhật tọa độ.");
  };

  const locateCurrentPosition = () => {
    if (!navigator.geolocation) {
      const message = "Trình duyệt không hỗ trợ lấy vị trí hiện tại.";
      setLocationError(message);
      return;
    }

    setLocationError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition(coords.latitude, coords.longitude);
        focusMap();
        setLocating(false);
        toast.success("Đã ghim vị trí hiện tại.");
      },
      (error) => {
        setLocating(false);
        const message = getGeolocationErrorMessage(error);
        setLocationError(message);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
    );
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-background p-4 sm:p-5">
      <div>
        <h3 className="font-semibold">Vị trí trên bản đồ</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Chạm vào bản đồ để đặt ghim, kéo ghim để chỉnh vị trí hoặc tìm địa chỉ để chọn kết quả.
        </p>
      </div>
      <div className="space-y-1.5">
        <label className="block text-sm font-medium" htmlFor={addressInputId}>
          Địa chỉ
        </label>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Input
              aria-autocomplete="list"
              aria-expanded={suggestions.length > 0}
              aria-label="Địa chỉ hoặc tìm địa điểm"
              aria-controls={suggestions.length > 0 ? suggestionsId : undefined}
              autoComplete="street-address"
              className={suggestionLoading ? "pr-10" : undefined}
              id={addressInputId}
              maxLength={2000}
              onChange={(event) => {
                selectedAddressRef.current = null;
                setIsTypingAddress(true);
                setQuery(event.target.value);
                setResults([]);
                setSuggestions([]);
                setSuggestionError(null);
                setSuggestionLoaded(false);
                setSuggestionLoading(false);
                onAddressChange?.(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void search();
                }
              }}
              placeholder="Nhập địa chỉ để xem gợi ý"
              value={query}
            />
            {suggestionLoading && (
              <LoaderCircle className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            )}
            {suggestions.length > 0 && (
              <ul
                aria-label="Gợi ý địa chỉ"
                className="absolute left-0 right-0 top-full z-[2100] mt-1 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-border bg-card p-2 shadow-xl"
                id={suggestionsId}
                role="listbox"
              >
                {suggestions.map((suggestion) => (
                  <li key={`${suggestion.lat},${suggestion.lng}`}>
                    <Button
                      aria-selected={false}
                      className="h-auto w-full justify-start whitespace-normal px-3 py-2 text-left font-normal leading-relaxed"
                      onClick={() => {
                        selectedAddressRef.current = suggestion.display_name;
                        setIsTypingAddress(false);
                        setPosition(suggestion.lat, suggestion.lng);
                        focusMap();
                        onAddressChange?.(suggestion.display_name);
                        setQuery(suggestion.display_name);
                        setSuggestions([]);
                        setSuggestionError(null);
                        setSuggestionLoaded(false);
                      }}
                      role="option"
                      type="button"
                      variant="ghost"
                    >
                      {suggestion.display_name}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button
            aria-label={searching ? "Đang tìm địa chỉ" : "Tìm địa chỉ"}
            className="size-12 shrink-0 p-0"
            disabled={searching}
            onClick={() => void search()}
            type="button"
            variant="outline"
          >
            {searching ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <Search aria-hidden="true" className="size-4" />
            )}
          </Button>
        </div>
      </div>
      {suggestionError && (
        <p className="text-sm text-destructive" role="status">
          {suggestionError} Bạn vẫn có thể bấm nút kính lúp để thử tìm kiếm chính xác.
        </p>
      )}
      {suggestionLoaded && suggestions.length === 0 && !suggestionError && (
        <p className="text-sm text-muted-foreground" role="status">
          Chưa có gợi ý phù hợp. Hãy thử tìm kiếm bằng nút kính lúp.
        </p>
      )}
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
                  selectedAddressRef.current = result.display_name;
                  setIsTypingAddress(false);
                  setPosition(result.lat, result.lng);
                  focusMap();
                  onAddressChange?.(result.display_name);
                  setQuery(result.display_name);
                  setResults([]);
                  setSuggestions([]);
                  setSuggestionError(null);
                  setSuggestionLoaded(false);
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
      {locationError && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
          {locationError}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex min-w-0 flex-1 gap-2">
          <Input
            aria-label="Dán tọa độ lat, lng"
            className="min-w-0 flex-1"
            onChange={(event) => setPastedCoordinates(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                pasteCoordinates();
              }
            }}
            placeholder="Tọa độ, ví dụ: 20.9955, 105.9455"
            value={pastedCoordinates}
          />
          <Button
            aria-label="Dùng tọa độ"
            className="size-12 shrink-0 p-0"
            onClick={pasteCoordinates}
            type="button"
            variant="outline"
          >
            <MapPin aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <Button
          className="shrink-0"
          disabled={locating}
          onClick={locateCurrentPosition}
          type="button"
          variant="outline"
        >
          <LocateFixed className={`size-4 ${locating ? "animate-pulse" : ""}`} />
          {locating ? "Đang xác định..." : "Vị trí hiện tại"}
        </Button>
      </div>
      <div className="relative h-[420px] w-full overflow-hidden rounded-2xl border border-border">
        <LocationPickerMap
          focusKey={focusKey}
          lat={lat}
          lng={lng}
          onChange={setPosition}
        />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {lat !== null && lng !== null ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : "Chưa ghim vị trí"}
        </span>
        {lat !== null && lng !== null && (
          <Button className="h-auto px-2 py-1" onClick={() => {
            onChange(null, null);
            setLocationError(null);
          }} type="button" variant="link">
            Xóa tọa độ
          </Button>
        )}
      </div>
    </section>
  );
}
