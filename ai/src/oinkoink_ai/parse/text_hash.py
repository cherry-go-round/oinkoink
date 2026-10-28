"""조항 원문 해시(정정 비교용, SYS-03). 공백·줄바꿈과 "- 12 -" 꼴 쪽 번호만 지운다(151)."""

import hashlib
import re
import unicodedata

# 끝에 붙은 쪽 번호 꼬리표 "- 12 -". 줄표 없는 끝 숫자는 값("일반: 77")이라 지우지 않는다
_PAGE_TAIL = re.compile(r"\s*[-–—]\s*\d{1,3}\s*[-–—]\s*$")
_SPACE = re.compile(r"\s+")


def build_text_hash(text: str) -> str:
    """NFKC 정규화 → 쪽 번호 꼬리표 제거 → 공백 제거 → SHA-256 앞 16자."""
    normalized = unicodedata.normalize("NFKC", text or "").strip()
    normalized = _SPACE.sub("", _PAGE_TAIL.sub("", normalized))
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:16]
