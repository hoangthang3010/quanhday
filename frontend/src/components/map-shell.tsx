"use client";

import dynamic from "next/dynamic";
import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Business } from "@/lib/types";

const LeafletMap = dynamic(
  () => import("@/components/leaflet-map").then((module) => module.LeafletMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[420px] w-full rounded-2xl" />,
  },
);

type MapBounds = { west: number; south: number; east: number; north: number };

export function MapShell({
  businesses,
  onBoundsChange,
  center,
  radiusM,
  showOceanParkFocus = false,
  controls,
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  center?: [number, number];
  radiusM?: number;
  showOceanParkFocus?: boolean;
  controls?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border">
      <LeafletMap
        businesses={businesses}
        center={center}
        className={controls ? "h-[620px] min-h-[620px]" : undefined}
        onBoundsChange={onBoundsChange}
        radiusM={radiusM}
        showOceanParkFocus={showOceanParkFocus}
      />
      <div className="pointer-events-none absolute left-3 top-3 z-[500] rounded-full border border-border/70 bg-background/90 px-3 py-1.5 text-xs font-medium shadow-sm">
        <MapPin className="mr-1 inline size-3.5 text-primary" />
        Ocean Park, Gia Lâm
      </div>
      {radiusM !== undefined && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-full border border-blue-200 bg-background/95 px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-sm dark:border-blue-900 dark:text-blue-300">
          Vòng tìm gần bạn · {radiusM >= 1000 ? `${radiusM / 1000} km` : `${radiusM} m`}
        </div>
      )}
      {controls && (
        <div className="pointer-events-none absolute right-3 top-14 z-[1200]">
          <div className="pointer-events-auto">{controls}</div>
        </div>
      )}
    </div>
  );
}
