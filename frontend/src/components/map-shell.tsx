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
  bleedOnMobile = false,
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  center?: [number, number];
  radiusM?: number;
  showOceanParkFocus?: boolean;
  controls?: ReactNode;
  bleedOnMobile?: boolean;
}) {
  const shellClassName = bleedOnMobile
    ? "relative -mx-4 w-[calc(100%+2rem)] border-y border-border sm:-mx-6 sm:w-[calc(100%+3rem)] md:mx-0 md:w-full md:rounded-2xl md:border"
    : "relative rounded-2xl border border-border";

  return (
    <div className={shellClassName}>
      <LeafletMap
        businesses={businesses}
        center={center}
        onBoundsChange={onBoundsChange}
        radiusM={radiusM}
        showOceanParkFocus={showOceanParkFocus}
        className={bleedOnMobile ? "rounded-none md:rounded-2xl" : undefined}
      />
      <div className="pointer-events-none absolute bottom-1 left-1/2 z-[1200] flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border/70 bg-background/95 px-3 py-1.5 text-xs font-medium shadow-sm">
        <MapPin className="size-3.5 shrink-0 text-primary" />
        <span>Ocean Park</span>
        {radiusM !== undefined && (
          <span className="text-muted-foreground">
            · {radiusM >= 1000 ? `${radiusM / 1000} km` : `${radiusM} m`}
          </span>
        )}
      </div>
      {controls && (
        <div className="pointer-events-none absolute left-2 right-2 top-2 z-[1200]">
          <div className="pointer-events-auto">{controls}</div>
        </div>
      )}
    </div>
  );
}
