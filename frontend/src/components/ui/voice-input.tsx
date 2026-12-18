"use client";

import { useRef, useState } from "react";
import { Mic } from "lucide-react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type SpeechResult = {
  isFinal: boolean;
  length: number;
  [index: number]: { transcript: string };
};

type SpeechResultEvent = Event & {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
};

type SpeechErrorEvent = Event & { error: string };

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onend: (() => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

export function HoldToTalkButton({
  onTranscript,
  className,
}: {
  onTranscript: (transcript: string) => void;
  className?: string;
}) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const startListening = () => {
    if (recognitionRef.current) return;
    const SpeechRecognition =
      (window as SpeechRecognitionWindow).SpeechRecognition ??
      (window as SpeechRecognitionWindow).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Trình duyệt chưa hỗ trợ nhập bằng giọng nói. Hãy thử Chrome hoặc Safari mới nhất.");
      return;
    }

    const recognition = new SpeechRecognition();
    let transcript = "";
    recognition.lang = "vi-VN";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.isFinal) transcript += result[0]?.transcript ?? "";
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast.error("Chưa được cấp quyền dùng mic. Hãy cho phép Micro trong cài đặt quyền của trang web.");
      } else if (event.error === "no-speech") {
        toast.info("Chưa nghe thấy giọng nói. Hãy giữ mic và nói lại.");
      } else if (event.error !== "aborted") {
        toast.error("Không nhận được giọng nói. Vui lòng thử lại.");
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setIsListening(false);
      if (transcript.trim()) onTranscript(transcript.trim());
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try {
      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      setIsListening(false);
      toast.error(error instanceof Error ? error.message : "Không thể bật mic. Vui lòng thử lại.");
    }
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
  };

  return (
    <>
      <button
        aria-label={isListening ? "Đang nghe, thả để chèn giọng nói" : "Giữ để nhập bằng giọng nói"}
        aria-pressed={isListening}
        className={cn(
          "absolute right-1 top-1/2 z-10 inline-flex size-10 -translate-y-1/2 touch-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isListening && "animate-pulse bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
          className,
        )}
        onClick={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if ((event.key === " " || event.key === "Enter") && !event.repeat) {
            event.preventDefault();
            startListening();
          }
        }}
        onKeyUp={(event) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            stopListening();
          }
        }}
        onPointerCancel={stopListening}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          startListening();
        }}
        onPointerUp={stopListening}
        title={isListening ? "Đang nghe — thả để chèn nội dung" : "Nhấn giữ để nói"}
        type="button"
      >
        <Mic aria-hidden="true" className="size-5" />
      </button>
      <span aria-live="polite" className="sr-only">
        {isListening ? "Đang nghe. Thả mic để chèn giọng nói." : ""}
      </span>
    </>
  );
}

function insertTranscript(value: string, transcript: string, start: number, end: number) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const separator = before && !/\s$/.test(before) ? " " : "";
  return {
    value: `${before}${separator}${transcript}${after}`,
    caret: before.length + separator.length + transcript.length,
  };
}

type VoiceInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "onChange" | "value"
> & {
  onValueChange: (value: string) => void;
  value: string;
};

export function VoiceInput({
  className,
  onValueChange,
  value,
  ...props
}: VoiceInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const insertVoiceText = (transcript: string) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? start;
    const insertion = insertTranscript(value, transcript, start, end);
    onValueChange(insertion.value);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(insertion.caret, insertion.caret);
    });
  };

  return (
    <div className="relative w-full">
      <Input
        {...props}
        className={cn(className, "pr-12")}
        onChange={(event) => onValueChange(event.target.value)}
        ref={inputRef}
        value={value}
      />
      <HoldToTalkButton onTranscript={insertVoiceText} />
    </div>
  );
}

type VoiceTextareaProps = Omit<
  React.ComponentProps<typeof Textarea>,
  "onChange" | "value"
> & {
  onValueChange: (value: string) => void;
  value: string;
};

export function VoiceTextarea({
  className,
  onValueChange,
  value,
  ...props
}: VoiceTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const insertVoiceText = (transcript: string) => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? start;
    const insertion = insertTranscript(value, transcript, start, end);
    onValueChange(insertion.value);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(insertion.caret, insertion.caret);
    });
  };

  return (
    <div className="relative w-full">
      <Textarea
        {...props}
        className={cn(className, "pr-12")}
        onChange={(event) => onValueChange(event.target.value)}
        ref={textareaRef}
        value={value}
      />
      <HoldToTalkButton className="top-2 translate-y-0" onTranscript={insertVoiceText} />
    </div>
  );
}

export function parseSpokenAmount(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLocaleLowerCase("vi")
    .replace(/\bvnd\b|\bdong\b/g, " ");
  const tokens = normalized.match(/\d+(?:[.,]\d+)*|[a-z]+/g) ?? [];
  const scales: Record<string, number> = {
    nghin: 1000,
    ngan: 1000,
    trieu: 1_000_000,
    ty: 1_000_000_000,
  };

  const parseGroup = (group: string[]) => {
    if (!group.length) return 0;
    if (group.some((token) => /^\d/.test(token))) {
      const digits = group.filter((token) => /^\d/.test(token)).join("").replace(/[.,]/g, "");
      return digits ? Number(digits) : null;
    }

    const units: Record<string, number> = {
      khong: 0,
      mot: 1,
      hai: 2,
      ba: 3,
      bon: 4,
      tu: 4,
      nam: 5,
      lam: 5,
      sau: 6,
      bay: 7,
      tam: 8,
      chin: 9,
    };
    let total = 0;
    let pending = 0;
    for (const token of group) {
      if (token in units) {
        pending = units[token];
      } else if (token === "tram") {
        total += (pending || 1) * 100;
        pending = 0;
      } else if (token === "muoi") {
        total += (pending || 1) * 10;
        pending = 0;
      } else if (token !== "le" && token !== "linh" && token !== "va") {
        return null;
      }
    }
    return total + pending;
  };

  let total = 0;
  let group: string[] = [];
  let hadScale = false;
  for (const token of tokens) {
    const scale = scales[token];
    if (scale) {
      const number = parseGroup(group);
      if (number === null) return null;
      total += number * scale;
      group = [];
      hadScale = true;
    } else {
      group.push(token);
    }
  }
  const remainder = parseGroup(group);
  if (remainder === null) return null;
  total += remainder;
  return hadScale || remainder > 0 ? total : null;
}
