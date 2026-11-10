import pytest

from oinkoink_ai.collect.attachments import (
    classify_document_kind,
    detect_file_format,
    find_label_mismatch,
    is_html_response,
)
from oinkoink_ai.schema.codes import DocumentKind, FileFormat

from .conftest import HTML, HWPX, JPG, PDF, PNG, XLSX, make_zip

OLE = bytes.fromhex("D0CF11E0A1B11AE1")


@pytest.mark.parametrize(
    ("content", "file_format", "extension", "is_image"),
    [
        (PDF, FileFormat.PDF, "pdf", False),
        (OLE + b"\x00" * 64 + b"HWP Document File", FileFormat.HWP, "hwp", False),
        (OLE + b"\x00" * 64 + b"Workbook", FileFormat.XLS, "xls", False),
        (HWPX, FileFormat.HWPX, "hwpx", False),
        (XLSX, FileFormat.XLSX, "xlsx", False),
        (make_zip({"동의서.hwp": b"x"}), FileFormat.ZIP, "zip", False),
        (b"PK\x03\x04broken", FileFormat.OTHER, "bin", False),
        (JPG, FileFormat.OTHER, "jpg", True),
        (PNG, FileFormat.OTHER, "png", True),
        (b"BM\x00\x00", FileFormat.OTHER, "bmp", True),
        (b"GIF89a\x00\x00", FileFormat.OTHER, "gif", True),
        (b"plain text", FileFormat.OTHER, "bin", False),
    ],
)
def test_detect_file_format_by_signature(
    content: bytes, file_format: FileFormat, extension: str, is_image: bool
) -> None:
    detected = detect_file_format(content)

    assert (detected.file_format, detected.extension, detected.is_image) == (
        file_format,
        extension,
        is_image,
    )


def test_html_response_is_detected() -> None:
    assert is_html_response(HTML)
    assert is_html_response(b"\n  <html><body/></html>")
    assert not is_html_response(PDF)


@pytest.mark.parametrize(
    ("label", "name", "file_format", "kind"),
    [
        ("공고문(PDF)", "모집공고문.pdf", FileFormat.PDF, DocumentKind.NOTICE),
        ("정정공고문(HWP)", "정정공고문.hwpx", FileFormat.HWPX, DocumentKind.NOTICE),
        # 라벨은 공고문인데 실제로는 주택목록 엑셀(인천 일반 매입, 120 Q3)
        ("공고문(PDF)", "공급대상주택목록.xlsx", FileFormat.XLSX, DocumentKind.HOUSE_LIST),
        ("기타 첨부파일", "제주 청년매입 Q&A.hwpx", FileFormat.HWPX, DocumentKind.QNA),
        (
            "기타 첨부파일",
            "붙임1.개인정보수집이용및제3자제공동의서.pdf",
            FileFormat.PDF,
            DocumentKind.FORM,
        ),
        ("기타 첨부파일", "별표1 소득기준.pdf", FileFormat.PDF, DocumentKind.APPENDIX),
        ("기타 첨부파일", "주택목록.pdf", FileFormat.PDF, DocumentKind.HOUSE_LIST),
        ("기타 첨부파일", "신구대조표.pdf", FileFormat.PDF, DocumentKind.CHANGE_NOTE),
        ("기타 첨부파일", "261022.xlsx", FileFormat.XLSX, DocumentKind.HOUSE_LIST),
        # 11/01 실제 파일명: "붙임."으로 시작하는 주택목록 엑셀
        (
            "기타 첨부파일",
            "붙임.26.2차_통합공고_공급주택_목록.xlsx",
            FileFormat.XLSX,
            DocumentKind.HOUSE_LIST,
        ),
        (
            "기타 첨부파일",
            "261029공고_다자녀매입임대주택공급대상주택목록(충북).xlsx",
            FileFormat.XLSX,
            DocumentKind.HOUSE_LIST,
        ),
        ("기타 첨부파일", "붙임2 공급주택 목록.pdf", FileFormat.PDF, DocumentKind.HOUSE_LIST),
        # 11/01 실제 파일명: "별첨"으로 시작해도 확인서·요구서는 양식
        (
            "기타 첨부파일",
            "별첨2.예비신혼부부신청확인서,세대구성확인서.hwpx",
            FileFormat.HWPX,
            DocumentKind.FORM,
        ),
        ("기타 첨부파일", "별첨3.본인행정정보제공요구서.hwpx", FileFormat.HWPX, DocumentKind.FORM),
        ("기타 첨부파일", "창업인.zip", FileFormat.ZIP, DocumentKind.FORM),
        ("기타 첨부파일", "안내.pdf", FileFormat.PDF, DocumentKind.OTHER),
    ],
)
def test_classify_document_kind(
    label: str, name: str, file_format: FileFormat, kind: DocumentKind
) -> None:
    assert classify_document_kind(label, name, file_format) is kind


def test_label_mismatch_reports_label_and_name() -> None:
    assert find_label_mismatch("공고문(PDF)", "공급대상주택목록.xlsx", FileFormat.XLSX) == (
        "라벨 PDF, 실제 XLSX"
    )
    assert find_label_mismatch("기타 첨부파일", "목록.pdf", FileFormat.XLSX) == (
        "파일명 PDF, 실제 XLSX"
    )


def test_hwp_label_matches_hwpx_file() -> None:
    assert find_label_mismatch("공고문(hwp)", "모집공고.hwpx", FileFormat.HWPX) is None
    assert find_label_mismatch("공고문(PDF)", "모집공고.pdf", FileFormat.PDF) is None
