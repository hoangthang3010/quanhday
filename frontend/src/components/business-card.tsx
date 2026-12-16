import Link from "next/link";
import { ArrowUpRight, MapPin, Navigation, Phone } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  distanceInMeters,
  formatDistance,
  formatBusinessPrice,
  getCategoryLabel,
  getOpeningStatus,
  openingStatusBadgeClasses,
  openingStatusLabels,
  serviceModeLabels,
} from "@/lib/utils";
import type { Business } from "@/lib/types";

export function BusinessCard({
  business,
  distanceFrom,
}: {
  business: Business;
  distanceFrom?: { lat: number; lng: number };
}) {
  const openingStatus = getOpeningStatus(business.opening_status, business.is_open_now);
  const serviceModes = (business.service_modes ?? []).filter((mode) => mode !== "delivery");
  const distance =
    distanceFrom &&
    business.has_location &&
    business.lat !== null &&
    business.lng !== null
      ? formatDistance(
          distanceInMeters(distanceFrom.lat, distanceFrom.lng, business.lat, business.lng),
        )
      : null;

  return (
    <Card className="group overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md">
      <CardContent className="flex gap-4 p-4 sm:p-5">
        <div aria-hidden className="grid size-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-orange-100 to-amber-50 text-3xl dark:from-orange-950 dark:to-amber-950">
          {business.category_slug === "cafe" ? "☕" : business.category_slug === "tra-sua" ? "🧋" : "🍜"}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <Link className="font-bold leading-snug hover:text-primary" href={`/businesses/${business.slug}`}>
                {business.name}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">
                {getCategoryLabel(business)}
                <span className="mx-1.5">·</span>
                {formatBusinessPrice(business)}
              </p>
            </div>
            {!business.has_location && <Badge className="bg-muted text-muted-foreground">Chưa có tọa độ</Badge>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {openingStatus !== "unknown" && (
              <Badge className={openingStatusBadgeClasses[openingStatus]}>
                {openingStatusLabels[openingStatus]}
              </Badge>
            )}
            {business.permanently_closed && (
              <Badge className="bg-destructive/10 text-destructive">Quán đã đóng cửa</Badge>
            )}
            {serviceModes.map((mode) => (
              <Badge className="bg-secondary text-secondary-foreground" key={mode}>{serviceModeLabels[mode]}</Badge>
            ))}
            {serviceModes.length === 0 && (
              <Badge className="bg-muted text-muted-foreground">Hình thức phục vụ: chưa cập nhật</Badge>
            )}
          </div>
          {(business.sub_area || business.address) && (
            <p className="mt-3 flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" />
              <span className="line-clamp-2">{business.sub_area || business.address}</span>
            </p>
          )}
          {distance && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-300">
              <Navigation className="size-3.5 shrink-0" />
              Cách bạn khoảng {distance} · đường thẳng
            </p>
          )}
          <div className="mt-3 flex items-center justify-between gap-3">
            {business.phone ? (
              <a className="inline-flex items-center gap-1.5 text-sm font-medium text-primary" href={`tel:${business.phone.replace(/[^\d+]/g, "")}`}>
                <Phone className="size-3.5" /> {business.phone}
              </a>
            ) : <span />}
            <Button asChild className="h-9 px-3" size="sm" variant="ghost">
              <Link href={`/businesses/${business.slug}`}>Chi tiết <ArrowUpRight className="size-4" /></Link>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
