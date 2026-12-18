"use client";

import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { toast } from "sonner";

import { correctRecognizedText } from "@/lib/api";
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
  onRecordingStart,
  className,
}: {
  onTranscript: (transcript: string, isFinal: boolean) => void;
  onRecordingStart?: () => void;
  className?: string;
}) {
  const [isListening, setIsListening] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
      recognitionRef.current?.stop();
    },
    [],
  );

  const clearHintTimer = () => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  };

  const showTooltip = () => {
    clearHintTimer();
    setShowHint(true);
    hintTimerRef.current = window.setTimeout(() => {
      setShowHint(false);
      hintTimerRef.current = null;
    }, 3000);
  };

  const startListening = () => {
    if (recognitionRef.current) return;
    setShowHint(false);
    clearHintTimer();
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
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const finalParts: string[] = [];
      const interimParts: string[] = [];
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const resultText = result?.[0]?.transcript?.trim();
        if (!resultText) continue;
        (result.isFinal ? finalParts : interimParts).push(resultText);
      }
      transcript = [...finalParts, ...interimParts].join(" ");
      onTranscript(transcript, false);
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
      onTranscript(transcript, true);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    onRecordingStart?.();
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
        aria-label={
          isListening
            ? "Đang nghe, thả để dừng"
            : showHint
              ? "Nhấn giữ và nói"
              : "Chạm để xem hướng dẫn nhập bằng giọng nói"
        }
        aria-pressed={isListening}
        className={cn(
          "absolute right-1 top-1/2 z-10 inline-flex size-10 -translate-y-1/2 touch-none select-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [-webkit-touch-callout:none]",
          isListening && "bg-destructive text-destructive-foreground hover:bg-destructive hover:text-destructive-foreground",
          className,
        )}
        onClick={(event) => event.preventDefault()}
        onContextMenu={(event) => event.preventDefault()}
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
        onPointerCancel={() => {
          if (holdTimerRef.current !== null) {
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          stopListening();
        }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          clearHintTimer();
          setShowHint(false);
          holdTimerRef.current = window.setTimeout(() => {
            holdTimerRef.current = null;
            startListening();
          }, 180);
        }}
        onPointerUp={() => {
          if (holdTimerRef.current !== null) {
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
            showTooltip();
            return;
          }
          stopListening();
        }}
        title={
          isListening
            ? "Đang nghe — thả để dừng"
            : showHint
              ? "Nhấn giữ mic và nói"
              : "Chạm để xem hướng dẫn"
        }
        type="button"
      >
        {isListening && (
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-lg bg-destructive/30"
          />
        )}
        <Mic aria-hidden="true" className={cn("relative size-5", isListening && "animate-pulse")} />
      </button>
      {showHint && !isListening && (
        <span
          className="absolute right-0 top-[calc(100%+0.35rem)] z-50 whitespace-nowrap rounded-lg bg-foreground px-3 py-2 text-xs font-medium text-background shadow-lg"
          role="tooltip"
        >
          Nhấn giữ mic và nói
        </span>
      )}
      <span aria-live="polite" className="sr-only">
        {isListening ? "Đang nghe. Nội dung được nhận dạng trực tiếp." : ""}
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
  const recordingBaseRef = useRef({ value, start: value.length, end: value.length });
  const manualEditVersionRef = useRef(0);
  const recordingSessionRef = useRef(0);

  const startVoiceInput = () => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? start;
    recordingSessionRef.current += 1;
    recordingBaseRef.current = { value, start, end };
  };

  const insertVoiceText = (transcript: string, isFinal: boolean) => {
    if (!transcript && !isFinal) return;
    const base = recordingBaseRef.current;
    if (!transcript) {
      onValueChange(base.value);
      return;
    }
    const input = inputRef.current;
    const insertion = insertTranscript(base.value, transcript, base.start, base.end);
    onValueChange(insertion.value);
    const session = recordingSessionRef.current;
    const editVersion = manualEditVersionRef.current;
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(insertion.caret, insertion.caret);
    });
    if (isFinal) {
      recordingBaseRef.current = {
        value: insertion.value,
        start: insertion.caret,
        end: insertion.caret,
      };
      if (transcript.trim()) {
        void correctRecognizedText(transcript)
          .then(({ text: correctedTranscript }) => {
            if (
              !input ||
              input.value !== insertion.value ||
              recordingSessionRef.current !== session ||
              manualEditVersionRef.current !== editVersion
            ) {
              return;
            }
            if (correctedTranscript === transcript) return;
            const correctedInsertion = insertTranscript(
              base.value,
              correctedTranscript,
              base.start,
              base.end,
            );
            onValueChange(correctedInsertion.value);
            recordingBaseRef.current = {
              value: correctedInsertion.value,
              start: correctedInsertion.caret,
              end: correctedInsertion.caret,
            };
            requestAnimationFrame(() => {
              input.focus();
              input.setSelectionRange(correctedInsertion.caret, correctedInsertion.caret);
            });
          })
          .catch((error: unknown) => {
            if (
              input?.value === insertion.value &&
              recordingSessionRef.current === session &&
              manualEditVersionRef.current === editVersion
            ) {
              toast.error(
                error instanceof Error
                  ? `Không thể kiểm tra chính tả: ${error.message}`
                  : "Không thể kiểm tra chính tả lúc này. Nội dung nhận dạng vẫn được giữ nguyên.",
              );
            }
          });
      }
    }
  };

  return (
    <div className="relative w-full">
      <Input
        {...props}
        className={cn(className, "pr-12")}
        onChange={(event) => {
          manualEditVersionRef.current += 1;
          onValueChange(event.target.value);
        }}
        ref={inputRef}
        value={value}
      />
      <HoldToTalkButton onRecordingStart={startVoiceInput} onTranscript={insertVoiceText} />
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
  const recordingBaseRef = useRef({ value, start: value.length, end: value.length });
  const manualEditVersionRef = useRef(0);
  const recordingSessionRef = useRef(0);

  const startVoiceInput = () => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? start;
    recordingSessionRef.current += 1;
    recordingBaseRef.current = { value, start, end };
  };

  const insertVoiceText = (transcript: string, isFinal: boolean) => {
    if (!transcript && !isFinal) return;
    const base = recordingBaseRef.current;
    if (!transcript) {
      onValueChange(base.value);
      return;
    }
    const textarea = textareaRef.current;
    const insertion = insertTranscript(base.value, transcript, base.start, base.end);
    onValueChange(insertion.value);
    const session = recordingSessionRef.current;
    const editVersion = manualEditVersionRef.current;
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(insertion.caret, insertion.caret);
    });
    if (isFinal) {
      recordingBaseRef.current = {
        value: insertion.value,
        start: insertion.caret,
        end: insertion.caret,
      };
      if (transcript.trim()) {
        void correctRecognizedText(transcript)
          .then(({ text: correctedTranscript }) => {
            if (
              !textarea ||
              textarea.value !== insertion.value ||
              recordingSessionRef.current !== session ||
              manualEditVersionRef.current !== editVersion
            ) {
              return;
            }
            if (correctedTranscript === transcript) return;
            const correctedInsertion = insertTranscript(
              base.value,
              correctedTranscript,
              base.start,
              base.end,
            );
            onValueChange(correctedInsertion.value);
            recordingBaseRef.current = {
              value: correctedInsertion.value,
              start: correctedInsertion.caret,
              end: correctedInsertion.caret,
            };
            requestAnimationFrame(() => {
              textarea.focus();
              textarea.setSelectionRange(correctedInsertion.caret, correctedInsertion.caret);
            });
          })
          .catch((error: unknown) => {
            if (
              textarea?.value === insertion.value &&
              recordingSessionRef.current === session &&
              manualEditVersionRef.current === editVersion
            ) {
              toast.error(
                error instanceof Error
                  ? `Không thể kiểm tra chính tả: ${error.message}`
                  : "Không thể kiểm tra chính tả lúc này. Nội dung nhận dạng vẫn được giữ nguyên.",
              );
            }
          });
      }
    }
  };

  return (
    <div className="relative w-full">
      <Textarea
        {...props}
        className={cn(className, "pr-12")}
        onChange={(event) => {
          manualEditVersionRef.current += 1;
          onValueChange(event.target.value);
        }}
        ref={textareaRef}
        value={value}
      />
      <HoldToTalkButton
        className="top-2 translate-y-0"
        onRecordingStart={startVoiceInput}
        onTranscript={insertVoiceText}
      />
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
