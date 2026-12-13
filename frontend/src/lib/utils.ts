import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values));
}

export function formatPrice(price: number) {
  return `${new Intl.NumberFormat("vi-VN").format(price)}đ`;
}

export function distanceInMeters(
  firstLatitude: number,
  firstLongitude: number,
  secondLatitude: number,
  secondLongitude: number,
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(secondLatitude - firstLatitude);
  const longitudeDelta = radians(secondLongitude - firstLongitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(firstLatitude)) *
      Math.cos(radians(secondLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters: number) {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function googleMapsSearchUrl(business: {
  lat: number | null;
  lng: number | null;
  address: string | null;
}) {
  if (business.lat !== null && business.lng !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${business.lat},${business.lng}`;
  }
  if (!business.address?.trim()) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}`;
}

export function googleMapsDirectionsUrl(lat: number, lng: number) {
  return googleMapsDirectionsUrlFrom(lat, lng);
}

export function googleMapsDirectionsUrlFrom(
  lat: number,
  lng: number,
  origin?: { lat: number; lng: number },
) {
  const params = new URLSearchParams({
    api: "1",
    destination: `${lat},${lng}`,
  });
  if (origin) params.set("origin", `${origin.lat},${origin.lng}`);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function externalUrl(value: string) {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function formatPriceLevel(level: number | null) {
  return level ? `${"₫".repeat(level)}` : "Chưa cập nhật giá";
}

export const serviceModeLabels = {
  dine_in: "Có chỗ ngồi",
  takeaway: "Mua mang đi",
  delivery: "Có giao hàng",
  online_only: "Chỉ bán online",
} as const;

const categoryLabels: Record<string, string> = {
  "quan-an": "Quán ăn",
  cafe: "Cà phê",
  "nha-hang": "Nhà hàng",
  "tra-sua": "Trà sữa",
  "fast-food": "Đồ ăn nhanh",
  bakery: "Tiệm bánh",
};

export function getCategoryLabel(business: { category_name?: string; category_slug: string }) {
  return business.category_name || categoryLabels[business.category_slug] || business.category_slug;
}
