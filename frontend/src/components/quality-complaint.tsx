"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { submitBusinessQualityComplaint } from "@/lib/api";

const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function QualityComplaint({
  slug,
  buttonClassName,
}: {
  slug: string;
  buttonClassName?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const addImages = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!selected.length) return;

    const nextImages = [...images];
    let totalBytes = nextImages.reduce((total, image) => total + image.size, 0);
    for (const image of selected) {
      if (!ACCEPTED_IMAGE_TYPES.includes(image.type)) {
        toast.error(`${image.name}: chỉ hỗ trợ JPEG, PNG hoặc WebP.`);
        continue;
      }
      if (image.size > MAX_IMAGE_BYTES) {
        toast.error(`${image.name}: ảnh không được vượt quá 8 MB.`);
        continue;
      }
      if (nextImages.length >= MAX_IMAGES) {
        toast.error(`Chỉ được tải tối đa ${MAX_IMAGES} ảnh minh chứng.`);
        break;
      }
      if (totalBytes + image.size > MAX_TOTAL_BYTES) {
        toast.error("Tổng dung lượng ảnh không được vượt quá 20 MB.");
        continue;
      }
      nextImages.push(image);
      totalBytes += image.size;
    }
    setImages(nextImages);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!note.trim()) {
      toast.error("Hãy nhập nội dung khiếu nại.");
      return;
    }
    setSubmitting(true);
    try {
      await submitBusinessQualityComplaint(slug, note, images);
      setExpanded(false);
      setNote("");
      setImages([]);
      toast.success("Đã gửi khiếu nại cho admin xác minh.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không gửi được khiếu nại.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!expanded) {
    return (
      <Button
        className={buttonClassName}
        onClick={() => setExpanded(true)}
        size="sm"
        type="button"
        variant="outline"
      >
        Khiếu nại dịch vụ
      </Button>
    );
  }

  return (
    <Card className="w-full basis-full">
      <CardContent className="space-y-4 p-4">
        <div>
          <h3 className="font-semibold">Khiếu nại chất lượng dịch vụ</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Khiếu nại được gửi cho admin xác minh, không gửi cho chủ dịch vụ. Nếu phản ánh được xác minh,
            địa điểm không đạt yêu cầu sẽ bị ẩn khỏi hệ thống.
          </p>
        </div>
        <form className="space-y-3" onSubmit={(event) => void submit(event)}>
          <label className="block space-y-1.5 text-sm font-medium">
            Nội dung khiếu nại
            <Textarea
              maxLength={3000}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Mô tả sự việc, thời gian và trải nghiệm của bạn..."
              required
              value={note}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Ảnh minh chứng (không bắt buộc)
            <input
              accept="image/jpeg,image/png,image/webp"
              className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-semibold file:text-secondary-foreground hover:file:bg-secondary/70"
              multiple
              onChange={addImages}
              type="file"
            />
            <span className="block text-xs font-normal text-muted-foreground">
              Tối đa 3 ảnh, mỗi ảnh không quá 8 MB; JPEG, PNG hoặc WebP (tổng tối đa 20 MB).
            </span>
          </label>
          {images.length > 0 && (
            <ul className="space-y-1 text-sm text-muted-foreground">
              {images.map((image, index) => (
                <li className="flex items-center justify-between gap-3" key={`${image.name}-${image.lastModified}-${index}`}>
                  <span className="min-w-0 truncate">{image.name}</span>
                  <Button
                    aria-label={`Xóa ảnh ${image.name}`}
                    className="h-8 shrink-0 px-2"
                    onClick={() => setImages((current) => current.filter((_, imageIndex) => imageIndex !== index))}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    Xóa
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <Button
              disabled={submitting}
              onClick={() => setExpanded(false)}
              size="sm"
              type="button"
              variant="ghost"
            >
              Hủy
            </Button>
            <Button disabled={submitting} size="sm" type="submit">
              {submitting ? "Đang gửi..." : "Gửi khiếu nại"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
