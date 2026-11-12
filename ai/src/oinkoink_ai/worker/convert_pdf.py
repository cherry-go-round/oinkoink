"""HWP·HWPX 첨부를 보기용 PDF로 바꾸기(S15P31A303-523).

앱 원문 뷰어는 PDF만 연다. LibreOffice 헤드리스와 HWP·HWPX 읽기 확장(H2Orestart)으로 바꿔
`converted/{원본 content_hash}.pdf`에 한 번만 둔다. 문서 행은 원본 그대로이고 계약 칸
`converted_s3_key`에 그 키를 남긴다(BE A9·A10이 읽는다). 바꾸지 못하면 칸을 비우고 처리를 계속한다.

파이프라인에는 진짜 저장소를 쥔 변환 함수(`build_pdf_converter`)를 넘긴다. Claude API 배치의 회차
모으기는 쓰기를 버리는 저장소로 돌고, LibreOffice PDF는 바꿀 때마다 바이트가 달라서, 저장하지 않으면
회차마다 다시 바꾸고 Upstage 파싱도 다시 부른다(531).
"""

from __future__ import annotations

import logging
import os
import signal
import subprocess
import tempfile
from collections import Counter
from collections.abc import Callable
from contextlib import AbstractContextManager
from pathlib import Path

import psycopg

from oinkoink_ai.schema.codes import FileFormat
from oinkoink_ai.schema.models import Document
from oinkoink_ai.store.converted_documents import list_unconverted_files, mark_converted
from oinkoink_ai.store.object_store import (
    RAW_EXTENSIONS,
    ObjectNotFoundError,
    ObjectStore,
    build_converted_key,
)

logger = logging.getLogger(__name__)

# (원본 바이트, 확장자) → PDF 바이트. 바꾸지 못하면 None
type ConvertFn = Callable[[bytes, str], bytes | None]
# (문서, 원본 바이트) → 저장해 둔 보기용 PDF. HWP·HWPX가 아니거나 바꾸지 못하면 None
type PdfConverter = Callable[[Document, bytes], bytes | None]

CONVERTED_FORMATS = frozenset({FileFormat.HWP, FileFormat.HWPX})
_SOFFICE = "soffice"
_TIMEOUT_SECONDS = 120


def convert_to_pdf(content: bytes, extension: str) -> bytes | None:
    """`soffice --convert-to pdf`. 파일마다 새 임시 프로필이라 동시에 돌아도 잠금이 안 겹친다."""
    with tempfile.TemporaryDirectory(prefix="oinkoink-pdf-") as tmp:
        folder = Path(tmp)
        source = folder / f"source.{extension}"
        source.write_bytes(content)
        command = [
            _SOFFICE,
            f"-env:UserInstallation={(folder / 'profile').as_uri()}",
            "--headless",
            "--norestore",
            "--convert-to",
            "pdf",
            "--outdir",
            str(folder),
            str(source),
        ]
        try:
            # soffice는 자식 프로세스를 띄우므로 시간이 넘으면 묶음째 끈다
            # 앱 사용자에게는 홈이 없다. 임시 폴더를 홈으로 줘 dconf·글꼴 캐시 경고를 없앤다(531)
            process = subprocess.Popen(
                command,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
                env={**os.environ, "HOME": str(folder)},
            )
        except FileNotFoundError:
            logger.warning("PDF 변환 도구(soffice)가 없어 바꾸지 않는다")
            return None
        try:
            process.wait(timeout=_TIMEOUT_SECONDS)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            logger.warning("PDF 변환이 %d초를 넘어 멈췄다", _TIMEOUT_SECONDS)
            return None
        output = folder / "source.pdf"
        pdf = output.read_bytes() if output.exists() else b""
        if process.returncode != 0 or not pdf.startswith(b"%PDF-"):
            logger.warning("PDF 변환 실패(종료 코드 %s)", process.returncode)
            return None
        return pdf


def ensure_converted_pdf(
    document: Document, content: bytes, store: ObjectStore, convert: ConvertFn
) -> bytes | None:
    """HWP·HWPX면 보기용 PDF를 만들거나(이미 있으면 읽어) 돌려준다. 다른 형식·실패는 None."""
    key = find_converted_key(document)
    if key is None:
        return None
    if store.has_object(key):
        return store.get_object(key)
    pdf = convert(content, RAW_EXTENSIONS[document.file_format])
    if pdf is None:
        logger.warning("%s PDF로 바꾸지 못해 원본만 남긴다", document.document_id)
        return None
    store.save_object(key, pdf, "application/pdf")
    return pdf


def build_pdf_converter(store: ObjectStore, convert: ConvertFn = convert_to_pdf) -> PdfConverter:
    """진짜 저장소를 쥔 변환 함수. 파이프라인 저장소가 쓰기를 버려도 PDF는 한 번 저장된다(531)."""

    def converter(document: Document, content: bytes) -> bytes | None:
        return ensure_converted_pdf(document, content, store, convert)

    return converter


def find_converted_key(document: Document) -> str | None:
    """바꿀 형식이면 보기용 PDF 키, 아니면 None."""
    if document.file_format not in CONVERTED_FORMATS or document.content_hash is None:
        return None
    return build_converted_key(document.content_hash)


def with_converted_key(document: Document) -> Document:
    return document.model_copy(update={"converted_s3_key": find_converted_key(document)})


def attach_converted_pdfs(
    documents: list[Document], store: ObjectStore, converter: PdfConverter
) -> list[Document]:
    """파싱하지 않는 첨부(양식·Q&A 등). 받아 둔 원본을 `store`에서 읽어 바꾸고 키를 채운다."""
    attached = []
    for document in documents:
        if document.file_format in CONVERTED_FORMATS and document.s3_key is not None:
            try:
                content = store.get_object(document.s3_key)
            except ObjectNotFoundError:
                logger.warning("%s 원본이 저장소에 없어 바꾸지 않는다", document.document_id)
                content = None
            if content is not None and converter(document, content) is not None:
                document = with_converted_key(document)
        attached.append(document)
    return attached


def backfill_converted_pdfs(
    connect: Callable[[], AbstractContextManager[psycopg.Connection]],
    store: ObjectStore,
    convert: ConvertFn,
    *,
    apply: bool,
) -> Counter[str]:
    """이미 저장한 HWP·HWPX 문서를 바꾸고 키를 남긴다(일회성 `convert-pdf`).

    `apply`가 거짓이면 대상만 센다. 파일마다 따로 커밋해서 중간에 멈춰도 끝난 파일은 남고, 다시
    돌리면 남은 파일만 한다. 결과는 `files`·`documents`(대상), `converted`·`failed`·`marked` 개수다.
    """
    counts: Counter[str] = Counter()
    with connect() as conn:
        files = list_unconverted_files(conn)
    for file in files:
        counts["files"] += 1
        counts[f"files_{file.file_format.lower()}"] += 1
        counts["documents"] += file.document_count
    logger.info("convert-pdf 대상: %s", dict(counts))
    if not apply:
        return counts
    for file in files:
        document_key = build_converted_key(file.content_hash)
        if not store.has_object(document_key):
            pdf = convert(store.get_object(file.s3_key), RAW_EXTENSIONS[file.file_format])
            if pdf is None:
                logger.warning("convert-pdf 실패 %s", file.s3_key)
                counts["failed"] += 1
                continue
            store.save_object(document_key, pdf, "application/pdf")
        counts["converted"] += 1
        with connect() as conn:
            counts["marked"] += mark_converted(conn, file.content_hash, document_key)
    logger.info("convert-pdf 결과: %s", dict(counts))
    return counts
