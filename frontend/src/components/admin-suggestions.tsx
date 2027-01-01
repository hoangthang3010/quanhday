"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Area, BusinessSuggestion, Category } from "@/lib/types";
import { externalUrl } from "@/lib/utils";

const fieldLabels: Record<string, string> = {
  name: "Tên quán",
  category_id: "Danh mục (ID)",
  area_id: "Khu vực (ID)",
  description: "Mô tả",
  address: "Địa chỉ",
  sub_area: "Phân khu / tòa",
  phone: "Số điện thoại",
  price_level: "Mức giá",
  price_min: "Mức giá từ",
  price_max: "Mức giá đến",
  service_modes: "Hình thức phục vụ",
  delivery_available: "Có ship",
  delivery_info: "Thông tin giao hàng",
  images: "Ảnh cửa hàng",
  menu: "Menu món ăn",
  lat: "Vĩ độ",
  lng: "Kinh độ",
};

function textValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function AdminSuggestions() {
  const { api } = useAuth();
  const [suggestions, setSuggestions] = useState<BusinessSuggestion[]>([]);
  const [taxonomyNames, setTaxonomyNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [items, categories, areas] = await Promise.all([
      api<BusinessSuggestion[]>("/admin/suggestions?status=pending"),
      api<Category[]>("/categories"),
      api<Area[]>("/areas"),
    ]);
    setSuggestions(items);
    setTaxonomyNames(
      Object.fromEntries([...categories, ...areas].map((item) => [item.id, item.name])),
    );
  }, [api]);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(load)
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : "Không tải được đề xuất."),
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);

  const review = async (item: BusinessSuggestion, status: "approved" | "rejected") => {
    if (
      item.kind === "quality_complaint" &&
      status === "approved" &&
      !window.confirm("Xác minh khiếu nại và ẩn dịch vụ này khỏi hệ thống?")
    ) {
      return;
    }
    setProcessingId(item.id);
    try {
      await api(`/admin/suggestions/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setSuggestions((current) => current.filter((suggestion) => suggestion.id !== item.id));
      toast.success(
        item.kind === "quality_complaint"
          ? status === "approved"
            ? "Đã xác minh khiếu nại và ẩn địa điểm."
            : "Đã đánh dấu khiếu nại không được xác nhận."
          : status === "approved"
            ? "Đã duyệt đề xuất."
            : "Đã từ chối đề xuất.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xử lý đề xuất.");
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) {
    return <div className="mt-7 space-y-3"><Skeleton className="h-40 w-full" /><Skeleton className="h-40 w-full" /></div>;
  }

  return (
    <section className="mt-7 space-y-4">
      <div>
        <h2 className="text-xl font-bold">Đề xuất chờ duyệt</h2>
        <p className="text-sm text-muted-foreground">{suggestions.length} đề xuất đang chờ xử lý</p>
      </div>
      {suggestions.map((item) => (
        <Card key={item.id}>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Badge>
                  {item.kind === "new_business"
                    ? "Đề xuất thêm dịch vụ"
                    : item.kind === "closed_business"
                      ? "Báo dịch vụ đã dừng hoạt động"
                      : item.kind === "quality_complaint"
                        ? "Khiếu nại chất lượng"
                        : "Góp ý chỉnh sửa"}
                </Badge>
                <h3 className="mt-2 text-lg font-bold">
                  {item.kind === "new_business"
                    ? textValue(item.payload.name)
                    : item.business_name ?? "Cơ sở không còn tồn tại"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(item.created_at).toLocaleString("vi-VN")}
                  {item.submitter_name ? ` · ${item.submitter_name}` : ""}
                  {item.submitter_contact ? ` · ${item.submitter_contact}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  disabled={processingId === item.id}
                  onClick={() => void review(item, "approved")}
                  size="sm"
                >
                  {item.kind === "quality_complaint" ? "Xác minh & ẩn dịch vụ" : "Duyệt"}
                </Button>
                <Button
                  disabled={processingId === item.id}
                  onClick={() => void review(item, "rejected")}
                  size="sm"
                  variant="outline"
                >
                  {item.kind === "quality_complaint" ? "Không xác nhận" : "Từ chối"}
                </Button>
              </div>
            </div>
            <dl className="grid gap-x-5 gap-y-3 rounded-xl bg-muted/40 p-4 sm:grid-cols-2">
              {Object.entries(item.payload).map(([key, value]) => (
                <div className={key === "description" || key === "links" || key === "menu" ? "sm:col-span-2" : ""} key={key}>
                  <dt className="text-xs font-semibold text-muted-foreground">
                    {key === "images" && item.kind === "quality_complaint"
                      ? "Ảnh minh chứng"
                      : fieldLabels[key] ?? key}
                  </dt>
                  {key === "images" && Array.isArray(value) ? (
                    <dd className="mt-1 flex flex-wrap gap-2">
                      {value.map((raw, index) => {
                        if (!isRecord(raw) || typeof raw.image_url !== "string") {
                          return <p className="text-sm" key={index}>{textValue(raw)}</p>;
                        }
                        return (
                          <a
                            className="block"
                            href={raw.image_url}
                            key={index}
                            rel="noreferrer"
                            target="_blank"
                          >
                            <Image
                              alt={
                                typeof raw.alt_text === "string"
                                  ? raw.alt_text
                                  : item.kind === "quality_complaint"
                                    ? "Ảnh minh chứng"
                                    : "Ảnh cửa hàng"
                              }
                              className="size-24 rounded-lg object-cover"
                              height={96}
                              src={raw.image_url}
                              unoptimized
                              width={96}
                            />
                          </a>
                        );
                      })}
                    </dd>
                  ) : key === "links" && Array.isArray(value) ? (
                    <dd className="mt-1 space-y-1">
                      {value.map((raw, index) => {
                        if (!raw || typeof raw !== "object" || !("label" in raw) || !("url" in raw)) {
                          return <p className="text-sm" key={index}>{textValue(raw)}</p>;
                        }
                        return (
                          <a
                            className="block break-all text-sm text-primary hover:underline"
                            href={externalUrl(String(raw.url))}
                            key={index}
                            rel="noreferrer"
                            target="_blank"
                          >
                            {String(raw.label)} · {String(raw.kind)} — {String(raw.url)}
                          </a>
                        );
                      })}
                    </dd>
                  ) : key === "menu" && Array.isArray(value) ? (
                    <dd className="mt-1 space-y-1">
                      {value.map((raw, index) => {
                        if (!isRecord(raw)) {
                          return <p className="text-sm" key={index}>{textValue(raw)}</p>;
                        }
                        const price =
                          typeof raw.price === "number" && Number.isFinite(raw.price)
                            ? `${new Intl.NumberFormat("vi-VN").format(raw.price)} đ`
                            : "";
                        return (
                          <p className="text-sm" key={index}>
                            <span className="font-semibold">{textValue(raw.name)}</span>
                            {raw.category_name ? ` · ${textValue(raw.category_name)}` : ""}
                            {price ? ` · ${price}` : " · Chưa cập nhật thông tin giá"}
                          </p>
                        );
                      })}
                    </dd>
                  ) : (
                    <dd className="mt-1 whitespace-pre-wrap break-words text-sm">
                      {(key === "category_id" || key === "area_id") && typeof value === "string"
                        ? `${taxonomyNames[value] ?? "Chưa rõ"} (${value})`
                        : textValue(value)}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
            {item.note && (
              <p className="rounded-xl border border-border p-3 text-sm">
                <span className="font-semibold">Ghi chú: </span>{item.note}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
      {!suggestions.length && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">Không có đề xuất đang chờ duyệt.</CardContent></Card>
      )}
    </section>
  );
}
