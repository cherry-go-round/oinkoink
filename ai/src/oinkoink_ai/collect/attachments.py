"""받은 첨부의 실제 형식 판정과 문서 종류 가르기. 기관과 무관하다.

형식은 기관 라벨·확장자가 아니라 앞 바이트로 정한다(실패 정책 1.5 Q3). 11/01 시험: 실제 LH 첨부
(PDF·HWPX·XLSX·ZIP), ZIP 안 HWP, PoC 파일 229개를 모두 맞게 판정했고, "공고문(PDF)" 라벨인
xlsx도 XLSX로 잡혔다.
"""

from __future__ import annotations

import io
import re
import zipfile
from dataclasses import dataclass

from oinkoink_ai.schema.codes import DocumentKind, FileFormat
from oinkoink_ai.store.object_store import RAW_EXTENSIONS

_OLE = bytes.fromhex("D0CF11E0A1B11AE1")
_HWP_MARK = b"HWP Document File"
_IMAGE_SIGNATURES = (
    (b"\xff\xd8\xff", "jpg"),
    (b"\x89PNG\r\n\x1a\n", "png"),
    (b"BM", "bmp"),
    (b"GIF8", "gif"),  # GH 단지 평면도 일부(628)
)
_NAME_FORMATS = {
    "pdf": FileFormat.PDF,
    "hwp": FileFormat.HWP,
    "hwpx": FileFormat.HWPX,
    "xls": FileFormat.XLS,
    "xlsx": FileFormat.XLSX,
    "zip": FileFormat.ZIP,
}

# "기타 첨부파일"처럼 라벨로 못 가르는 첨부는 파일명 낱말로 가른다(녹화 응답 라벨 집계, 185)
_QNA_WORDS = re.compile(r"q\s*&\s*a|qna|질의|문답|자주\s*묻는", re.IGNORECASE)
_FORM_WORDS = re.compile(
    r"양식|서식|동의서|신청서|확인서|요구서|확약|각서|위임장|사업계획서|회사소개서"
)
# "공급대상주택목록", "공급주택_목록"(11/01 실제 파일명)처럼 사이에 낱말·밑줄이 끼기도 한다
_HOUSE_LIST_WORDS = re.compile(r"(주택|공급)[\w\s]{0,6}목록|주택\s*리스트")
_APPENDIX_WORDS = re.compile(r"별표|붙임|별첨")
_CHANGE_WORDS = re.compile(r"정정|변경|신구\s*대조")


@dataclass(frozen=True)
class DetectedFormat:
    file_format: FileFormat
    extension: str  # S3 키에 붙일 확장자
    is_image: bool = False


def detect_file_format(content: bytes) -> DetectedFormat:
    """앞 바이트로 실제 형식을 정한다. 모르는 형식은 OTHER·bin."""
    if content.startswith(b"%PDF-"):
        return _known(FileFormat.PDF)
    if content.startswith(_OLE):
        # HWP 5.0은 OLE 안 FileHeader 스트림이 이 글자로 시작한다. 아니면 옛 엑셀(XLS)로 본다
        return _known(FileFormat.HWP if _HWP_MARK in content[:65536] else FileFormat.XLS)
    if content.startswith(b"PK"):
        return _known(_detect_zip_format(content))
    for signature, extension in _IMAGE_SIGNATURES:
        if content.startswith(signature):
            return DetectedFormat(FileFormat.OTHER, extension, is_image=True)
    return _known(FileFormat.OTHER)


def is_html_response(content: bytes) -> bool:
    """파일 대신 HTML 페이지가 왔는지(LH는 200 응답에도 HTML이 온다, 172)."""
    head = content[:1024].lstrip().lower()
    return head.startswith((b"<!doctype html", b"<html"))


def guess_file_format(file_name: str) -> FileFormat | None:
    """파일명 확장자로 짐작한 형식. 받기 전 분류와 라벨 불일치 확인에만 쓴다."""
    extension = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    return _NAME_FORMATS.get(extension)


def classify_document_kind(
    category_label: str | None, file_name: str, file_format: FileFormat | None
) -> DocumentKind:
    """기관 라벨·파일명·실제 형식으로 문서 종류를 정한다.

    라벨이 공고문이면 NOTICE(실제로 엑셀이면 주택목록). 그 밖은 파일명 낱말(Q&A·양식)을 먼저 보고,
    엑셀이거나 주택목록 낱말이 있으면 주택목록, 다음이 별표·변경 낱말, ZIP → 양식(양식 HWP 묶음,
    11/01 시험), 나머지 → OTHER. LH 파일명은 "붙임."으로 시작하는 일이 많아 별표 낱말은 뒤에 본다.
    """
    is_sheet = file_format in (FileFormat.XLSX, FileFormat.XLS)
    if category_label and "공고문" in category_label:
        return DocumentKind.HOUSE_LIST if is_sheet else DocumentKind.NOTICE
    if _QNA_WORDS.search(file_name):
        return DocumentKind.QNA
    if _FORM_WORDS.search(file_name):
        return DocumentKind.FORM
    if is_sheet or _HOUSE_LIST_WORDS.search(file_name):
        return DocumentKind.HOUSE_LIST
    if _APPENDIX_WORDS.search(file_name):
        return DocumentKind.APPENDIX
    if _CHANGE_WORDS.search(file_name):
        return DocumentKind.CHANGE_NOTE
    if file_format is FileFormat.ZIP:
        return DocumentKind.FORM
    return DocumentKind.OTHER


def find_label_mismatch(
    category_label: str | None, file_name: str, detected: FileFormat
) -> str | None:
    """라벨 괄호 속 형식이나 파일명 확장자가 실제 형식과 다르면 그 내용. 같으면 None."""
    claimed: list[str] = []
    name_format = guess_file_format(file_name)
    if name_format is not None and not _same_family(name_format, detected):
        claimed.append(f"파일명 {name_format}")
    label_format = _label_format(category_label)
    if label_format is not None and not _same_family(label_format, detected):
        claimed.append(f"라벨 {label_format}")
    if not claimed:
        return None
    return f"{'·'.join(claimed)}, 실제 {detected}"


def _known(file_format: FileFormat) -> DetectedFormat:
    return DetectedFormat(file_format, RAW_EXTENSIONS[file_format])


def _detect_zip_format(content: bytes) -> FileFormat:
    try:
        archive = zipfile.ZipFile(io.BytesIO(content))
        names = set(archive.namelist())
        if "mimetype" in names and b"hwp" in archive.read("mimetype").lower():
            return FileFormat.HWPX
        if "[Content_Types].xml" in names and b"spreadsheetml" in archive.read(
            "[Content_Types].xml"
        ):
            return FileFormat.XLSX
    except (zipfile.BadZipFile, KeyError, OSError):
        return FileFormat.OTHER
    return FileFormat.ZIP


def _label_format(category_label: str | None) -> FileFormat | None:
    # LH 라벨: "공고문(PDF)" · "공고문(hwp)" · "정정공고문(HWP)"
    match = re.search(r"\((pdf|hwp)\)", category_label or "", re.IGNORECASE)
    return _NAME_FORMATS[match.group(1).lower()] if match else None


def _same_family(claimed: FileFormat, detected: FileFormat) -> bool:
    # 라벨 "hwp"는 HWPX 파일에도 붙는다(녹화 응답의 공고문(hwp) 102건이 대부분 hwpx)
    hwp_family = {FileFormat.HWP, FileFormat.HWPX}
    return claimed == detected or (claimed in hwp_family and detected in hwp_family)
