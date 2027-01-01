import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

import type { Business, OpeningStatus } from "./types";

const categoryIcons: Record<string, string> = {
  "an-uong": "🍽️",
  "quan-an": "🍜",
  cafe: "☕",
  "nha-hang": "🍽️",
  "tra-sua": "🧋",
  "fast-food": "🍔",
  bakery: "🥐",
  "mua-sam": "🛍️",
  "sieu-thi": "🛒",
  "tap-hoa": "🏪",
  "thuc-pham-sach": "🥬",
  "me-va-be": "🍼",
  "thoi-trang": "👕",
  "dien-may-dien-thoai": "📱",
  "nha-sach": "📚",
  "hoa-qua-tang": "💐",
  "noi-that-gia-dung": "🛋️",
  "suc-khoe": "💊",
  "hieu-thuoc": "💊",
  "phong-kham": "🩺",
  "nha-khoa": "🦷",
  "mat-kinh": "👓",
  "vat-ly-tri-lieu": "🦴",
  "xet-nghiem-tiem-chung": "🧪",
  "lam-dep": "💇",
  toc: "💇",
  "nail-mi": "💅",
  "spa-massage": "💆",
  "tham-my": "✨",
  "phun-xam": "🖋️",
  "thu-cung": "🐾",
  "spa-pet": "🐩",
  "thu-y": "🐕",
  "pet-shop": "🐈",
  "sua-chua-nha-cua": "🛠️",
  "tho-dien-nuoc": "🔧",
  "sua-dieu-hoa": "❄️",
  "sua-khoa": "🔑",
  "sua-do-gia-dung": "🔩",
  "tho-moc-noi-that": "🪚",
  "ve-sinh-nha": "🧹",
  "diet-con-trung": "🦟",
  "chuyen-nha": "📦",
  "giat-la-may-mac": "🧺",
  "giat-la": "🧺",
  "may-do-sua-quan-ao": "🧵",
  "sua-giay-tui": "👞",
  "xe-co": "🚗",
  "sua-xe-may": "🛵",
  "gara-o-to": "🚘",
  "rua-xe": "🚿",
  "thue-xe": "🚙",
  "giao-duc": "📚",
  "mam-non": "🧸",
  "tieng-anh": "🔤",
  "hoc-them": "✏️",
  "nang-khieu": "🎨",
  "gia-su": "🧑‍🏫",
  "the-thao-giai-tri": "🎾",
  gym: "🏋️",
  "yoga-pilates": "🧘",
  "be-boi": "🏊",
  "san-the-thao": "⚽",
  karaoke: "🎤",
  "bi-a": "🎱",
  "khu-vui-choi-tre-em": "🎠",
  "dich-vu-khac": "🧰",
  "ngan-hang-atm": "🏧",
  "buu-dien-chuyen-phat": "📮",
  "in-an-photo": "🖨️",
  "chup-anh": "📷",
  "bat-dong-san": "🏠",
  "du-lich-ve": "🎟️",
};

export function getCategoryIcon(slug: string) {
  return categoryIcons[slug] ?? "📍";
}

export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values));
}

export function formatPrice(price: number | null | undefined) {
  if (typeof price !== "number" || !Number.isFinite(price)) {
    return "Chưa cập nhật thông tin giá";
  }
  return `${new Intl.NumberFormat("vi-VN").format(price)}đ`;
}

function isValidPrice(value: number | null | undefined): value is number {
  return value != null && Number.isFinite(value);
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

function getLocationPermissionInstructions() {
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const platform = typeof navigator === "undefined" ? "" : navigator.platform;
  const isIos =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (isIos) {
    return 'Trên iPhone/iPad, trong Safari chạm nút cài đặt trang web cạnh thanh địa chỉ, chọn "Cài đặt trang web" → "Vị trí" → "Cho phép". Nếu dùng trình duyệt khác, vào Cài đặt iOS → Ứng dụng → chọn trình duyệt → Vị trí và cho phép truy cập. Tải lại trang rồi thử lại.';
  }
  if (/Android/i.test(userAgent)) {
    return 'Trên Android, trong Chrome chạm biểu tượng bên trái thanh địa chỉ → "Quyền" → "Vị trí" → "Cho phép". Nếu vẫn bị chặn, vào ⋮ → "Cài đặt" → "Cài đặt trang web" → "Vị trí" để cho phép trang này. Đồng thời kiểm tra Cài đặt Android → Ứng dụng → trình duyệt → Quyền → Vị trí. Tải lại trang rồi thử lại.';
  }
  if (/Macintosh/i.test(userAgent) && /Safari/i.test(userAgent) && !/Chrome|Chromium|CriOS|Edg/i.test(userAgent)) {
    return 'Trong Safari trên Mac, mở Safari → Cài đặt → Trang web → Vị trí, đổi quyền của trang này thành "Cho phép". Tải lại trang rồi thử lại.';
  }
  return 'Mở cài đặt trang web từ biểu tượng cạnh thanh địa chỉ, đổi quyền "Vị trí" thành "Cho phép", tải lại trang rồi thử lại.';
}

export function getGeolocationErrorMessage(error: Pick<GeolocationPositionError, "code">) {
  switch (error.code) {
    case 1:
      return `Quyền vị trí đã bị chặn nên trình duyệt sẽ không hỏi lại. ${getLocationPermissionInstructions()}`;
    case 2:
      return "Không xác định được vị trí hiện tại. Hãy bật dịch vụ vị trí hoặc GPS rồi thử lại.";
    case 3:
      return "Yêu cầu lấy vị trí đã hết thời gian. Hãy thử lại.";
    default:
      return "Không lấy được vị trí. Hãy kiểm tra quyền định vị hoặc thử lại.";
  }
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
  return typeof level === "number" && Number.isInteger(level) && level > 0
    ? `${"₫".repeat(level)}`
    : "Chưa cập nhật thông tin giá";
}

export function formatBusinessPrice(
  business: Pick<
    Business,
    "price_level" | "price_min" | "price_max" | "menu_min_price" | "menu_max_price"
  >,
) {
  const businessMinimum = isValidPrice(business.price_min) ? business.price_min : null;
  const businessMaximum = isValidPrice(business.price_max) ? business.price_max : null;
  const hasBusinessRange = businessMinimum !== null || businessMaximum !== null;
  const minimum = hasBusinessRange
    ? businessMinimum
    : isValidPrice(business.menu_min_price) ? business.menu_min_price : null;
  const maximum = hasBusinessRange
    ? businessMaximum
    : isValidPrice(business.menu_max_price) ? business.menu_max_price : null;

  if (minimum != null && maximum != null) {
    return minimum === maximum
      ? formatPrice(minimum)
      : `${formatPrice(minimum)} ~ ${formatPrice(maximum)}`;
  }
  if (minimum != null) return `Từ ${formatPrice(minimum)}`;
  if (maximum != null) return `Đến ${formatPrice(maximum)}`;
  return formatPriceLevel(business.price_level);
}

export const serviceModeLabels = {
  dine_in: "Có chỗ ngồi",
  takeaway: "Mua mang đi",
  online_only: "Chỉ bán online",
} as const;

export const openingStatusLabels: Record<OpeningStatus, string> = {
  open: "Đang mở cửa",
  not_yet_open: "Chưa mở cửa",
  closed: "Đã đóng cửa",
  unknown: "Chưa rõ giờ mở cửa",
};

export const openingStatusBadgeClasses: Record<OpeningStatus, string> = {
  open: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  not_yet_open: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  closed: "bg-muted text-muted-foreground",
  unknown: "bg-muted text-muted-foreground",
};

export function getOpeningStatus(
  status?: OpeningStatus,
  isOpenNow?: boolean | null,
): OpeningStatus {
  if (status) return status;
  if (isOpenNow === true) return "open";
  if (isOpenNow === false) return "closed";
  return "unknown";
}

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
