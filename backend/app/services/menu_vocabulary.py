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
    "phở bò truyền thống",
    "chả giò truyền thống",
    "bò tái chanh",
    "bánh xèo miền Tây",
    "xôi xoài",
    "trà đào cam sả",
)

_WORD_PATTERN = re.compile(r"\w+", flags=re.UNICODE)


def normalize_service_name(value: str) -> str:
    normalized = unicodedata.normalize("NFD", value)
    folded = "".join(
        character for character in normalized if unicodedata.category(character) != "Mn"
    ).lower()
    return folded.replace("đ", "d")


def _token_similarity(source: str, candidate: str) -> float:
    if source == candidate:
        return 1.0
    if min(len(source), len(candidate)) < 3:
        return 0.0
    return SequenceMatcher(None, source, candidate).ratio()


def _token_similarity_threshold(source: str, candidate: str) -> float:
    if source == candidate:
        return 1.0
    return 0.65 if max(len(source), len(candidate)) <= 4 else 0.72


def _preserve_word_case(source: str, canonical: str) -> str:
    if source.isupper():
        return canonical.upper()
    if source[:1].isupper():
        return canonical[:1].upper() + canonical[1:]
    return canonical


def correct_service_name(
    value: str, service_names: Iterable[str] = SERVICE_NAME_BANK
) -> str:
    tokens = list(_WORD_PATTERN.finditer(value))
    if not tokens:
        return value

    terms_by_length: dict[int, list[tuple[str, ...]]] = {}
    vocabulary_tokens: dict[str, set[str]] = {}
    for term in service_names:
        term_tokens = tuple(match.group() for match in _WORD_PATTERN.finditer(term))
        if not term_tokens:
            continue
        terms_by_length.setdefault(len(term_tokens), []).append(term_tokens)
        for token in term_tokens:
            vocabulary_tokens.setdefault(normalize_service_name(token), set()).add(token.lower())

    corrections: dict[int, str] = {}
    token_index = 0
    while token_index < len(tokens):
        best_rank: tuple[int, int, float] | None = None
        best_tokens: tuple[str, ...] | None = None
        tied = False
        for token_count, candidates in terms_by_length.items():
            if token_count < 2:
                continue
            end_index = token_index + token_count - 1
            if end_index >= len(tokens):
                continue
            source_tokens = [
                normalize_service_name(tokens[token_index + offset].group())
                for offset in range(token_count)
            ]
            for candidate_tokens in candidates:
                candidate_normalized = [
                    normalize_service_name(token) for token in candidate_tokens
                ]
                scores = [
                    _token_similarity(source, candidate)
                    for source, candidate in zip(source_tokens, candidate_normalized)
                ]
                if any(
                    score < _token_similarity_threshold(source, candidate)
                    for source, candidate, score in zip(
                        source_tokens, candidate_normalized, scores
                    )
                ):
                    continue
                rank = (
                    sum(
                        source == candidate
                        for source, candidate in zip(source_tokens, candidate_normalized)
                    ),
                    token_count,
                    round(sum(scores), 6),
                )
                if best_rank is None or rank > best_rank:
                    best_rank = rank
                    best_tokens = candidate_tokens
                    tied = False
                elif rank == best_rank and candidate_tokens != best_tokens:
                    tied = True

        if best_tokens is None or tied:
            token_index += 1
            continue

        for offset, canonical in enumerate(best_tokens):
            source = tokens[token_index + offset].group()
            corrections[token_index + offset] = _preserve_word_case(source, canonical)
        token_index += len(best_tokens)

    for index, match in enumerate(tokens):
        if index in corrections:
            continue
        source = match.group()
        normalized_source = normalize_service_name(source)
        scored_candidates = sorted(
            (
                (
                    _token_similarity(normalized_source, normalized_candidate),
                    normalized_candidate,
                )
                for normalized_candidate in vocabulary_tokens
            ),
            reverse=True,
        )
        if not scored_candidates:
            continue
        best_score, best_normalized = scored_candidates[0]
        second_score = next(
            (
                score
                for score, normalized_candidate in scored_candidates[1:]
                if normalized_candidate != best_normalized
            ),
            0.0,
        )
        if best_score < _token_similarity_threshold(normalized_source, best_normalized):
            continue
        if normalized_source != best_normalized and best_score - second_score < 0.12:
            continue
        variants = vocabulary_tokens[best_normalized]
        if len(variants) != 1:
            continue
        canonical = next(iter(variants))
        corrections[index] = _preserve_word_case(source, canonical)

    for index in sorted(corrections, reverse=True):
        match = tokens[index]
        value = f"{value[:match.start()]}{corrections[index]}{value[match.end():]}"
    return value
