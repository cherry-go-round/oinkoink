"""S3 객체 저장. 키 이름 규칙은 infra/s3/README.md "경로 규칙"(S15P31A303-157)을 따른다.

단계 코드는 `ObjectStore` 프로토콜만 보고, 실제 S3는 `S3ObjectStore`, 테스트·로컬 실행은
`MemoryObjectStore`를 넘긴다. 파일은 지우지 않는다(옛 공고 버전의 근거가 가리킨다).
그래서 지우기 동작이 없다.
"""

from pathlib import Path
from typing import Any, Protocol

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from oinkoink_ai.core.config import Settings, require_secret, require_value
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import FileFormat

SERVICE = "s3"
_NOT_FOUND = {"404", "NoSuchKey", "NotFound"}


class ObjectNotFoundError(KeyError):
    """그 키의 객체가 없다."""


class ObjectStore(Protocol):
    def has_object(self, key: str) -> bool: ...

    def get_object(self, key: str) -> bytes: ...

    def save_object(self, key: str, body: bytes, content_type: str) -> None: ...


RAW_EXTENSIONS = {
    FileFormat.PDF: "pdf",
    FileFormat.HWP: "hwp",
    FileFormat.HWPX: "hwpx",
    FileFormat.XLS: "xls",
    FileFormat.XLSX: "xlsx",
    FileFormat.ZIP: "zip",
    FileFormat.OTHER: "bin",
}


def build_raw_key(content_hash: str, extension: str) -> str:
    """원본 파일 키. 같은 바이트면 같은 키라 한 번만 둔다(수집 279·처리 229가 같이 쓴다)."""
    return f"raw/{content_hash}.{extension}"


def build_converted_key(content_hash: str) -> str:
    """HWP·HWPX를 바꾼 보기용 PDF 키(523). 원본과 1:1이라 한 번만 바꾼다(infra/s3 README)."""
    return f"converted/{content_hash}.pdf"


def build_parse_result_key(content_hash: str, options_hash: str) -> str:
    """Upstage 파싱 응답 원본 키. 같은 파일·같은 옵션이면 같은 키라 다시 부르지 않는다."""
    return f"parsed/{content_hash}/{options_hash}.json"


def build_parse_meta_key(content_hash: str, options_hash: str) -> str:
    """파싱 호출 기록(쪽 수·소요 시간·옵션·호출 시각) 키."""
    return f"parsed/{content_hash}/{options_hash}.meta.json"


class S3ObjectStore:
    """ai-worker 키로 dev 버킷에 읽고 쓴다(넣기·꺼내기·있나 보기만 허용, 157)."""

    def __init__(self, settings: Settings, *, client: Any | None = None):
        self._bucket = require_value(settings.s3_bucket, "S3_BUCKET")
        self._client = client or boto3.client(
            "s3",
            region_name=settings.aws_region,
            aws_access_key_id=require_secret(settings.aws_access_key_id, "AWS_ACCESS_KEY_ID"),
            aws_secret_access_key=require_secret(
                settings.aws_secret_access_key, "AWS_SECRET_ACCESS_KEY"
            ),
        )

    def has_object(self, key: str) -> bool:
        try:
            self._client.head_object(Bucket=self._bucket, Key=key)
        except ClientError as e:
            if e.response.get("Error", {}).get("Code") in _NOT_FOUND:
                return False
            raise _to_service_error(e, "head_object") from e
        except BotoCoreError as e:
            raise _to_service_error(e, "head_object") from e
        return True

    def get_object(self, key: str) -> bytes:
        try:
            response = self._client.get_object(Bucket=self._bucket, Key=key)
            return response["Body"].read()
        except ClientError as e:
            if e.response.get("Error", {}).get("Code") in _NOT_FOUND:
                raise ObjectNotFoundError(key) from e
            raise _to_service_error(e, "get_object") from e
        except BotoCoreError as e:
            raise _to_service_error(e, "get_object") from e

    def save_object(self, key: str, body: bytes, content_type: str) -> None:
        try:
            self._client.put_object(
                Bucket=self._bucket, Key=key, Body=body, ContentType=content_type
            )
        except (ClientError, BotoCoreError) as e:
            raise _to_service_error(e, "put_object") from e


class MemoryObjectStore:
    """메모리 저장소. 테스트와 S3 키 없이 돌려 보는 로컬 실행용."""

    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}

    def has_object(self, key: str) -> bool:
        return key in self.objects

    def get_object(self, key: str) -> bytes:
        try:
            return self.objects[key]
        except KeyError:
            raise ObjectNotFoundError(key) from None

    def save_object(self, key: str, body: bytes, content_type: str) -> None:
        self.objects[key] = body


class FileObjectStore:
    """로컬 폴더 저장소(키 = 하위 경로). `run-local`이 같은 파일의 Upstage 응답을 다시 쓰게 한다.

    실제 S3에 쓰지 않고 로컬에서 실행해 볼 때만 쓴다.
    """

    def __init__(self, root: Path) -> None:
        self._root = root

    def _path(self, key: str) -> Path:
        path = (self._root / key).resolve()
        if not path.is_relative_to(self._root.resolve()):
            raise ValueError(f"저장소 밖을 가리키는 키: {key}")
        return path

    def has_object(self, key: str) -> bool:
        return self._path(key).is_file()

    def get_object(self, key: str) -> bytes:
        try:
            return self._path(key).read_bytes()
        except FileNotFoundError:
            raise ObjectNotFoundError(key) from None

    def save_object(self, key: str, body: bytes, content_type: str) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)


def _to_service_error(error: Exception, operation: str) -> ExternalServiceError:
    status = None
    if isinstance(error, ClientError):
        status = error.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
    # botocore가 이미 재시도했다. 남은 실패 중 5xx·연결 오류만 다음 배치에서 다시 해 볼 만하다
    retryable = status is None or status >= 500
    return ExternalServiceError(
        SERVICE,
        f"{operation} 실패 ({type(error).__name__})",
        status_code=status,
        retryable=retryable,
    )
