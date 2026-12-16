"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  ImagePlus,
  Link2,
  LoaderCircle,
  Plus,
  ScanText,
  Send,
  Store,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import {
  getAreas,
  getCategories,
  getOcrVocabulary,
  recognizeMenuImage,
  submitBusinessEditSuggestion,
  submitBusinessSuggestion,
} from "@/lib/api";
import type {
  Area,
  Business,
  BusinessLinkInput,
  BusinessProposalInput,
  Category,
  MenuItemProposalInput,
  ServiceMode,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LocationEditor } from "@/components/location-editor";

type FormValues = {
  name: string;
  categoryId: string;
  areaId: string;
  address: string;
  lat: number | null;
  lng: number | null;
  subArea: string;
  phone: string;
  description: string;
  links: BusinessLinkInput[];
  menu: MenuItemProposalInput[];
  priceLevel: number | null;
  serviceModes: ServiceMode[];
  deliveryAvailable: boolean | null;
  deliveryInfo: string;
  submitterName: string;
  submitterContact: string;
  note: string;
};

const emptyValues: FormValues = {
  name: "",
  categoryId: "",
  areaId: "",
  address: "",
  lat: null,
  lng: null,
  subArea: "",
  phone: "",
  description: "",
  links: [],
  menu: [],
  priceLevel: null,
  serviceModes: [],
  deliveryAvailable: null,
  deliveryInfo: "",
  submitterName: "",
  submitterContact: "",
  note: "",
};

function formatMenuPrice(value: number | null) {
  return value === null ? "" : new Intl.NumberFormat("vi-VN").format(value);
}

function MenuPriceInput({
  label,
  placeholder = "Giá (đ)",
  value,
  onChange,
}: {
  label: string;
  placeholder?: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value?.toString() ?? "");

  return (
    <Input
      aria-label={label}
      inputMode="numeric"
      onBlur={() => setEditing(false)}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "");
        setDraft(digits);
        onChange(digits ? Number(digits) : null);
      }}
      onFocus={() => {
        setDraft(value?.toString() ?? "");
        setEditing(true);
      }}
      placeholder={placeholder}
      type="text"
      value={editing ? draft : formatMenuPrice(value)}
    />
  );
}

export function BusinessProposalForm({ business }: { business?: Business }) {
  const router = useRouter();
  const menuImageInputRef = useRef<HTMLInputElement>(null);
  const menuCameraInputRef = useRef<HTMLInputElement>(null);
  const storefrontImageInputRef = useRef<HTMLInputElement>(null);
  const vocabularyListId = useId();
  const [storefrontImages, setStorefrontImages] = useState<File[]>([]);
  const [values, setValues] = useState<FormValues>(() => {
    if (!business) return emptyValues;
    return {
      name: business.name,
      categoryId: "",
      areaId: "",
      address: business.address ?? "",
      lat: business.lat,
      lng: business.lng,
      subArea: business.sub_area ?? "",
      phone: business.phone ?? "",
      description: business.description ?? "",
      links: (business.links ?? []).map(({ kind, label, url, sort_order }) => ({
        kind,
        label,
        url,
        sort_order,
      })),
      menu: [],
      priceLevel: business.price_level,
      serviceModes: business.service_modes ?? [],
      deliveryAvailable: business.delivery_available ?? null,
      deliveryInfo: business.delivery_info ?? "",
      submitterName: "",
      submitterContact: "",
      note: "",
    };
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [ocrVocabulary, setOcrVocabulary] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [selectedImageName, setSelectedImageName] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getCategories(), getAreas(), getOcrVocabulary()])
      .then(([categoryRows, areaRows, vocabularyTerms]) => {
        if (!active) return;
        setCategories(categoryRows.filter((category) => !category.coming_soon));
        setAreas(areaRows);
        setOcrVocabulary(vocabularyTerms);
        setValues((current) => ({
          ...current,
          categoryId:
            current.categoryId ||
            categoryRows.find((category) => category.slug === business?.category_slug)?.id ||
            "",
          areaId:
            current.areaId ||
            areaRows.find((area) => area.slug === business?.area_slug)?.id ||
            areaRows.find((area) => area.slug === "ocean-park")?.id ||
            "",
        }));
      })
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : "Không tải được danh mục và khu vực."),
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [business]);

  const setField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const updateLink = (index: number, patch: Partial<BusinessLinkInput>) => {
    setValues((current) => ({
      ...current,
      links: current.links.map((link, linkIndex) =>
        linkIndex === index ? { ...link, ...patch } : link,
      ),
    }));
  };

  const recognizeMenu = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const image = event.target.files?.[0];
    event.target.value = "";
    if (!image) return;
    setSelectedImageName(image.name);
    if (image.size > 8 * 1024 * 1024) {
      toast.error("Ảnh menu không được vượt quá 8 MB.");
      return;
    }

    setRecognizing(true);
    try {
      const result = await recognizeMenuImage(image);
      setValues((current) => {
        const existingNames = new Set(current.menu.map((item) => item.name.trim().toLocaleLowerCase()));
        const extractedMenu = result.menu.filter((item) => {
          const key = item.name.trim().toLocaleLowerCase();
          if (!key || existingNames.has(key)) return false;
          existingNames.add(key);
          return true;
        });
        return {
          ...current,
          name: current.name.trim() ? current.name : result.name ?? current.name,
          address: current.address.trim() ? current.address : result.address ?? current.address,
          phone: current.phone.trim() ? current.phone : result.phone ?? current.phone,
          menu: [...current.menu, ...extractedMenu],
        };
      });
      toast.success(
        result.menu.length
          ? `Đã nhận diện ${result.menu.length} món. Hãy kiểm tra lại thông tin trước khi gửi.`
          : "Đã nhận diện thông tin trong ảnh. Hãy kiểm tra lại trước khi gửi.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không đọc được ảnh menu.");
    } finally {
      setRecognizing(false);
    }
  };

  const updateMenuItem = (index: number, patch: Partial<MenuItemProposalInput>) => {
    setValues((current) => ({
      ...current,
      menu: current.menu.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    }));
  };

  const addStorefrontImages = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!selected.length) return;
    const acceptable = selected.filter((file) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        toast.error(`${file.name}: chỉ hỗ trợ JPEG, PNG hoặc WebP.`);
        return false;
      }
      if (file.size > 8 * 1024 * 1024) {
        toast.error(`${file.name}: ảnh không được vượt quá 8 MB.`);
        return false;
      }
      return true;
    });
    setStorefrontImages((current) => {
      const next = [...current, ...acceptable];
      if (next.length > 5) toast.error("Chỉ được tải tối đa 5 ảnh cửa hàng.");
      return next.slice(0, 5);
    });
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!values.categoryId || !values.areaId) {
      toast.error("Hãy chọn danh mục và khu vực.");
      return;
    }
    if (values.links.some((link) => Boolean(link.label.trim()) !== Boolean(link.url.trim()))) {
      toast.error("Mỗi liên kết cần có cả tên hiển thị và URL.");
      return;
    }
    setSubmitting(true);
    try {
      const payload: BusinessProposalInput = {
        name: values.name.trim(),
        category_id: values.categoryId,
        area_id: values.areaId,
        address: values.address.trim() || null,
        lat: values.lat,
        lng: values.lng,
        sub_area: values.subArea.trim() || null,
        phone: values.phone.trim() || null,
        description: values.description.trim() || null,
        price_level: values.priceLevel,
        service_modes: values.serviceModes,
        delivery_available: values.deliveryAvailable,
        delivery_info: values.deliveryAvailable ? values.deliveryInfo.trim() || null : null,
        links: values.links.filter((link) => link.label.trim() && link.url.trim()),
        ...(!business && values.menu.some((item) => item.name.trim())
          ? {
              menu: values.menu
                .filter((item) => item.name.trim())
                .map((item) => ({
                  ...item,
                  name: item.name.trim(),
                  category_name: item.category_name?.trim() || null,
                  description: item.description?.trim() || null,
                })),
            }
          : {}),
        submitter_name: values.submitterName.trim() || undefined,
        submitter_contact: values.submitterContact.trim() || undefined,
        note: values.note.trim() || undefined,
      };
      if (business) {
        await submitBusinessEditSuggestion(business.slug, payload, storefrontImages);
      } else {
        await submitBusinessSuggestion(payload, storefrontImages);
      }
      toast.success("Đã gửi đề xuất. Nội dung sẽ hiển thị sau khi admin duyệt.");
      router.push(business ? `/businesses/${business.slug}` : "/");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể gửi đề xuất.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="space-y-5" onSubmit={submit}>
      {!business && (
        <Card>
          <CardContent className="space-y-3 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                <ScanText className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold">Nhận diện từ ảnh menu</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Tải ảnh menu lên để điền thử tên quán, địa chỉ, số điện thoại và món ăn. Bạn có thể
                  chỉnh sửa mọi thông tin trước khi gửi.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-primary/30 bg-secondary/30 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-background text-primary shadow-sm">
                  <ImagePlus className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {selectedImageName || "Chọn ảnh menu để nhận diện"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Chụp thẳng, đủ sáng; menu dài có thể chụp từng phần và tải lần lượt để thêm
                    đủ món.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  disabled={recognizing}
                  onClick={() => menuCameraInputRef.current?.click()}
                  type="button"
                  variant="outline"
                >
                  {recognizing ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Camera aria-hidden="true" className="size-4" />
                  )}
                  {recognizing ? "Đang nhận diện..." : "Chụp ảnh"}
                </Button>
                <Button
                  disabled={recognizing}
                  onClick={() => menuImageInputRef.current?.click()}
                  type="button"
                  variant="secondary"
                >
                  <Upload aria-hidden="true" className="size-4" />
                  Chọn tệp
                </Button>
              </div>
              <Input
                ref={menuCameraInputRef}
                accept="image/jpeg,image/png,image/webp"
                aria-label="Chụp ảnh menu"
                capture="environment"
                className="sr-only"
                disabled={recognizing}
                onChange={recognizeMenu}
                tabIndex={-1}
                type="file"
              />
              <Input
                ref={menuImageInputRef}
                accept="image/jpeg,image/png,image/webp"
                aria-label="Chọn ảnh menu để nhận diện"
                className="sr-only"
                disabled={recognizing}
                onChange={recognizeMenu}
                tabIndex={-1}
                type="file"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Ảnh chỉ được xử lý để nhận diện, không lưu lại. Hỗ trợ JPEG, PNG, WebP tối đa 8 MB
              và 12 megapixel.
            </p>
            <p aria-live="polite" className="sr-only">
              {recognizing ? "Đang đọc ảnh menu..." : ""}
            </p>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
              <Store className="size-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold">Thông tin quán</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Cung cấp thông tin cơ bản để mọi người dễ tìm thấy quán.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
              Tên quán <span className="text-destructive">*</span>
              <Input
                maxLength={200}
                onChange={(event) => setField("name", event.target.value)}
                required
                value={values.name}
              />
            </label>
            <div className="space-y-1.5 text-sm font-medium">
              <span className="block">Mức giá</span>
              <Select
                aria-label="Mức giá"
                onValueChange={(value) =>
                  setField("priceLevel", value ? Number(value) : null)
                }
                options={[
                  { value: "", label: "Chưa cập nhật giá" },
                  { value: "1", label: "Bình dân" },
                  { value: "2", label: "Vừa phải" },
                  { value: "3", label: "Khá" },
                  { value: "4", label: "Cao cấp" },
                ]}
                value={values.priceLevel?.toString() ?? ""}
              />
            </div>
            <div className="space-y-1.5 text-sm font-medium">
              <span className="block">
                Danh mục <span className="text-destructive">*</span>
              </span>
              <Select
                aria-label="Danh mục"
                onValueChange={(value) => setField("categoryId", value)}
                options={categories.map((category) => ({ value: category.id, label: category.name }))}
                placeholder="Chọn danh mục"
                required
                value={values.categoryId}
              />
            </div>
            <div className="space-y-1.5 text-sm font-medium">
              <span className="block">
                Khu vực <span className="text-destructive">*</span>
              </span>
              <Select
                aria-label="Khu vực"
                onValueChange={(value) => setField("areaId", value)}
                options={areas.map((area) => ({ value: area.id, label: area.name }))}
                placeholder="Chọn khu vực"
                required
                value={values.areaId}
              />
            </div>
            <label className="space-y-1.5 text-sm font-medium">
              Phân khu / tòa
              <Input
                maxLength={300}
                onChange={(event) => setField("subArea", event.target.value)}
                value={values.subArea}
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              Số điện thoại
              <Input
                maxLength={40}
                onChange={(event) => setField("phone", event.target.value)}
                type="tel"
                value={values.phone}
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
              Mô tả
              <Textarea
                maxLength={10000}
                onChange={(event) => setField("description", event.target.value)}
                value={values.description}
              />
            </label>
            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="text-sm font-semibold">Hình thức phục vụ</legend>
              <div className="flex flex-wrap gap-2">
                {([
                  ["dine_in", "Tại quán"],
                  ["takeaway", "Mua mang đi"],
                  ["delivery", "Có giao hàng"],
                  ["online_only", "Chỉ bán online"],
                ] as const).map(([mode, label]) => {
                  const selected = values.serviceModes;
                  return (
                    <label
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm"
                      key={mode}
                    >
                      <input
                        checked={selected.includes(mode)}
                        className="size-4 accent-primary"
                        onChange={(event) => {
                          const checked = event.target.checked;
                          const nextModes: ServiceMode[] =
                            mode === "online_only"
                              ? checked ? [mode] : []
                              : checked
                                ? [...selected.filter((item) => item !== "online_only"), mode]
                                : selected.filter((item) => item !== mode);
                          setField("serviceModes", nextModes);
                        }}
                        type="checkbox"
                      />
                      {label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Có nhận ship không?</legend>
              <div className="flex flex-wrap gap-2">
                {([
                  [true, "Có"],
                  [false, "Không"],
                ] as const).map(([available, label]) => (
                  <label
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm"
                    key={label}
                  >
                    <input
                      checked={values.deliveryAvailable === available}
                      className="size-4 accent-primary"
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          deliveryAvailable: event.target.checked ? available : null,
                          deliveryInfo: available && event.target.checked ? current.deliveryInfo : "",
                        }))
                      }
                      type="checkbox"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            {values.deliveryAvailable === true && (
              <label className="space-y-1.5 text-sm font-medium">
                Thông tin giao hàng
                <Input
                  maxLength={500}
                  onChange={(event) => setField("deliveryInfo", event.target.value)}
                  placeholder="Ví dụ: Giao trong khu vực Ocean Park"
                  value={values.deliveryInfo}
                />
              </label>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-bold">Ảnh cửa hàng</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ảnh sẽ hiển thị sau khi admin duyệt. Tối đa 5 ảnh, mỗi ảnh không quá 8 MB.
            </p>
          </div>
          <Button
            disabled={submitting}
            onClick={() => storefrontImageInputRef.current?.click()}
            type="button"
            variant="outline"
          >
            <ImagePlus className="size-4" />
            Tải ảnh cửa hàng
          </Button>
          <Input
            ref={storefrontImageInputRef}
            accept="image/jpeg,image/png,image/webp"
            aria-label="Chọn ảnh cửa hàng"
            className="sr-only"
            disabled={submitting}
            multiple
            onChange={addStorefrontImages}
            tabIndex={-1}
            type="file"
          />
          {storefrontImages.length > 0 && (
            <ul className="space-y-2">
              {storefrontImages.map((file, index) => (
                <li
                  className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm"
                  key={`${file.name}-${file.lastModified}-${index}`}
                >
                  <span className="min-w-0 truncate">{file.name}</span>
                  <Button
                    aria-label={`Xóa ảnh ${file.name}`}
                    onClick={() =>
                      setStorefrontImages((current) =>
                        current.filter((_, fileIndex) => fileIndex !== index),
                      )
                    }
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {!business && (
        <Card>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Menu & danh mục món</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Kiểm tra món và giá OCR nhận diện được; thông tin này sẽ chờ admin duyệt cùng đề xuất.
                </p>
              </div>
              <Button
                onClick={() =>
                  setField("menu", [...values.menu, { name: "", category_name: null, price: null }])
                }
                type="button"
                variant="outline"
              >
                <Plus className="size-4" />
                Thêm món
              </Button>
            </div>
            <datalist id={vocabularyListId}>
              {ocrVocabulary.map((term) => <option key={term} value={term} />)}
            </datalist>
            {values.menu.length ? (
              <div className="space-y-2">
                {values.menu.map((item, index) => (
                  <div
                    className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1.4fr_0.7fr_1fr_auto]"
                    key={`${index}-${item.name}`}
                  >
                    <Input
                      aria-label={`Tên món ${index + 1}`}
                      list={vocabularyListId}
                      maxLength={200}
                      onChange={(event) => updateMenuItem(index, { name: event.target.value })}
                      placeholder="Tên món"
                      value={item.name}
                    />
                    <MenuPriceInput
                      label={`Giá món ${index + 1}`}
                      onChange={(price) => updateMenuItem(index, { price })}
                      value={item.price ?? null}
                    />
                    <Input
                      aria-label={`Danh mục món ${index + 1}`}
                      list={vocabularyListId}
                      maxLength={120}
                      onChange={(event) =>
                        updateMenuItem(index, { category_name: event.target.value || null })
                      }
                      placeholder="Danh mục (ví dụ: Đồ uống)"
                      value={item.category_name ?? ""}
                    />
                    <Button
                      aria-label={`Xóa món ${index + 1}`}
                      onClick={() =>
                        setField("menu", values.menu.filter((_, itemIndex) => itemIndex !== index))
                      }
                      type="button"
                      variant="ghost"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                Chưa có món nào. Tải ảnh menu hoặc thêm món thủ công.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-bold">Địa chỉ & vị trí</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Có thể bỏ qua nếu chưa rõ vị trí; bạn cũng có thể ghim sau khi tìm được quán.
            </p>
          </div>
          <LocationEditor
            address={values.address}
            lat={values.lat}
            lng={values.lng}
            onAddressChange={(address) => setField("address", address)}
            onChange={(lat, lng) => {
              setField("lat", lat);
              setField("lng", lng);
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                <Link2 className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold">Mạng xã hội & bài review</h2>
                <p className="text-sm text-muted-foreground">Có thể thêm nhiều liên kết.</p>
              </div>
            </div>
            <Button
              onClick={() =>
                setField("links", [
                  ...values.links,
                  { kind: "social", label: "", url: "", sort_order: values.links.length },
                ])
              }
              type="button"
              variant="outline"
            >
              Thêm liên kết
            </Button>
          </div>
          {values.links.map((link, index) => (
            <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[140px_1fr_1.5fr_auto]" key={`${index}-${link.kind}`}>
              <Select
                aria-label="Loại liên kết"
                clearable={false}
                className="h-10"
                onValueChange={(value) =>
                  updateLink(index, { kind: value === "review" ? "review" : "social" })
                }
                options={[
                  { value: "social", label: "Mạng xã hội" },
                  { value: "review", label: "Bài review" },
                ]}
                value={link.kind}
              />
              <Input
                aria-label="Tên liên kết"
                maxLength={120}
                onChange={(event) => updateLink(index, { label: event.target.value })}
                placeholder="Tên hiển thị"
                value={link.label}
              />
              <Input
                aria-label="URL liên kết"
                maxLength={1000}
                onChange={(event) => updateLink(index, { url: event.target.value })}
                placeholder="https://..."
                type="url"
                value={link.url}
              />
              <Button
                onClick={() => setField("links", values.links.filter((_, linkIndex) => linkIndex !== index))}
                type="button"
                variant="ghost"
              >
                Xóa
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <div className="flex items-start gap-3 sm:col-span-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
              <UserRound className="size-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold">Thông tin người gửi</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Không bắt buộc. Admin có thể liên hệ nếu cần xác minh thông tin.
              </p>
            </div>
          </div>
          <label className="space-y-1.5 text-sm font-medium">
            Tên của bạn (không bắt buộc)
            <Input maxLength={160} onChange={(event) => setField("submitterName", event.target.value)} value={values.submitterName} />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Email hoặc số liên hệ (không bắt buộc)
            <Input maxLength={320} onChange={(event) => setField("submitterContact", event.target.value)} value={values.submitterContact} />
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
            Ghi chú cho admin
            <Textarea
              className="min-h-20"
              maxLength={3000}
              onChange={(event) => setField("note", event.target.value)}
              value={values.note}
            />
          </label>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={loading || submitting || recognizing || !categories.length || !areas.length}
          type="submit"
        >
          <Send className="size-4" />
          {submitting ? "Đang gửi..." : "Gửi admin phê duyệt"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Thông tin chỉ được cập nhật công khai sau khi được duyệt.
        </p>
      </div>
    </form>
  );
}
