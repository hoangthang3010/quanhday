"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { HoldToTalkButton, parseSpokenAmount } from "@/components/ui/voice-input";
import { toast } from "sonner";

export function CurrencyInput({
  label,
  placeholder = "Giá (đ)",
  value,
  onChange,
  voiceInput = false,
}: {
  label: string;
  placeholder?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  voiceInput?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value?.toString() ?? "");
  const formattedValue =
    value === null ? "" : new Intl.NumberFormat("vi-VN").format(value);

  const input = (
    <Input
      aria-label={label}
      className={voiceInput ? "pr-12" : undefined}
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
      value={editing ? draft : formattedValue}
    />
  );

  if (!voiceInput) return input;
  return (
    <div className="relative w-full">
      {input}
      <HoldToTalkButton
        onTranscript={(transcript, isFinal) => {
          const amount = parseSpokenAmount(transcript);
          if (amount === null || !Number.isSafeInteger(amount)) {
            if (isFinal) {
              toast.error("Chưa nhận diện được số tiền. Hãy thử nói rõ, ví dụ: 50 nghìn hoặc 1 triệu 200 nghìn.");
            }
            return;
          }
          setDraft(String(amount));
          onChange(amount);
        }}
      />
    </div>
  );
}
