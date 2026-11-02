"""PDF 확인(P0 ③)과 쪽 나누기(P1). 내려받은 PDF는 신뢰하지 않는 데이터라 읽기만 한다."""

import io
from dataclasses import dataclass

from pypdf import PdfReader, PdfWriter
from pypdf.errors import DependencyError, PdfReadError

# Upstage 동기 API가 한 번에 받는 최대 쪽 수
MAX_PAGES_PER_CALL = 100


class EncryptedPdfError(Exception):
    """빈 암호로 열리지 않는 열람 암호 PDF. Upstage를 부르지 않는다(174 B8)."""


class PdfOpenError(Exception):
    """PDF로 열리지 않는다(깨진 파일·PDF가 아닌 파일)."""


@dataclass(frozen=True)
class PdfChunk:
    """Upstage에 한 번에 보낼 조각. first_page_index는 원본 PDF 쪽(0부터)."""

    first_page_index: int
    page_count: int
    content: bytes


def count_pdf_pages(content: bytes) -> int:
    """쪽 수. 권한 제한 PDF(/Encrypt가 있어도 빈 암호로 열림)는 그대로 센다(120 Q4)."""
    return len(_open_reader(content).pages)


def split_pdf(content: bytes, max_pages: int = MAX_PAGES_PER_CALL) -> list[PdfChunk]:
    """max_pages 이하면 원본 그대로 1조각, 넘으면 쪽 범위로 나눈다."""
    reader = _open_reader(content)
    total = len(reader.pages)
    if total <= max_pages:
        return [PdfChunk(first_page_index=0, page_count=total, content=content)]
    chunks = []
    for start in range(0, total, max_pages):
        writer = PdfWriter()
        end = min(start + max_pages, total)
        for page in reader.pages[start:end]:
            writer.add_page(page)
        buffer = io.BytesIO()
        writer.write(buffer)
        chunks.append(
            PdfChunk(first_page_index=start, page_count=end - start, content=buffer.getvalue())
        )
    return chunks


def _open_reader(content: bytes) -> PdfReader:
    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted and not reader.decrypt(""):
            raise EncryptedPdfError("빈 암호로 열리지 않는 PDF")
        len(reader.pages)  # 쪽 목록을 못 읽는 깨진 파일을 여기서 가른다
    except EncryptedPdfError:
        raise
    except (DependencyError, PdfReadError, ValueError, KeyError, TypeError, OSError) as e:
        raise PdfOpenError(f"PDF로 열 수 없음 ({type(e).__name__})") from e
    return reader
