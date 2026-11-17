import io
import json
import zipfile
from collections.abc import Callable
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx2
import pytest

from oinkoink_ai.core.config import Settings

FIXTURES = Path(__file__).parents[1] / "fixtures" / "lh"
FAKE_KEY = "fake-data-go-kr-key-0000"
LIST_URL = "https://apis.example/lhLeaseNoticeInfo1"
DETAIL_URL = "https://apis.example/getLeaseNoticeDtlInfo1"
SUPPLY_URL = "https://apis.example/getLeaseNoticeSplInfo1"

PDF = b"%PDF-1.7\n%fake\n"
JPG = b"\xff\xd8\xff\xe0fake-jpeg"
PNG = b"\x89PNG\r\n\x1a\nfake-png"
HTML = b"<!DOCTYPE html><html><body>error</body></html>"


def make_zip(entries: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, body in entries.items():
            archive.writestr(name, body)
    return buffer.getvalue()


HWPX = make_zip({"mimetype": b"application/hwp+zip", "Contents/section0.xml": b"<x/>"})
XLSX = make_zip(
    {
        "[Content_Types].xml": b'<Types><Override ContentType="application/'
        b'vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>',
        "xl/workbook.xml": b"<workbook/>",
    }
)


@pytest.fixture
def make_settings(monkeypatch: pytest.MonkeyPatch):
    """개발자 셸의 환경 변수가 섞이지 않는 `Settings`."""
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)

    def _make(**values: object) -> Settings:
        defaults: dict[str, object] = {
            "data_go_kr_key": FAKE_KEY,
            "lh_list_url": LIST_URL,
            "lh_detail_url": DETAIL_URL,
            "lh_supply_url": SUPPLY_URL,
            "lh_request_interval_seconds": 0,
        }
        return Settings(**{**defaults, **values})

    return _make


def load_fixture(name: str) -> object:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def _attachment_body(file_name: str) -> bytes:
    extension = file_name.rsplit(".", 1)[-1].lower()
    return {"pdf": PDF, "hwpx": HWPX, "xlsx": XLSX, "jpg": JPG, "png": PNG}.get(extension, b"x")


def _file_names_by_url() -> dict[str, str]:
    names: dict[str, str] = {}
    for path in FIXTURES.glob("detail_*.json"):
        for block in json.loads(path.read_text(encoding="utf-8")):
            for key in ("dsAhflInfo", "dsSbdAhfl"):
                for item in block.get(key, []) or []:
                    names[item["AHFL_URL"]] = item["CMN_AHFL_NM"]
    return names


class FakeLH:
    """녹화 응답을 돌려주는 가짜 LH 서버. `overrides`로 URL별 응답을 바꾼다."""

    def __init__(self) -> None:
        self.requests: list[httpx2.Request] = []
        self.names = _file_names_by_url()
        self.overrides: dict[str, Callable[[], httpx2.Response]] = {}

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        url = str(request.url)
        for prefix, respond in self.overrides.items():
            if url.startswith(prefix):
                return respond()
        query = parse_qs(urlsplit(url).query)
        if url.startswith(LIST_URL):
            return httpx2.Response(200, json=load_fixture(f"list_06_page{query['PAGE'][0]}.json"))
        if url.startswith(DETAIL_URL):
            return httpx2.Response(200, json=load_fixture(f"detail_{query['PAN_ID'][0]}.json"))
        if url.startswith(SUPPLY_URL):
            # 공급정보 녹화가 없는 공고는 활용신청 전 키처럼 거절한다(783)
            name = f"supply_{query['PAN_ID'][0]}.json"
            if not (FIXTURES / name).exists():
                return httpx2.Response(403)
            return httpx2.Response(200, json=load_fixture(name))
        if "lhImageView2.do" in url:
            name = self.names[url]
            src = f"/upload/Files/{name}"
            # 실제 뷰어처럼 onerror에 대체 이미지 주소가 붙어 있다
            page = (
                f'<html><body><img src="{src}" alt="" '
                "onerror=\"this.src='/images/co/na/noImg.gif'\"/></body></html>"
            )
            return httpx2.Response(200, content=page.encode())
        if "noImg.gif" in url:
            return httpx2.Response(200, content=JPG + b"-placeholder")
        if "/upload/Files/" in url:
            return httpx2.Response(200, content=_attachment_body(url))
        if url in self.names:
            return httpx2.Response(200, content=_attachment_body(self.names[url]))
        return httpx2.Response(404)


@pytest.fixture
def fake_lh() -> FakeLH:
    return FakeLH()
