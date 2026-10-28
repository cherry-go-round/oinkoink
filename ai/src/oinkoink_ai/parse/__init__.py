"""공고 문서 파싱(SYS-04): Upstage 응답 → 조항. 진입점은 parse_document."""

from oinkoink_ai.parse.document import (
    OPTIONS_HASH,
    UPSTAGE_FORM,
    ClauseExtra,
    DocumentParseError,
    ParseResult,
    UpstageParser,
    build_clauses,
    parse_document,
)

__all__ = [
    "OPTIONS_HASH",
    "UPSTAGE_FORM",
    "ClauseExtra",
    "DocumentParseError",
    "ParseResult",
    "UpstageParser",
    "build_clauses",
    "parse_document",
]
