"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  getAreas,
  getCategories,
  submitBusinessEditSuggestion,
  submitBusinessSuggestion,
} from "@/lib/api";
import type {
  Area,
  Business,
  BusinessLinkInput,
  BusinessProposalInput,
  Category,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type FormValues = {
  name: string;
  categoryId: string;
  areaId: string;
  address: string;
  subArea: string;
  phone: string;
  description: string;
  links: BusinessLinkInput[];
  submitterName: string;
  submitterContact: string;
  note: string;
};

const emptyValues: FormValues = {
  name: "",
  categoryId: "",
  areaId: "",
  address: "",
  subArea: "",
  phone: "",
  description: "",
  links: [],
  submitterName: "",
  submitterContact: "",
  note: "",
};

export function BusinessProposalForm({ business }: { business?: Business }) {
  const router = useRouter();
  const [values, setValues] = useState<FormValues>(() => {
    if (!business) return emptyValues;
    return {
      name: business.name,
      categoryId: "",
      areaId: "",
      address: business.address ?? "",
      subArea: business.sub_area ?? "",
      phone: business.phone ?? "",
      description: business.description ?? "",
      links: (business.links ?? []).map(({ kind, label, url, sort_order }) => ({
        kind,
        label,
        url,
        sort_order,
      })),
      submitterName: "",
      submitterContact: "",
      note: "",
    };
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getCategories(), getAreas()])
      .then(([categoryRows, areaRows]) => {
        if (!active) return;
        setCategories(categoryRows.filter((category) => !category.coming_soon));
        setAreas(areaRows);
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

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
        sub_area: values.subArea.trim() || null,
        phone: values.phone.trim() || null,
        description: values.description.trim() || null,
        links: values.links.filter((link) => link.label.trim() && link.url.trim()),
        submitter_name: values.submitterName.trim() || undefined,
        submitter_contact: values.submitterContact.trim() || undefined,
        note: values.note.trim() || undefined,
      };
      if (business) await submitBusinessEditSuggestion(business.slug, payload);
      else await submitBusinessSuggestion(payload);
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
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
            Tên quán <span className="text-destructive">*</span>
            <Input
              maxLength={200}
              onChange={(event) => setField("name", event.target.value)}
              required
              value={values.name}
            />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Danh mục <span className="text-destructive">*</span>
            <select
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
              onChange={(event) => setField("categoryId", event.target.value)}
              required
              value={values.categoryId}
            >
              <option value="">Chọn danh mục</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Khu vực <span className="text-destructive">*</span>
            <select
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
              onChange={(event) => setField("areaId", event.target.value)}
              required
              value={values.areaId}
            >
              <option value="">Chọn khu vực</option>
              {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
            </select>
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
            Địa chỉ
            <Input
              maxLength={2000}
              onChange={(event) => setField("address", event.target.value)}
              value={values.address}
            />
          </label>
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
              value={values.phone}
            />
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
            Mô tả
            <textarea
              className="min-h-24 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              maxLength={10000}
              onChange={(event) => setField("description", event.target.value)}
              value={values.description}
            />
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold">Liên kết mạng xã hội & bài review</h2>
              <p className="text-sm text-muted-foreground">Có thể thêm nhiều liên kết.</p>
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
              <select
                aria-label="Loại liên kết"
                className="h-10 rounded-xl border border-input bg-background px-2 text-sm"
                onChange={(event) => updateLink(index, { kind: event.target.value as BusinessLinkInput["kind"] })}
                value={link.kind}
              >
                <option value="social">Mạng xã hội</option>
                <option value="review">Bài review</option>
              </select>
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
            <textarea
              className="min-h-20 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              maxLength={3000}
              onChange={(event) => setField("note", event.target.value)}
              value={values.note}
            />
          </label>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={loading || submitting || !categories.length || !areas.length} type="submit">
          {submitting ? "Đang gửi..." : "Gửi admin phê duyệt"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Thông tin chỉ được cập nhật công khai sau khi được duyệt.
        </p>
      </div>
    </form>
  );
}
