"""PDF 열기: 빈 암호 AES PDF, 암호 PDF, 복호화 라이브러리 오류."""

import io

import pytest
from pypdf import PdfWriter
from pypdf.errors import DependencyError

from oinkoink_ai.parse import pdf as pdf_module
from oinkoink_ai.parse.pdf import EncryptedPdfError, PdfOpenError, count_pdf_pages, split_pdf


def _make_aes_pdf(user_password: str) -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    writer.encrypt(user_password=user_password, owner_password="owner", algorithm="AES-256")
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def test_blank_password_aes_pdf_opens() -> None:
    """359: SH 다자녀 304925_2.pdf 꼴. 권한 제한뿐이라 읽을 수 있다."""
    content = _make_aes_pdf("")

    assert count_pdf_pages(content) == 1
    assert split_pdf(content)[0].page_count == 1


def test_password_pdf_is_encrypted_error() -> None:
    with pytest.raises(EncryptedPdfError):
        count_pdf_pages(_make_aes_pdf("secret"))


def test_dependency_error_becomes_open_error(monkeypatch) -> None:
    """복호화 라이브러리 문제로 처리가 죽지 않고 파싱 실패(FAILED 차수)가 된다."""

    def fail(_stream):
        raise DependencyError("cryptography>=3.1 is required for AES algorithm")

    monkeypatch.setattr(pdf_module, "PdfReader", fail)

    with pytest.raises(PdfOpenError, match="DependencyError"):
        count_pdf_pages(b"%PDF-1.7")
