import re
import unicodedata
from difflib import SequenceMatcher
from typing import Iterable


SERVICE_NAME_BANK = (
    "bún chả",
    "bún cá chấm",
    "cơm bình dân",
    "cơm tự chọn",
    "gội đầu",
    "gội đầu dưỡng sinh",
    "làm móng",
    "phở bò",
    "bún bò huế",
    "bún đậu mắm tôm",
    "bún riêu",
    "bún mọc",
    "cơm tấm",
    "bánh mì",
    "bánh cuốn",
    "gỏi cuốn",
    "chả cá",
    "miến lươn",
    "trà sữa",
    "cà phê",
)


def normalize_service_name(value: str) -> str:
    normalized = unicodedata.normalize("NFD", value)
    folded = "".join(
        character for character in normalized if unicodedata.category(character) != "Mn"
    ).lower()
    return folded.replace("đ", "d")


def correct_service_name(
    value: str, service_names: Iterable[str] = SERVICE_NAME_BANK
) -> str:
    tokens = list(re.finditer(r"\w+", value, flags=re.UNICODE))
    if not tokens:
        return value

    terms_by_length: dict[int, list[tuple[str, str]]] = {}
    for term in service_names:
        term_tokens = term.split()
        terms_by_length.setdefault(len(term_tokens), []).append((term, normalize_service_name(term)))

    corrections: list[tuple[int, int, str]] = []
    token_index = 0
    while token_index < len(tokens):
        best: tuple[float, int, int, str] | None = None
        for token_count, candidates in terms_by_length.items():
            end_index = token_index + token_count - 1
            if end_index >= len(tokens):
                continue
            start = tokens[token_index].start()
            end = tokens[end_index].end()
            phrase = value[start:end]
            folded_phrase = normalize_service_name(phrase)
            for canonical, folded_canonical in candidates:
                score = SequenceMatcher(None, folded_phrase, folded_canonical).ratio()
                if score == 1 or score >= 0.9:
                    candidate = (score, end_index + 1, start, canonical)
                    if best is None or candidate[0] > best[0]:
                        best = candidate
        if best is None:
            token_index += 1
            continue
        _, next_index, start, canonical = best
        matched_text = value[start : tokens[next_index - 1].end()]
        if matched_text.isupper():
            canonical = canonical.upper()
        elif matched_text[:1].isupper():
            canonical = canonical[:1].upper() + canonical[1:]
        corrections.append((start, tokens[next_index - 1].end(), canonical))
        token_index = next_index

    for start, end, canonical in reversed(corrections):
        value = f"{value[:start]}{canonical}{value[end:]}"
    return value
