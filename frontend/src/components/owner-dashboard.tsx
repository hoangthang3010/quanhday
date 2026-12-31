"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
import { LocationEditor } from "@/components/location-editor";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { VoiceInput, VoiceTextarea } from "@/components/ui/voice-input";
import { getAreas, getCategories } from "@/lib/api";
import type {
  Area,
  BusinessInput,
  BusinessLinkInput,
  Category,
  ManagedBusiness,
  ManagedBusinessPage,
  MenuItemInput,
  ServiceMode,
} from "@/lib/types";

const WEEKDAYS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];
const mobileBleedCardClassName =
  "-mx-4 w-[calc(100%+2rem)] rounded-none border-x-0 sm:-mx-6 sm:w-[calc(100%+3rem)] md:mx-0 md:w-full md:rounded-2xl md:border-x";

const blankBusiness: BusinessInput = {
  name: "",
  category_id: "",
  category_ids: [],
  area_id: "",
  description: "",
  address: "",
  sub_area: "",
  phone: "",
  zalo: "",
  facebook: "",
  website: "",
  price_min: null,
  price_max: null,
  service_modes: [],
  delivery_available: null,
  delivery_info: null,
  links: [],
  lat: null,
  lng: null,
  hours: [],
  images: [],
  menu: [],
};

function parseMenu(value: string): MenuItemInput[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [name = "", priceText = "", ...descriptionParts] = line.split("|").map((part) => part.trim());
      const categoryName = descriptionParts.length > 1 ? descriptionParts.pop() : "";
      const price = priceText ? Number(priceText.replace(/[^\d]/g, "")) : null;
      if (!name || (priceText && !Number.isFinite(price))) {
        throw new Error(`Dòng menu ${index + 1} chưa đúng. Dùng: Tên món | giá | mô tả | danh mục`);
      }
      return {
        name,
        category_name: categoryName || null,
        price,
        description: descriptionParts.join(" | ") || null,
        sort_order: index,
      };
    });
}

function toTime(value: string) {
  return value.slice(0, 5);
}

export function OwnerDashboard() {
  const router = useRouter();
  const { user, isLoading, api } = useAuth();
  const [businesses, setBusinesses] = useState<ManagedBusiness[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<BusinessInput>(blankBusiness);
  const [menuText, setMenuText] = useState("");
  const [imageText, setImageText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const isAdmin = user?.role === "admin";

  const loadBusinesses = useCallback(async () => {
    const response = await api<ManagedBusinessPage>("/owner/businesses");
    setBusinesses(response.items);
  }, [api]);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    Promise.all([getCategories(), getAreas()])
      .then(([categoryRows, areaRows]) => {
        setCategories(categoryRows);
        setAreas(areaRows);
        setForm((current) => {
          const category_id =
            current.category_id || categoryRows.find((category) => category.slug === "cafe")?.id || "";
          return {
            ...current,
            category_id,
            category_ids: current.category_ids?.length
              ? current.category_ids
              : category_id
                ? [category_id]
                : [],
            area_id: current.area_id || areaRows.find((area) => area.slug === "ocean-park")?.id || "",
          };
        });
      })
      .then(loadBusinesses)
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Không tải được dữ liệu."))
      .finally(() => setLoading(false));
  }, [isLoading, loadBusinesses, router, user]);

  const selectedBusiness = useMemo(
    () => businesses.find((business) => business.id === selectedId) ?? null,
    [businesses, selectedId],
  );

  const startNew = () => {
    setSelectedId(null);
    setForm((current) => ({
      ...blankBusiness,
      category_id: current.category_id,
      category_ids: current.category_id ? [current.category_id] : [],
      area_id: current.area_id,
    }));
    setMenuText("");
    setImageText("");
  };

  const editBusiness = async (business: ManagedBusiness) => {
    setSelectedId(business.id);
    setForm({
      name: business.name,
      category_id: business.category_id,
      category_ids: business.category_ids?.length
        ? business.category_ids
        : [business.category_id],
      area_id: business.area_id,
      description: business.description,
      address: business.address,
      sub_area: business.sub_area,
      phone: business.phone,
      zalo: business.zalo,
      facebook: business.facebook,
      website: business.website,
      price_min: business.price_min,
      price_max: business.price_max,
      service_modes: business.service_modes ?? [],
      delivery_available: business.delivery_available ?? null,
      delivery_info: business.delivery_info ?? "",
      links: (business.links ?? []).map(({ kind, label, url, sort_order }) => ({
        kind,
        label,
        url,
        sort_order,
      })),
      lat: business.lat,
      lng: business.lng,
      hours: business.hours,
      images: business.images,
      menu: [],
    });
    setImageText(business.images.map((image) => image.image_url).join("\n"));
    try {
      const menu = await api<MenuItemInput[]>(`/owner/businesses/${business.id}/menu`);
      setMenuText(
        menu
          .map((item) => [item.name, item.price ?? "", item.description ?? "", item.category_name ?? ""].join(" | "))
          .join("\n"),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tải được menu.");
    }
  };

  const updateHour = (weekday: number, field: "opens_at" | "closes_at", value: string) => {
    setForm((current) => {
      const existing = current.hours?.find((hour) => hour.weekday === weekday);
      if (!value) {
        return {
          ...current,
          hours: (current.hours ?? []).filter((hour) => hour.weekday !== weekday),
        };
      }
      const next = {
        weekday,
        opens_at: existing?.opens_at ?? "09:00",
        closes_at: existing?.closes_at ?? "21:00",
        [field]: value,
      };
      return {
        ...current,
        hours: [...(current.hours ?? []).filter((hour) => hour.weekday !== weekday), next],
      };
    });
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.category_ids?.length || !form.area_id) {
      toast.error("Hãy chọn danh mục và khu vực.");
      return;
    }
    if (form.links?.some((link) => !link.label.trim() || !link.url.trim())) {
      toast.error("Mỗi liên kết cần có cả tên hiển thị và URL.");
      return;
    }
    if (
      form.price_min != null &&
      form.price_max != null &&
      form.price_min > form.price_max
    ) {
      toast.error("Mức giá từ không thể cao hơn mức giá đến.");
      return;
    }
    setSaving(true);
    try {
      const menu = parseMenu(menuText);
      const images = imageText
        .split("\n")
        .map((image_url) => image_url.trim())
        .filter(Boolean)
        .map((image_url, sort_order) => ({ image_url, sort_order }));
      const body: BusinessInput = { ...form, menu, images };
      const saved = selectedId
        ? await api<ManagedBusiness>(`/owner/businesses/${selectedId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          })
        : await api<ManagedBusiness>("/owner/businesses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
      await api(`/owner/businesses/${saved.id}/menu`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(menu),
      });
      setSelectedId(saved.id);
      await loadBusinesses();
      toast.success(
        isAdmin
          ? "Đã lưu cơ sở và cập nhật trực tiếp."
          : "Đã lưu thông tin. Cơ sở sẽ chờ admin duyệt nếu có thay đổi.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể lưu cơ sở.");
    } finally {
      setSaving(false);
    }
  };

  const removeBusiness = async (business: ManagedBusiness) => {
    const message = isAdmin
      ? `Xóa “${business.name}”? Cơ sở sẽ bị ẩn khỏi website và không thể khôi phục từ trang quản trị.`
      : `Ẩn cơ sở “${business.name}” khỏi danh sách quản lý?`;
    if (!window.confirm(message)) return;
    setDeletingId(business.id);
    try {
      await api(`/owner/businesses/${business.id}`, { method: "DELETE" });
      setBusinesses((current) => current.filter((item) => item.id !== business.id));
      if (selectedId === business.id) startNew();
      toast.success(isAdmin ? "Đã xóa cơ sở." : "Đã ẩn cơ sở.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : isAdmin ? "Không thể xóa cơ sở." : "Không thể ẩn cơ sở.");
    } finally {
      setDeletingId(null);
    }
  };

  if (isLoading || loading) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-7xl space-y-4 px-4 py-10">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-80 w-full" />
        </main>
      </>
    );
  }
  if (!user || (user.role !== "owner" && user.role !== "admin")) return <SiteHeader />;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge>{isAdmin ? "ADMIN · QUẢN LÝ CƠ SỞ" : "OWNER DASHBOARD"}</Badge>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
              {isAdmin ? "Quản lý tất cả cơ sở" : "Quản lý cơ sở"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{user.email}</p>
          </div>
          <Button onClick={startNew}>Tạo cơ sở mới</Button>
        </div>

        <div className="mt-7 grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="space-y-3">
            <h2 className="font-semibold">
              {isAdmin ? "Tất cả cơ sở" : "Cơ sở của bạn"} ({businesses.length})
            </h2>
            {businesses.length === 0 && (
              <Card className={mobileBleedCardClassName}>
                <CardContent className="text-sm text-muted-foreground">Bạn chưa có cơ sở nào.</CardContent>
              </Card>
            )}
            {businesses.map((business) => (
              <Card
                key={business.id}
                className={`${mobileBleedCardClassName} ${selectedId === business.id ? "border-primary" : ""}`}
              >
                <CardContent className="relative p-4">
                  <Button
                    className={`h-auto w-full flex-col items-start whitespace-normal p-3 text-left ${isAdmin ? "pr-12" : ""}`}
                    onClick={() => void editBusiness(business)}
                    type="button"
                    variant="ghost"
                  >
                    <span className="block font-semibold">{business.name}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{business.area_name}</span>
                    <Badge className="mt-2">
                      {business.status === "approved" ? "Đã duyệt" : business.status === "hidden" ? "Đang ẩn" : "Chờ duyệt"}
                    </Badge>
                  </Button>
                  {isAdmin && (
                    <Button
                      aria-label={`Xóa ${business.name}`}
                      className="absolute right-4 top-4 size-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={deletingId === business.id}
                      onClick={() => void removeBusiness(business)}
                      size="icon"
                      title="Xóa cơ sở"
                      type="button"
                      variant="ghost"
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </aside>

          <Card className={mobileBleedCardClassName}>
            <CardContent className="p-5 sm:p-7">
              <h2 className="text-xl font-bold">{selectedBusiness ? `Sửa ${selectedBusiness.name}` : "Thông tin cơ sở"}</h2>
              <form className="mt-5 space-y-6" onSubmit={save}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 text-sm font-medium">
                    Tên cơ sở *
                    <VoiceInput
                      onValueChange={(value) => setForm((current) => ({ ...current, name: value }))}
                      required
                      value={form.name}
                    />
                  </label>
                  <fieldset className="space-y-2 text-sm font-medium">
                    <legend>Danh mục * (có thể chọn nhiều)</legend>
                    <p className="text-xs font-normal text-muted-foreground">
                      Danh mục được chọn đầu tiên sẽ là danh mục chính.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {categories.map((category) => (
                        <label
                          className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2"
                          key={category.id}
                        >
                          <input
                            checked={(form.category_ids ?? []).includes(category.id)}
                            className="size-4 accent-primary"
                            onChange={(event) =>
                              setForm((current) => {
                                const selected = current.category_ids ?? [];
                                const category_ids = event.target.checked
                                  ? [...selected, category.id]
                                  : selected.filter((id) => id !== category.id);
                                return {
                                  ...current,
                                  category_ids,
                                  category_id: category_ids[0] ?? "",
                                };
                              })
                            }
                            type="checkbox"
                          />
                          {category.name}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="space-y-1.5 text-sm font-medium">
                    <span className="block">Khu vực *</span>
                    <Select
                      aria-label="Khu vực"
                      onValueChange={(area_id) => setForm((current) => ({ ...current, area_id }))}
                      options={areas.map((area) => ({ value: area.id, label: area.name }))}
                      placeholder="Chọn khu vực"
                      required
                      value={form.area_id}
                    />
                  </div>
                  <label className="space-y-1.5 text-sm font-medium">
                    Phân khu / tòa
                    <VoiceInput onValueChange={(value) => setForm((current) => ({ ...current, sub_area: value }))} value={form.sub_area ?? ""} />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    Điện thoại
                    <VoiceInput onValueChange={(value) => setForm((current) => ({ ...current, phone: value }))} type="tel" value={form.phone ?? ""} />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    Zalo
                    <VoiceInput onValueChange={(value) => setForm((current) => ({ ...current, zalo: value }))} value={form.zalo ?? ""} />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    Facebook
                    <VoiceInput onValueChange={(value) => setForm((current) => ({ ...current, facebook: value }))} value={form.facebook ?? ""} />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    Website
                    <VoiceInput onValueChange={(value) => setForm((current) => ({ ...current, website: value }))} type="url" value={form.website ?? ""} />
                  </label>
                  <fieldset className="space-y-1.5 text-sm font-medium sm:col-span-2">
                    <legend>Mức giá</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <CurrencyInput
                        label="Mức giá từ"
                        onChange={(price_min) =>
                          setForm((current) => ({ ...current, price_min }))
                        }
                        placeholder="Từ (đ)"
                        value={form.price_min ?? null}
                        voiceInput
                      />
                      <CurrencyInput
                        label="Mức giá đến"
                        onChange={(price_max) =>
                          setForm((current) => ({ ...current, price_max }))
                        }
                        placeholder="Đến (đ)"
                        value={form.price_max ?? null}
                        voiceInput
                      />
                    </div>
                  </fieldset>
                </div>
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">Mạng xã hội & bài review</h3>
                      <p className="text-sm text-muted-foreground">Thêm nhiều liên kết nếu cần.</p>
                    </div>
                    <Button
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          links: [
                            ...(current.links ?? []),
                            {
                              kind: "social",
                              label: "",
                              url: "",
                              sort_order: current.links?.length ?? 0,
                            },
                          ],
                        }))
                      }
                      type="button"
                      variant="outline"
                    >
                      Thêm liên kết
                    </Button>
                  </div>
                  {(form.links ?? []).map((link, index) => (
                    <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[140px_1fr_1.5fr_auto]" key={index}>
                      <Select
                        aria-label="Loại liên kết"
                        clearable={false}
                        onValueChange={(kind) =>
                          setForm((current) => ({
                            ...current,
                            links: (current.links ?? []).map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, kind: kind as BusinessLinkInput["kind"] }
                                : item,
                            ),
                          }))
                        }
                        options={[
                          { value: "social", label: "Mạng xã hội" },
                          { value: "review", label: "Bài review" },
                        ]}
                        value={link.kind}
                      />
                      <VoiceInput
                        aria-label="Tên liên kết"
                        maxLength={120}
                        onValueChange={(value) =>
                          setForm((current) => ({
                            ...current,
                            links: (current.links ?? []).map((item, itemIndex) =>
                              itemIndex === index ? { ...item, label: value } : item,
                            ),
                          }))
                        }
                        placeholder="Tên hiển thị"
                        value={link.label}
                      />
                      <VoiceInput
                        aria-label="URL liên kết"
                        maxLength={1000}
                        onValueChange={(value) =>
                          setForm((current) => ({
                            ...current,
                            links: (current.links ?? []).map((item, itemIndex) =>
                              itemIndex === index ? { ...item, url: value } : item,
                            ),
                          }))
                        }
                        placeholder="https://..."
                        type="url"
                        value={link.url}
                      />
                      <Button
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            links: (current.links ?? []).filter((_, itemIndex) => itemIndex !== index),
                          }))
                        }
                        type="button"
                        variant="ghost"
                      >
                        Xóa
                      </Button>
                    </div>
                  ))}
                </section>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">Hình thức phục vụ</legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      ["dine_in", "Có chỗ ngồi tại quán"],
                      ["takeaway", "Mua mang đi"],
                      ["online_only", "Chỉ bán online"],
                    ] as const).map(([mode, label]) => {
                      const selected = form.service_modes ?? [];
                      return (
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm" key={mode}>
                          <input
                            checked={selected.includes(mode)}
                            className="size-4 accent-primary"
                            onChange={(event) => {
                              setForm((current) => {
                                const modes = current.service_modes ?? [];
                                if (mode === "online_only") {
                                  return {
                                    ...current,
                                    service_modes: event.target.checked ? [mode] : [],
                                  };
                                }
                                const otherModes = modes.filter((item) => item !== "online_only");
                                const nextModes: ServiceMode[] = event.target.checked
                                  ? [...otherModes, mode]
                                  : otherModes.filter((item) => item !== mode);
                                return { ...current, service_modes: nextModes };
                              });
                            }}
                            type="checkbox"
                          />
                          {label}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-semibold">Có nhận ship không?</legend>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                      <input
                        checked={form.delivery_available === true}
                        className="size-4 accent-primary"
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            delivery_available: event.target.checked,
                            delivery_info: event.target.checked ? current.delivery_info : null,
                          }))
                        }
                        type="checkbox"
                      />
                      Có
                    </label>
                  </fieldset>
                  {form.delivery_available === true && (
                    <label className="space-y-1.5 text-sm font-medium">
                      Thông tin giao hàng
                      <VoiceInput
                        maxLength={500}
                        onValueChange={(value) =>
                          setForm((current) => ({ ...current, delivery_info: value }))
                        }
                        placeholder="Ví dụ: Giao trong khu vực Ocean Park"
                        value={form.delivery_info ?? ""}
                      />
                    </label>
                  )}
                </div>
                <label className="block space-y-1.5 text-sm font-medium">
                  Mô tả
                  <VoiceTextarea
                    onValueChange={(value) => setForm((current) => ({ ...current, description: value }))}
                    value={form.description ?? ""}
                  />
                </label>
                <LocationEditor
                  key={selectedId ?? "new"}
                  address={form.address}
                  lat={form.lat ?? null}
                  lng={form.lng ?? null}
                  onAddressChange={(address) => setForm((current) => ({ ...current, address }))}
                  onChange={(lat, lng) => setForm((current) => ({ ...current, lat, lng }))}
                />
                <label className="block space-y-1.5 text-sm font-medium">
                  Địa chỉ hiển thị
                  <VoiceInput onValueChange={(value) => setForm((current) => ({ ...current, address: value }))} value={form.address ?? ""} />
                </label>

                <section>
                  <h3 className="font-semibold">Giờ mở cửa</h3>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {WEEKDAYS.map((day, weekday) => {
                      const hour = form.hours?.find((item) => item.weekday === weekday);
                      return (
                        <div className="flex items-center gap-2 rounded-xl border border-border p-2" key={day}>
                          <span className="w-16 text-xs">{day}</span>
                          <Input aria-label={`${day} mở cửa`} className="h-10 px-2" onChange={(event) => updateHour(weekday, "opens_at", event.target.value)} type="time" value={hour ? toTime(hour.opens_at) : ""} />
                          <span className="text-xs text-muted-foreground">–</span>
                          <Input aria-label={`${day} đóng cửa`} className="h-10 px-2" onChange={(event) => updateHour(weekday, "closes_at", event.target.value)} type="time" value={hour ? toTime(hour.closes_at) : ""} />
                        </div>
                      );
                    })}
                  </div>
                </section>

                <label className="block space-y-1.5 text-sm font-medium">
                  Menu (mỗi dòng: Tên món | giá | mô tả | danh mục)
                  <VoiceTextarea
                    className="min-h-28 font-mono"
                    onValueChange={setMenuText}
                    placeholder={"Phở bò | 55000 | Tái nạm | Món chính\nCà phê sữa | 35000 | | Đồ uống"}
                    value={menuText}
                  />
                </label>
                <label className="block space-y-1.5 text-sm font-medium">
                  Ảnh (mỗi dòng một URL)
                  <VoiceTextarea
                    className="min-h-20"
                    onValueChange={setImageText}
                    placeholder="https://..."
                    value={imageText}
                  />
                </label>
                <div className="flex flex-wrap gap-3">
                  <Button disabled={saving} type="submit">{saving ? "Đang lưu..." : "Lưu cơ sở"}</Button>
                  {selectedBusiness && (
                    <Button onClick={() => void removeBusiness(selectedBusiness)} type="button" variant="outline">
                      Ẩn cơ sở
                    </Button>
                  )}
                  {selectedBusiness && (
                    <Badge className="self-center">
                      Trạng thái: {selectedBusiness.status === "approved" ? "Đã duyệt" : "Chờ duyệt"}
                    </Badge>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </main>
    </>
  );
}
