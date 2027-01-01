"use client";

import * as React from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type SelectOption = {
  value: string;
  label: string;
  icon?: string;
};

type SharedSelectProps = {
  options: SelectOption[];
  id?: string;
  "aria-label"?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  containerClassName?: string;
  keepOpenOnMapInteraction?: boolean;
  searchable?: boolean;
  centered?: boolean;
};

type SelectProps = SharedSelectProps &
  (
    | { multiple: true; value: string[]; onValueChange: (value: string[]) => void }
    | { multiple?: false; value: string; onValueChange: (value: string) => void }
  );

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLocaleLowerCase("vi");
}

export function Select(props: SelectProps) {
  const {
    options,
    id,
    "aria-label": ariaLabel,
    placeholder = "Chọn một mục",
    required = false,
    disabled = false,
    clearable = true,
    className,
    containerClassName,
    keepOpenOnMapInteraction = false,
    searchable,
    centered = false,
  } = props;
  const multiple = props.multiple === true;
  const value = props.value;
  const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const popupRef = React.useRef<HTMLDivElement>(null);
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = React.useId();
  const showSearch = searchable ?? options.length > 8;

  const normalizedQuery = normalizeSearch(query.trim());
  const filteredOptions = options.filter((option) =>
    normalizeSearch(option.label).includes(normalizedQuery),
  );
  const selectedOption = options.find((option) => option.value === value);
  const selectedLabel = multiple
    ? options
        .filter((option) => selectedValues.includes(option.value))
        .map((option) => option.label)
        .join(", ")
    : selectedOption?.label;
  const showClear =
    clearable &&
    (multiple ? selectedValues.length > 0 : value !== "" && selectedOption !== undefined);
  const activeOption = filteredOptions[activeIndex];

  const selectedIndex = (queryValue: string) => {
    const normalized = normalizeSearch(queryValue.trim());
    const matchingOptions = options.filter((option) =>
      normalizeSearch(option.label).includes(normalized),
    );
    const index = matchingOptions.findIndex((option) => selectedValues.includes(option.value));
    return index >= 0 ? index : 0;
  };

  React.useEffect(() => {
    if (!open) return;
    if (showSearch) searchRef.current?.focus();
    else optionRefs.current[activeIndex]?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || rootRef.current?.contains(event.target)) return;
      if (popupRef.current?.contains(event.target)) return;
      if (
        keepOpenOnMapInteraction &&
        event.target instanceof Element &&
        event.target.closest(".leaflet-container")
      ) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [activeIndex, keepOpenOnMapInteraction, open, showSearch]);

  const openMenu = () => {
    if (disabled) return;
    setQuery("");
    setActiveIndex(selectedIndex(""));
    setOpen(true);
  };

  const chooseOption = (option: SelectOption) => {
    if (props.multiple) {
      const nextValues = selectedValues.includes(option.value)
        ? selectedValues.filter((value) => value !== option.value)
        : [...selectedValues, option.value];
      props.onValueChange(nextValues);
      return;
    }

    setOpen(false);
    setQuery("");
    triggerRef.current?.focus();
    props.onValueChange(option.value);
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, filteredOptions.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      if (
        event.target instanceof HTMLButtonElement &&
        event.target.getAttribute("role") === "option"
      ) return;
      event.preventDefault();
      if (activeOption) chooseOption(activeOption);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const optionList = (
    <div
      aria-label={ariaLabel}
      className={showSearch ? "mt-2 max-h-64 overflow-y-auto" : "max-h-72 overflow-y-auto"}
      id={listboxId}
      aria-multiselectable={multiple || undefined}
      onKeyDown={handleMenuKeyDown}
      role="listbox"
    >
      {filteredOptions.length > 0 ? (
        filteredOptions.map((option, index) => {
          const selected = selectedValues.includes(option.value);
          const active = index === activeIndex;
          return (
            <button
              aria-selected={selected}
              className={cn(
                "flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors",
                selected
                  ? "bg-primary/10 text-primary"
                  : active
                    ? "bg-muted text-foreground ring-1 ring-inset ring-primary/30"
                    : "hover:bg-muted",
                selected && "font-semibold",
              )}
              id={`${listboxId}-option-${index}`}
              key={option.value}
              onClickCapture={(event) => {
                event.preventDefault();
                event.stopPropagation();
                chooseOption(option);
              }}
              onMouseEnter={() => setActiveIndex(index)}
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              role="option"
              tabIndex={active ? 0 : -1}
              type="button"
            >
              <span className="flex min-w-0 items-center gap-2">
                {option.icon && (
                  <Image alt="" aria-hidden="true" className="size-7 shrink-0 object-contain" height={28} src={option.icon} width={28} />
                )}
                <span className="truncate">{option.label}</span>
              </span>
              {selected && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </button>
          );
        })
      ) : (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground" role="status">
          Không tìm thấy lựa chọn phù hợp.
        </p>
      )}
    </div>
  );

  const popup = (
    <div
      aria-label={ariaLabel}
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-card p-2 shadow-xl shadow-black/10",
        centered ? "w-full max-w-sm" : "absolute left-0 top-full z-[2000] mt-2 w-full min-w-56",
      )}
      ref={popupRef}
      role={centered ? "dialog" : undefined}
      aria-modal={centered ? true : undefined}
    >
      {centered && (
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="text-sm font-semibold">{ariaLabel ?? "Chọn một mục"}</span>
          <button
            aria-label="Đóng danh sách"
            className="grid size-8 place-items-center rounded-lg hover:bg-muted"
            onClick={() => setOpen(false)}
            type="button"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      {showSearch && (
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={ariaLabel ? `Tìm ${ariaLabel.toLocaleLowerCase("vi")}` : "Tìm lựa chọn"}
            aria-activedescendant={activeOption ? `${listboxId}-option-${activeIndex}` : undefined}
            aria-autocomplete="list"
            aria-controls={listboxId}
            autoComplete="off"
            className="h-10 rounded-xl pl-9 pr-3 shadow-none"
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              setActiveIndex(selectedIndex(nextQuery));
            }}
            onKeyDown={handleMenuKeyDown}
            placeholder="Tìm trong danh sách..."
            ref={searchRef}
            role="searchbox"
            value={query}
          />
        </label>
      )}
      {optionList}
    </div>
  );

  return (
    <div className={cn("relative min-w-0", containerClassName)} ref={rootRef}>
      <button
        aria-activedescendant={open && activeOption ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-required={required || undefined}
        className={cn(
          "flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-input bg-background px-4 text-left text-sm font-medium text-foreground shadow-sm outline-none transition-[border-color,box-shadow] hover:border-primary/35 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-50",
          open && "border-primary ring-4 ring-primary/10",
          showClear && "pr-10",
          className,
        )}
        disabled={disabled}
        id={id}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openMenu();
          }
        }}
        ref={triggerRef}
        role="combobox"
        type="button"
      >
        <span className={cn("flex min-w-0 items-center gap-2 truncate", !selectedLabel && "text-muted-foreground")}>
          {!multiple && selectedOption?.icon && (
            <Image alt="" aria-hidden="true" className="size-7 shrink-0 object-contain" height={28} src={selectedOption.icon} width={28} />
          )}
          {selectedLabel || placeholder}
        </span>
        {!showClear && (
          <ChevronDown
            aria-hidden="true"
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          />
        )}
      </button>
      {showClear && (
        <button
          aria-label={`Xóa lựa chọn ${ariaLabel ?? ""}`.trim()}
          className="absolute right-3 top-1/2 z-10 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            setQuery("");
            if (props.multiple) props.onValueChange([]);
            else props.onValueChange("");
            triggerRef.current?.focus();
          }}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}

      {open &&
        (centered ? (
          typeof document !== "undefined" &&
          createPortal(
            <div
              className="fixed inset-0 z-[5000] grid place-items-center bg-black/40 p-4 backdrop-blur-[1px]"
              onClick={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
            >
              {popup}
            </div>,
            document.body,
          )
        ) : (
          popup
        ))}
    </div>
  );
}
