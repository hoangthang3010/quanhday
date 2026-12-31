"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { submitBusinessClosedReport } from "@/lib/api";

export function ClosedBusinessReport({
  slug,
  buttonClassName,
}: {
  slug: string;
  buttonClassName?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    setSubmitting(true);
    try {
      await submitBusinessClosedReport(slug, note);
      setExpanded(false);
      setNote("");
      toast.success("Đã gửi thông tin cho admin xác minh.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không gửi được thông tin.");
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
        Báo dịch vụ đã dừng hoạt động
      </Button>
    );
  }

  return (
    <Card className="w-full">
      <CardContent className="space-y-3 p-4">
        <label className="block space-y-1.5 text-sm font-medium">
          Thông tin xác minh (không bắt buộc)
          <Textarea
            maxLength={3000}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ví dụ: quán đã dọn khỏi mặt bằng..."
            value={note}
          />
        </label>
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
          <Button disabled={submitting} onClick={() => void submit()} size="sm" type="button">
            {submitting ? "Đang gửi..." : "Gửi báo cáo"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
