"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";

export function CurrencyInput({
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
  const formattedValue =
    value === null ? "" : new Intl.NumberFormat("vi-VN").format(value);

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
      value={editing ? draft : formattedValue}
    />
  );
}
