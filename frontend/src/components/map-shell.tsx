"use client";

import dynamic from "next/dynamic";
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
  initialBounds,
  center,
  distanceFrom,
  radiusM,
  showOceanParkFocus = false,
  showPopupActions = true,
  controls,
  overlay,
  bleedOnMobile = false,
}: {
  businesses: Business[];
  onBoundsChange?: (bounds: MapBounds) => void;
  initialBounds?: MapBounds;
  center?: [number, number];
  distanceFrom?: [number, number];
  radiusM?: number;
  showOceanParkFocus?: boolean;
  showPopupActions?: boolean;
  controls?: ReactNode;
  overlay?: ReactNode;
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
        distanceFrom={distanceFrom}
        initialBounds={initialBounds}
        onBoundsChange={onBoundsChange}
        radiusM={radiusM}
        showOceanParkFocus={showOceanParkFocus}
        showPopupActions={showPopupActions}
        className={bleedOnMobile ? "rounded-none md:rounded-2xl" : undefined}
      />
      {controls && (
        <div className="pointer-events-none absolute left-2 right-2 top-2 z-[1200]">
          <div className="pointer-events-auto">{controls}</div>
        </div>
      )}
      {overlay && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-[1200]">
          <div className="pointer-events-auto">{overlay}</div>
        </div>
      )}
    </div>
  );
}
