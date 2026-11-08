"""이미 저장한 HWP·HWPX 문서에 보기용 PDF 키 남기기(S15P31A303-523 일회성 명령).

문서 행의 원본 칸(`s3_key`·`content_hash`)은 트리거가 막으므로 건드리지 않는다. 계약 나머지 칸인
`payload_json`에 `converted_s3_key`만 더한다. 새로 처리하는 공고는 파이프라인이 같은 칸을 채운다.
"""

from __future__ import annotations

from dataclasses import dataclass

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from oinkoink_ai.schema.codes import FileFormat


@dataclass(frozen=True)
class UnconvertedFile:
    """보기용 PDF 키가 없는 원본 파일 1개(같은 해시의 문서 행 여러 개를 묶는다)."""

    content_hash: str
    file_format: FileFormat
    s3_key: str
    document_count: int


def list_unconverted_files(conn: psycopg.Connection) -> list[UnconvertedFile]:
    """받아 둔 HWP·HWPX 중 `converted_s3_key`가 없는 원본 파일(해시별 1개)."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            "SELECT content_hash, file_format, min(s3_key) AS s3_key, count(*) AS documents"
            " FROM notice_document"
            " WHERE file_format IN ('HWP', 'HWPX') AND s3_key IS NOT NULL"
            " AND content_hash IS NOT NULL AND NOT payload_json ? 'converted_s3_key'"
            " GROUP BY content_hash, file_format ORDER BY content_hash"
        )
        return [
            UnconvertedFile(
                row["content_hash"], FileFormat(row["file_format"]), row["s3_key"], row["documents"]
            )
            for row in cur.fetchall()
        ]


def mark_converted(conn: psycopg.Connection, content_hash: str, converted_key: str) -> int:
    """그 해시의 HWP·HWPX 문서 행에 보기용 PDF 키를 남긴다. 바꾼 행 수."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE notice_document SET payload_json = payload_json || %s"
            " WHERE content_hash = %s AND file_format IN ('HWP', 'HWPX')",
            (Jsonb({"converted_s3_key": converted_key}), content_hash),
        )
        return cur.rowcount
