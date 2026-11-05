"""S3ObjectStore: botocore Stubber로 S3 응답을 꾸민다. 실제 S3를 부르지 않는다."""

import io

import boto3
import pytest
from botocore.response import StreamingBody
from botocore.stub import Stubber

from oinkoink_ai.core.config import Settings
from oinkoink_ai.core.errors import ConfigError, ExternalServiceError
from oinkoink_ai.store.object_store import (
    MemoryObjectStore,
    ObjectNotFoundError,
    S3ObjectStore,
    build_parse_meta_key,
    build_parse_result_key,
)

BUCKET = "test-bucket"


@pytest.fixture
def s3():
    client = boto3.client(
        "s3",
        region_name="ap-northeast-2",
        aws_access_key_id="test-access-0000",
        aws_secret_access_key="test-secret-0000",
    )
    with Stubber(client) as stubber:
        store = S3ObjectStore(Settings(s3_bucket=BUCKET), client=client)
        yield store, stubber
        stubber.assert_no_pending_responses()


def test_keys_follow_infra_rules() -> None:
    assert build_parse_result_key("abc", "1234abcd") == "parsed/abc/1234abcd.json"
    assert build_parse_meta_key("abc", "1234abcd") == "parsed/abc/1234abcd.meta.json"


def test_has_object(s3) -> None:
    store, stubber = s3
    stubber.add_response("head_object", {}, {"Bucket": BUCKET, "Key": "parsed/a.json"})
    stubber.add_client_error("head_object", "404", http_status_code=404)

    assert store.has_object("parsed/a.json") is True
    assert store.has_object("parsed/b.json") is False


def test_get_and_save_object(s3) -> None:
    store, stubber = s3
    body = StreamingBody(io.BytesIO(b"{}"), 2)
    stubber.add_response("get_object", {"Body": body}, {"Bucket": BUCKET, "Key": "parsed/a.json"})
    stubber.add_client_error("get_object", "NoSuchKey", http_status_code=404)
    stubber.add_response(
        "put_object",
        {},
        {
            "Bucket": BUCKET,
            "Key": "parsed/c.json",
            "Body": b"{}",
            "ContentType": "application/json",
        },
    )

    assert store.get_object("parsed/a.json") == b"{}"
    with pytest.raises(ObjectNotFoundError):
        store.get_object("parsed/missing.json")
    store.save_object("parsed/c.json", b"{}", "application/json")


def test_access_denied_is_service_error(s3) -> None:
    store, stubber = s3
    stubber.add_client_error("put_object", "AccessDenied", http_status_code=403)

    with pytest.raises(ExternalServiceError) as error:
        store.save_object("raw/x.pdf", b"x", "application/pdf")

    assert error.value.status_code == 403 and error.value.retryable is False


def test_missing_settings_name_variable(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("S3_BUCKET", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"):
        monkeypatch.delenv(name, raising=False)

    with pytest.raises(ConfigError, match="S3_BUCKET"):
        S3ObjectStore(Settings())
    with pytest.raises(ConfigError, match="AWS_ACCESS_KEY_ID"):
        S3ObjectStore(Settings(s3_bucket=BUCKET))


def test_memory_store() -> None:
    store = MemoryObjectStore()
    store.save_object("k", b"v", "text/plain")

    assert store.has_object("k") and store.get_object("k") == b"v"
    with pytest.raises(ObjectNotFoundError):
        store.get_object("missing")
