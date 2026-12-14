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
    <div className="relative rounded-2xl border border-border">
      <LeafletMap
        businesses={businesses}
        center={center}
        onBoundsChange={onBoundsChange}
        radiusM={radiusM}
        showOceanParkFocus={showOceanParkFocus}
      />
      <div className="pointer-events-none absolute bottom-9 left-1/2 z-[1200] flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border/70 bg-background/95 px-3 py-1.5 text-xs font-medium shadow-sm">
        <MapPin className="size-3.5 shrink-0 text-primary" />
        <span>Ocean Park, Gia Lâm</span>
        {radiusM !== undefined && (
          <span className="text-muted-foreground">
            · {radiusM >= 1000 ? `${radiusM / 1000} km` : `${radiusM} m`}
          </span>
        )}
      </div>
      {controls && (
        <div className="pointer-events-none absolute left-2 right-14 top-2 z-[1200]">
          <div className="pointer-events-auto">{controls}</div>
        </div>
      )}
    </div>
  );
}
