"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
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

import { useAuth } from "@/components/auth-provider";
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
  MenuItem,
  MenuItemProposalInput,
  ServiceMode,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { VoiceInput, VoiceTextarea } from "@/components/ui/voice-input";
import { LocationEditor } from "@/components/location-editor";

type FormValues = {
  name: string;
  categoryId: string;
  categoryIds: string[];
  areaId: string;
  address: string;
  lat: number | null;
  lng: number | null;
  subArea: string;
  phone: string;
  description: string;
  links: BusinessLinkInput[];
  menu: (MenuItemProposalInput & { clientId: string })[];
  priceMin: number | null;
  priceMax: number | null;
  serviceModes: ServiceMode[];
  deliveryAvailable: boolean | null;
  deliveryInfo: string;
  submitterName: string;
  submitterContact: string;
  note: string;
};

type StorefrontImage = {
  file: File;
  previewUrl: string;
};

const emptyValues: FormValues = {
  name: "",
  categoryId: "",
  categoryIds: [],
  areaId: "",
  address: "",
  lat: null,
  lng: null,
  subArea: "",
  phone: "",
  description: "",
  links: [],
  menu: [],
  priceMin: null,
  priceMax: null,
  serviceModes: [],
  deliveryAvailable: null,
  deliveryInfo: "",
  submitterName: "",
  submitterContact: "",
  note: "",
};
const mobileBleedCardClassName =
  "-mx-4 w-[calc(100%+2rem)] rounded-none border-x-0 sm:-mx-6 sm:w-[calc(100%+3rem)] md:mx-0 md:w-full md:rounded-2xl md:border-x";

function normalizeVocabularyTerm(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLocaleLowerCase("vi");
}

function VocabularyAutocompleteInput({
  options,
  value,
  onValueChange,
  ...inputProps
}: Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & {
  options: string[];
  value: string;
  onValueChange: (value: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listboxId = useId();
  const query = normalizeVocabularyTerm(value.trim());
  const suggestions = (query
    ? options.filter((term) => normalizeVocabularyTerm(term).includes(query))
    : options
  ).slice(0, 8);

  const chooseSuggestion = (term: string) => {
    onValueChange(term);
    setFocused(false);
  };

  return (
    <div className="relative min-w-0">
      <VoiceInput
        {...inputProps}
        aria-activedescendant={focused && suggestions[activeIndex] ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded={focused && suggestions.length > 0}
        onBlur={() => setFocused(false)}
        onValueChange={(nextValue) => {
          onValueChange(nextValue);
          setActiveIndex(0);
        }}
        onFocus={() => {
          setFocused(true);
          setActiveIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && suggestions.length) {
            event.preventDefault();
            setActiveIndex((index) => Math.min(index + 1, suggestions.length - 1));
          } else if (event.key === "ArrowUp" && suggestions.length) {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter" && focused && suggestions[activeIndex]) {
            event.preventDefault();
            chooseSuggestion(suggestions[activeIndex]);
          } else if (event.key === "Escape") {
            setFocused(false);
          }
        }}
        role="combobox"
        value={value}
      />
      {focused && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 rounded-xl border border-border bg-card p-1 shadow-lg">
          <p className="px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Gợi ý
          </p>
          <div
            aria-label="Gợi ý"
            className="max-h-48 overflow-y-auto"
            id={listboxId}
            role="listbox"
          >
            {suggestions.map((term, index) => (
              <button
                aria-selected={index === activeIndex}
                className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
                  index === activeIndex ? "bg-muted text-foreground" : "hover:bg-muted"
                }`}
                id={`${listboxId}-option-${index}`}
                key={term}
                onPointerDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => chooseSuggestion(term)}
                role="option"
                type="button"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StorefrontImagePreview({
  file,
  previewUrl,
  onRemove,
}: {
  file: File;
  previewUrl: string;
  onRemove: () => void;
}) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl border border-border p-2">
      <Image
        alt={`Xem trước ${file.name}`}
        className="size-16 shrink-0 rounded-lg object-cover"
        height={64}
        src={previewUrl}
        unoptimized
        width={64}
      />
      <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
      <Button
        aria-label={`Xóa ảnh ${file.name}`}
        className="size-10 shrink-0 p-0"
        onClick={onRemove}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}

export function BusinessProposalForm({
  business,
  menu,
}: {
  business?: Business;
  menu?: MenuItem[];
}) {
  const router = useRouter();
  const { user, isLoading: authLoading, api } = useAuth();
  const isAdmin = user?.role === "admin";
  const menuImageInputRef = useRef<HTMLInputElement>(null);
  const menuCameraInputRef = useRef<HTMLInputElement>(null);
  const storefrontImageInputRef = useRef<HTMLInputElement>(null);
  const storefrontImagePreviewUrlsRef = useRef(new Set<string>());
  const [storefrontImages, setStorefrontImages] = useState<StorefrontImage[]>([]);
  const [values, setValues] = useState<FormValues>(() => {
    if (!business) return emptyValues;
    return {
      name: business.name,
      categoryId: "",
      categoryIds: business.category_ids ?? [],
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
      menu: (menu ?? []).map((item) => ({
        name: item.name,
        category_name: item.category_name,
        description: item.description,
        price: item.price,
        clientId: item.id,
      })),
      priceMin: business.price_min ?? null,
      priceMax: business.price_max ?? null,
      serviceModes: business.service_modes ?? [],
      deliveryAvailable: business.service_modes?.includes("online_only")
        ? true
        : business.delivery_available ?? null,
      deliveryInfo: business.delivery_info ?? "",
      submitterName: "",
      submitterContact: "",
      note: "",
    };
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [ocrVocabulary, setOcrVocabulary] = useState<string[]>([]);
  const [vocabularyError, setVocabularyError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [selectedImageName, setSelectedImageName] = useState("");

  useEffect(
    () => () => {
      storefrontImagePreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      storefrontImagePreviewUrlsRef.current.clear();
    },
    [],
  );

  useEffect(() => {
    let active = true;
    Promise.all([getCategories(), getAreas()])
      .then(([categoryRows, areaRows]) => {
        if (!active) return;
        setCategories(categoryRows.filter((category) => !category.coming_soon));
        setAreas(areaRows);
        setValues((current) => {
          const categoryId =
            current.categoryId ||
            current.categoryIds[0] ||
            categoryRows.find((category) => category.slug === business?.category_slug)?.id ||
            "";
          return {
            ...current,
            categoryId,
            categoryIds: current.categoryIds.length
              ? current.categoryIds
              : categoryId
                ? [categoryId]
                : [],
            areaId:
              current.areaId ||
              areaRows.find((area) => area.slug === business?.area_slug)?.id ||
              areaRows.find((area) => area.slug === "ocean-park")?.id ||
              "",
          };
        });
      })
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : "Không tải được danh mục và khu vực."),
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    getOcrVocabulary()
      .then((terms) => {
        if (!active) return;
        setOcrVocabulary(terms);
        setVocabularyError(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setVocabularyError(true);
        toast.error(error instanceof Error ? error.message : "Không tải được ngân hàng gợi ý món.");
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
          menu: [
            ...current.menu,
            ...extractedMenu.map((item) => ({ ...item, clientId: crypto.randomUUID() })),
          ],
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
    const remainingSlots = Math.max(0, 3 - storefrontImages.length);
    if (acceptable.length > remainingSlots) {
      toast.error("Chỉ được tải tối đa 3 ảnh cửa hàng.");
    }
    const newImages = acceptable.slice(0, remainingSlots).map((file) => {
      const previewUrl = URL.createObjectURL(file);
      storefrontImagePreviewUrlsRef.current.add(previewUrl);
      return { file, previewUrl };
    });
    setStorefrontImages((current) => [...current, ...newImages].slice(0, 3));
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!values.categoryIds.length || !values.areaId) {
      toast.error("Hãy chọn danh mục và khu vực.");
      return;
    }
    if (
      values.priceMin !== null &&
      values.priceMax !== null &&
      values.priceMin > values.priceMax
    ) {
      toast.error("Mức giá từ không thể cao hơn mức giá đến.");
      return;
    }
    if (values.links.some((link) => Boolean(link.label.trim()) !== Boolean(link.url.trim()))) {
      toast.error("Mỗi liên kết cần có cả tên hiển thị và URL.");
      return;
    }
    setSubmitting(true);
    let submittedSuggestionId: string | null = null;
    try {
      const payload: BusinessProposalInput = {
        name: values.name.trim(),
        category_id: values.categoryIds[0],
        category_ids: values.categoryIds,
        area_id: values.areaId,
        address: values.address.trim() || null,
        lat: values.lat,
        lng: values.lng,
        sub_area: values.subArea.trim() || null,
        phone: values.phone.trim() || null,
        description: values.description.trim() || null,
        price_min: values.priceMin,
        price_max: values.priceMax,
        service_modes: values.serviceModes,
        delivery_available: values.deliveryAvailable,
        delivery_info: values.deliveryAvailable ? values.deliveryInfo.trim() || null : null,
        links: values.links.filter((link) => link.label.trim() && link.url.trim()),
        ...(business || values.menu.some((item) => item.name.trim())
          ? {
              menu: values.menu
                .filter((item) => item.name.trim())
                .map(({ name, category_name, description, price }) => ({
                  name: name.trim(),
                  category_name: category_name?.trim() || null,
                  description: description?.trim() || null,
                  price,
                })),
            }
          : {}),
        submitter_name: values.submitterName.trim() || undefined,
        submitter_contact: values.submitterContact.trim() || undefined,
        note: values.note.trim() || undefined,
      };
      const imageFiles = storefrontImages.map(({ file }) => file);
      let suggestion: { id: string };
      if (business) {
        suggestion = await submitBusinessEditSuggestion(business.slug, payload, imageFiles);
      } else {
        suggestion = await submitBusinessSuggestion(payload, imageFiles);
      }
      submittedSuggestionId = suggestion.id;
      if (isAdmin) {
        await api(`/admin/suggestions/${suggestion.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "approved" }),
        });
        toast.success(
          business
            ? "Đã cập nhật quán trực tiếp, không cần admin duyệt."
            : "Đã thêm dịch vụ trực tiếp, không cần admin duyệt.",
        );
      } else {
        toast.success("Đã gửi đề xuất. Nội dung sẽ hiển thị sau khi admin duyệt.");
      }
      router.push(business ? `/businesses/${business.slug}` : "/");
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Vui lòng thử lại.";
      toast.error(
        isAdmin && submittedSuggestionId
          ? `Đề xuất đã được gửi nhưng chưa thể tự duyệt: ${message}`
          : `Không thể gửi đề xuất: ${message}`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="space-y-5" onSubmit={submit}>
      <Card className={mobileBleedCardClassName}>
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
              <VoiceInput
                maxLength={200}
                onValueChange={(value) => setField("name", value)}
                required
                value={values.name}
              />
            </label>
            <fieldset className="space-y-1.5 text-sm font-medium sm:col-span-2">
              <legend>Mức giá</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <CurrencyInput
                  label="Mức giá từ"
                  placeholder="Từ (đ)"
                  onChange={(priceMin) => setField("priceMin", priceMin)}
                  value={values.priceMin}
                  voiceInput
                />
                <CurrencyInput
                  label="Mức giá đến"
                  placeholder="Đến (đ)"
                  onChange={(priceMax) => setField("priceMax", priceMax)}
                  value={values.priceMax}
                  voiceInput
                />
              </div>
            </fieldset>
            <label className="space-y-1.5 text-sm font-medium">
              <span className="block">
                Danh mục <span className="text-destructive">*</span> (có thể chọn nhiều)
              </span>
              <Select
                aria-label="Danh mục"
                multiple
                onValueChange={(categoryIds) =>
                  setValues((current) => ({
                    ...current,
                    categoryId: categoryIds[0] ?? "",
                    categoryIds,
                  }))
                }
                options={categories.map((category) => ({
                  value: category.id,
                  label: category.parent_id
                    ? `${categories.find((parent) => parent.id === category.parent_id)?.name ?? ""} · ${category.name}`
                    : `${category.name} (toàn nhóm)`,
                }))}
                placeholder="Chọn danh mục"
                required
                value={values.categoryIds}
              />
              <span className="block text-xs font-normal text-muted-foreground">
                Danh mục được chọn đầu tiên sẽ là danh mục chính.
              </span>
            </label>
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
              <VoiceInput
                maxLength={300}
                onValueChange={(value) => setField("subArea", value)}
                value={values.subArea}
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              Số điện thoại
              <VoiceInput
                maxLength={40}
                onValueChange={(value) => setField("phone", value)}
                type="tel"
                value={values.phone}
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
              Mô tả
              <VoiceTextarea
                maxLength={10000}
                onValueChange={(value) => setField("description", value)}
                value={values.description}
              />
            </label>
            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="text-sm font-semibold">Hình thức phục vụ</legend>
              <div className="flex flex-wrap gap-2">
                {([
                  ["dine_in", "Tại quán"],
                  ["takeaway", "Mua mang đi"],
                  ["online_only", "Chỉ bán online"],
                ] as const).map(([mode, label]) => {
                  const selected = values.serviceModes;
                  return (
                    <label
                      className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm"
                      key={mode}
                    >
                      <input
                        checked={selected.includes(mode)}
                        className="size-4 accent-primary"
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setValues((current) => {
                            const nextModes: ServiceMode[] =
                              mode === "online_only"
                                ? checked
                                  ? [mode]
                                  : []
                                : checked
                                  ? [...current.serviceModes.filter((item) => item !== "online_only"), mode]
                                  : current.serviceModes.filter((item) => item !== mode);
                            return {
                              ...current,
                              serviceModes: nextModes,
                              ...(mode === "online_only" && checked
                                ? { deliveryAvailable: true }
                                : {}),
                            };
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
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Có nhận ship không?</legend>
              <label
                className={`inline-flex min-h-12 items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm ${
                  values.serviceModes.includes("online_only")
                    ? "cursor-not-allowed opacity-70"
                    : "cursor-pointer"
                }`}
              >
                <input
                  checked={values.deliveryAvailable === true}
                  className="size-4 accent-primary"
                  disabled={values.serviceModes.includes("online_only")}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      deliveryAvailable: event.target.checked,
                      deliveryInfo: event.target.checked ? current.deliveryInfo : "",
                    }))
                  }
                  type="checkbox"
                />
                Có
              </label>
              {values.serviceModes.includes("online_only") && (
                <p className="text-xs text-muted-foreground">
                  Tự động bật và bắt buộc khi quán chỉ bán online.
                </p>
              )}
            </fieldset>
            {values.deliveryAvailable === true && (
              <label className="space-y-1.5 text-sm font-medium">
                Thông tin giao hàng
                <VoiceInput
                  maxLength={500}
                  onValueChange={(value) => setField("deliveryInfo", value)}
                  placeholder="Ví dụ: Giao trong khu vực Ocean Park"
                  value={values.deliveryInfo}
                />
              </label>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className={mobileBleedCardClassName}>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-bold">Ảnh cửa hàng</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ảnh sẽ hiển thị sau khi admin duyệt. Tối đa 3 ảnh, mỗi ảnh không quá 8 MB.
            </p>
          </div>
          <Button
            disabled={submitting || storefrontImages.length >= 3}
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
            disabled={submitting || storefrontImages.length >= 3}
            multiple
            onChange={addStorefrontImages}
            tabIndex={-1}
            type="file"
          />
          <p aria-live="polite" className="text-xs text-muted-foreground">
            Đã chọn {storefrontImages.length}/3 ảnh.
          </p>
          {storefrontImages.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {storefrontImages.map((file, index) => (
                <StorefrontImagePreview
                  file={file.file}
                  key={`${file.file.name}-${file.file.lastModified}-${index}`}
                  onRemove={() => {
                    URL.revokeObjectURL(file.previewUrl);
                    storefrontImagePreviewUrlsRef.current.delete(file.previewUrl);
                    setStorefrontImages((current) =>
                      current.filter((_, fileIndex) => fileIndex !== index),
                    );
                  }}
                  previewUrl={file.previewUrl}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className={mobileBleedCardClassName}>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Menu & danh mục món</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Thêm menu giúp quán dễ được tìm thấy theo tên món và danh mục. Thông tin sẽ chờ admin
                  duyệt cùng đề xuất.
                </p>
              </div>
              <Button
                onClick={() =>
                  setField("menu", [
                    ...values.menu,
                    { clientId: crypto.randomUUID(), name: "", category_name: null, price: null },
                  ])
                }
                type="button"
                variant="outline"
              >
                <Plus className="size-4" />
                Thêm món
              </Button>
            </div>
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                  <ScanText className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">Nhận diện từ ảnh menu</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Chọn hoặc chụp ảnh rõ nét để nhận diện tên quán và món; ảnh chỉ được xử lý, không lưu.
                    JPEG, PNG, WebP tối đa 8 MB và 12 megapixel.
                  </p>
                  {selectedImageName && (
                    <p className="mt-1 truncate text-xs font-medium" title={selectedImageName}>
                      Ảnh gần nhất: {selectedImageName}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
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
            <p aria-live="polite" className="sr-only">
              {recognizing ? "Đang đọc ảnh menu..." : ""}
            </p>
            {vocabularyError && (
              <p className="text-sm text-destructive">
                Không tải được Gợi ý; bạn vẫn có thể tự nhập nội dung.
              </p>
            )}
            {values.menu.length ? (
              <div className="space-y-2">
                {values.menu.map((item, index) => (
                  <div
                    className="relative z-0 grid gap-2 rounded-xl border border-border p-3 focus-within:z-20 sm:grid-cols-[1.4fr_0.7fr_1fr_auto]"
                    key={item.clientId}
                  >
                    <VocabularyAutocompleteInput
                      aria-label={`Tên món ${index + 1}`}
                      maxLength={200}
                      onValueChange={(name) => updateMenuItem(index, { name })}
                      options={ocrVocabulary}
                      placeholder="Tên món"
                      value={item.name}
                    />
                    <CurrencyInput
                      label={`Giá món ${index + 1}`}
                      onChange={(price) => updateMenuItem(index, { price })}
                      value={item.price ?? null}
                      voiceInput
                    />
                    <VocabularyAutocompleteInput
                      aria-label={`Danh mục món ${index + 1}`}
                      maxLength={120}
                      onValueChange={(category_name) =>
                        updateMenuItem(index, { category_name: category_name || null })
                      }
                      options={ocrVocabulary}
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

      <Card className={mobileBleedCardClassName}>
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

      <Card className={mobileBleedCardClassName}>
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
                className="h-12"
                onValueChange={(value) =>
                  updateLink(index, { kind: value === "review" ? "review" : "social" })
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
                onValueChange={(value) => updateLink(index, { label: value })}
                placeholder="Tên hiển thị"
                value={link.label}
              />
              <VoiceInput
                aria-label="URL liên kết"
                maxLength={1000}
                onValueChange={(value) => updateLink(index, { url: value })}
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

      <Card className={mobileBleedCardClassName}>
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
            <VoiceInput maxLength={160} onValueChange={(value) => setField("submitterName", value)} value={values.submitterName} />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Email hoặc số liên hệ (không bắt buộc)
            <VoiceInput maxLength={320} onValueChange={(value) => setField("submitterContact", value)} value={values.submitterContact} />
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
            Ghi chú cho admin
            <VoiceTextarea
              className="min-h-20"
              maxLength={3000}
              onValueChange={(value) => setField("note", value)}
              value={values.note}
            />
          </label>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={
            loading ||
            authLoading ||
            submitting ||
            recognizing ||
            !categories.length ||
            !areas.length
          }
          type="submit"
        >
          <Send className="size-4" />
          {submitting
            ? isAdmin
              ? "Đang lưu..."
              : "Đang gửi..."
            : isAdmin
              ? business
                ? "Lưu thay đổi trực tiếp"
                : "Thêm dịch vụ trực tiếp"
              : "Gửi admin phê duyệt"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {isAdmin
            ? "Thay đổi sẽ được cập nhật công khai ngay, không cần duyệt."
            : "Thông tin chỉ được cập nhật công khai sau khi được duyệt."}
        </p>
      </div>
    </form>
  );
}
