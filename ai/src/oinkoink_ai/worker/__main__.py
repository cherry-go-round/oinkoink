"""ai-worker 진입점. `python -m oinkoink_ai.worker [serve | run-local …]`.

- `serve`(기본): 계속 떠 있으면서 몇십 초마다 대기 배치(batch_job)를 하나씩 가져간다.
  가져간 배치는 `batch.run_batch`가 수집 → 상품 분류 → 공고별 run_notice로 돈다(294). 배치가
  예상하지 못한 예외로 끝나면 그 배치를 FAILED로 닫는다(RUNNING으로 남기지 않는다).
  시작할 때 필요한 환경 변수가 비었거나 DB에 붙지 못하면 0이 아닌 코드로 끝난다(배포가 실패로
  보고 이전 버전으로 되돌린다). 실행 중의 DB 오류는 기록만 하고 다음 차례에 다시 해 본다.
  종료 신호(SIGTERM·Ctrl+C)를 받으면 지금 하던 배치를 마치고 나간다. docker stop은 기본 10초 뒤
  강제 종료하므로 배치가 끊길 수 있고, 그 배치는 다음 시작 때 FAILED로 닫는다(391).
- `run-local MANIFEST [MANIFEST …]`: 로컬 파일로 공고를 처리한다(229 제주 실행·개발 확인용).
  여럿이면 공고마다 `--out/{공고 버전 id}/`에 쓰고, `--provider anthropic`이면 서버 배치처럼
  Message Batch 회차를 합쳐 채운다(529).
  실제 Upstage·GMS를 부른다(크레딧). 파싱 응답·원본·처리 기록은 `--store-dir` 폴더에 둔다.
  `--s3`면 실제 S3(`S3_BUCKET`)에 쓴다(개발 서버 DB에 넣을 때, 230). `--save-db`면
  `POSTGRES_*` DB에 저장한다. GMS 응답은 `--store-dir/llm-cache/`에 두고 같은 요청이면 다시
  쓴다(`llm_cache.py`). 공고당 크레딧 상한은 `--credit-limit`로 이번 실행만 바꿀 수 있다.
  `--dry-run`이면 파싱 → 묶음 나누기까지만 하고 GMS를 부르지 않는다. 묶음표는 `report.json`에
  남는다(499 개발셋).
- `collect-lh --from YYYY-MM-DD --to YYYY-MM-DD`: LH 공고를 받아 원본을 `--store-dir` 폴더
  (`--s3`면 실제 S3)의 `raw/`에 두고 수집 결과를 `--out` JSON에 쓴다(279). 공공데이터포털·LH
  첨부 서버만 부르고 DB에는 쓰지 않는다. 손으로 실제 API를 확인할 때 쓴다.
- `collect-sh --from … --to …`: SH 청약 게시판으로 같은 일을 한다(295). 키는 필요 없다.
- `collect-gh --from … --to …`: GH 청약센터로 같은 일을 한다(296). 키는 필요 없다.
- `collect-*`에 `--ids`(게시글 id 쉼표)를 주면 목록은 기간으로 받고 그 게시글만 상세·첨부를
  받는다(499 개발셋 표본).
- `fill-complexes --from … --to …`: 이미 저장한 LH 공고의 단지 위치를 채운다(505). 그 기간의 LH
  목록·상세를 다시 받아 DB에 있는 게시글만 단지 목록을 꺼내고, 위치·주변 시설을 찾아 저장한다.
  배치는 저장한 공고를 다시 받지 않아서, 505 전에 저장한 공고는 이 명령으로 채운다. LH는
  공급정보도 함께 받아 단지 주택형·단지별 일정·응답 원본과 단지 이미지의 단지명을 채운다(783).
  `--agency GH [--ids NV…]`는 저장한 GH 공고의 상세 화면을 다시 받아 지구를, `--agency SH`는
  SH주택정보에서 모집단위의 단지를 찾아 채운다(507). SH는 단지 행이 이미 있으면 건너뛴다.
- `fill-floor-plans [--agency LH|SH|GH] [--ids NV…]`: 이미 저장한 공고(현재 버전)에 주택형별
  평면도를 채운다(623). `--refresh`면 평면도가 있는 버전도 다시 찾아 단지 이름·주택형을
  고친다(628). LH·GH 공고 화면, 마이홈포털(기존 LH 단지), SH주택정보(SH 단지)를
  부르고 이미지를 S3에 둔다. 평면도 행이 이미 있는 버전은 건너뛴다. 배치는 새로 저장한 공고마다
  같은 일을 한다.
- `fill-house-complexes [--ids NV…]`: 기관 단지가 없는 현재 공고 버전(매입임대)에 주택목록 주택의
  건물을 단지로 찾아 저장한다(506). 단지 행이 이미 있는 버전은 건너뛴다. 배치는 새로 저장한 공고마다
  같은 일을 한다.
- `refresh-nearby`: 이미 저장한 단지 행 중 주변 시설이 옛 종류인 행만 저장된 좌표로 시설을 다시
  구한다(520). 카카오 로컬만 부르고 기관 API는 부르지 않아서 QA 공고 행도 고친다.
- `relocate-evidence NV… [--apply]`: 523 전에 원본 HWP·HWPX로 파싱한 근거 조항(Q&A)을 보기용 PDF
  위치로 옮긴 다음 차수를 만든다(615). 기본은 Upstage만 부르고 맞추기 결과를 로그에 남긴다.
  `--apply`면 새 차수를 저장·공개하고 `runs/{공고 버전}/{차수}/report.json`에 보고를 둔다.
- `reextract-plan [--shape …] [--ids NV…] [--out FILE]`: 공개 차수에서 문제 모양
  (`validate/shapes.py`)에 맞는 묶음, 처리 기록 유무, 예상 크레딧을 낸다(500). DB·S3를 읽기만 한다.
- `reextract --plan FILE [--apply]`: 계획한 묶음만 GMS로 다시 부르고 나머지는 공개 차수의 처리
  기록을 재생한다(500). `--apply`가 없으면 GMS 없이 재생만 해 공개 차수와 같은지 본다(0크레딧).
  `--apply`면 새 차수를 저장·공개하고 처리 기록·보고를 `runs/{공고 버전}/{새 차수}/`에 둔다.
- `reextract-backfill NV --records DIR [--apply]`: 손으로 적재한 공개 차수에 로컬 처리 기록을
  채운다. 재생 결과가 공개 차수와 같을 때만 올린다(500).
- `reextract-docs --ids NV,… [--apply]`: 서류 묶음만 GMS로 다시 부르고 나머지 객체는 공개 차수
  그대로 둔다(652). 처리 기록이 없어도 된다. `--apply`가 없으면 서류 묶음·어림 크레딧만 낸다.
- `link-complexes [--ids NV…] [--apply]`: LH 공고 공개 차수의 모집단위·배정·임대조건을
  공고 단지·공급 주택형에 잇는다(784). 기본은 맞춘 수만 세고, `--apply`면 연결 행을 저장한다.
  `--ids`가 없으면 LH 현재 공고 버전 전부다. 공급 주택형은 `fill-complexes`가 채운다. SH·GH 공고도
  `--ids`로 주면 모집단위만 단지에 잇는다(814).
"""

from __future__ import annotations

import argparse
import json
import logging
import signal
import sys
import threading
from collections import Counter
from collections.abc import Callable, Sequence
from contextlib import AbstractContextManager, ExitStack, nullcontext
from datetime import date, datetime
from functools import partial
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlsplit
from zoneinfo import ZoneInfo

import psycopg

from oinkoink_ai.collect import (
    AgencyCollector,
    GHCollector,
    GHNoticeClient,
    LHCollector,
    LHNoticeClient,
    SHCollector,
    SHNoticeClient,
    collect_notices,
)
from oinkoink_ai.collect.base import redact_url
from oinkoink_ai.collect.gh import parse_gh_complexes
from oinkoink_ai.collect.sh import DEFAULT_SUPPLY_TYPES
from oinkoink_ai.core.config import Settings, get_settings
from oinkoink_ai.core.errors import ConfigError
from oinkoink_ai.core.llm import create_anthropic_client
from oinkoink_ai.core.logging import configure_logging
from oinkoink_ai.core.upstage import UpstageClient
from oinkoink_ai.extract import create_extract_client
from oinkoink_ai.floor_plan import FloorPlanClient, FloorPlanFinder
from oinkoink_ai.floor_plan.sh_houseinfo import SHHouseInfoFinder
from oinkoink_ai.geo.client import GeoClient, can_locate
from oinkoink_ai.schema.codes import (
    Agency,
    DocumentKind,
    FileFormat,
    GroupingBasis,
    HouseFixing,
    LegalType,
    SupplyFrame,
)
from oinkoink_ai.store.complex_links import save_complex_links
from oinkoink_ai.store.complex_store import (
    list_current_notice_versions,
    update_image_complex_names,
)
from oinkoink_ai.store.db import open_connection
from oinkoink_ai.store.floor_plan_store import find_floor_plan_target
from oinkoink_ai.store.jobs import (
    BatchJob,
    finish_batch_job,
    finish_interrupted_batch_jobs,
    start_next_batch_job,
)
from oinkoink_ai.store.notice_store import (
    get_extraction_result,
    get_latest_rule_revision,
    save_notice_revision,
)
from oinkoink_ai.store.object_store import FileObjectStore, ObjectStore, S3ObjectStore
from oinkoink_ai.store.source_response_store import save_source_responses
from oinkoink_ai.worker.batch import BatchLimits, FloorPlanUpdate, run_batch
from oinkoink_ai.worker.complexes import (
    refresh_nearby,
    update_house_complexes,
    update_notice_complexes,
    update_sh_complexes,
)
from oinkoink_ai.worker.convert_pdf import (
    backfill_converted_pdfs,
    build_pdf_converter,
    convert_to_pdf,
)
from oinkoink_ai.worker.floor_plans import update_notice_floor_plans
from oinkoink_ai.worker.llm_batch import BatchFill, BatchFiller, CreditExhaustedError, DirectLLM
from oinkoink_ai.worker.llm_cache import (
    LOCAL_CACHE_PREFIX,
    SERVER_CACHE_PREFIX,
    CachedLLM,
    RecordedLLM,
)
from oinkoink_ai.worker.pipeline import (
    NoticeSource,
    PipelineDeps,
    ReadOnlyStore,
    SourceFile,
    build_upstage_parse,
    fill_notice_batches,
    run_notice,
)
from oinkoink_ai.worker.reextract_commands import (
    run_reextract,
    run_reextract_backfill,
    run_reextract_docs,
    run_reextract_plan,
)
from oinkoink_ai.worker.relocate_evidence import relocate_evidence

logger = logging.getLogger("oinkoink_ai.worker")

EXIT_CONFIG = 2
EXIT_DB = 1
KST = ZoneInfo("Asia/Seoul")

type Connect = Callable[[Settings], AbstractContextManager[psycopg.Connection]]
type RunJob = Callable[[Settings, BatchJob, Connect], object]


def list_missing_settings(settings: Settings) -> list[str]:
    """ai-worker에 꼭 있어야 하는 환경 변수 중 빈 것의 이름(값은 보지 않는다)."""
    secrets = {
        "GMS_API_KEY": settings.gms_api_key,
        "UPSTAGE_API_KEY": settings.upstage_api_key,
        "POSTGRES_PASSWORD": settings.postgres_password,
        "DATA_GO_KR_KEY": settings.data_go_kr_key,
        "AWS_ACCESS_KEY_ID": settings.aws_access_key_id,
        "AWS_SECRET_ACCESS_KEY": settings.aws_secret_access_key,
    }
    missing = [name for name, value in secrets.items() if not value or not value.get_secret_value()]
    if not settings.s3_bucket:
        missing.append("S3_BUCKET")
    return missing


def serve(
    settings: Settings,
    *,
    stop: threading.Event,
    connect: Connect = open_connection,
    run_job: RunJob | None = None,
    max_ticks: int | None = None,
) -> int:
    """대기 배치를 가져가는 반복. 종료 코드를 돌려준다. `run_job`은 테스트가 바꿔 끼운다."""
    missing = list_missing_settings(settings)
    if missing:
        logger.error("환경 변수가 비어 있어 시작하지 않는다: %s", ", ".join(missing))
        return EXIT_CONFIG
    try:
        with connect(settings) as conn:
            conn.execute("SELECT 1")
            interrupted = finish_interrupted_batch_jobs(conn)
    except Exception as error:  # 접속 정보는 남기지 않는다
        logger.error("DB에 붙지 못해 시작하지 않는다 (%s)", type(error).__name__)
        return EXIT_DB
    if interrupted:
        logger.warning("끊겨서 실행 중으로 남은 배치 %s를 FAILED로 닫았다", interrupted)
    logger.info("ai-worker 시작: %s초마다 대기 배치를 본다", settings.worker_poll_seconds)

    ticks = 0
    while not stop.is_set() and (max_ticks is None or ticks < max_ticks):
        ticks += 1
        try:
            _run_next_job(settings, connect, run_job or run_batch_job)
        except Exception:
            logger.exception("배치 확인 중 오류, 다음 차례에 다시 본다")
        stop.wait(settings.worker_poll_seconds)
    logger.info("ai-worker 종료")
    return 0


def _run_next_job(settings: Settings, connect: Connect, run_job: RunJob) -> None:
    with connect(settings) as conn:
        job = start_next_batch_job(conn)
    if job is None:
        return
    logger.info("배치 %d(%s) 시작", job.batch_job_id, job.kind)
    try:
        run_job(settings, job, connect)
    except Exception as error:
        # run_batch가 끝내지 못한 배치(수집기·DB 준비 오류 등). 메시지에 비밀값이 섞일 수 있어
        # 예외 이름만 남긴다
        logger.exception("배치 %d 실패", job.batch_job_id)
        with connect(settings) as conn:
            finish_batch_job(conn, job.batch_job_id, {}, error=type(error).__name__)


def run_batch_job(settings: Settings, job: BatchJob, connect: Connect) -> None:
    """실제 기관 수집기(LH·SH·GH)·S3·Upstage·GMS로 배치 하나를 돈다(294·295·296)."""
    store = S3ObjectStore(settings)
    with (
        LHNoticeClient(settings) as lh_client,
        SHNoticeClient(settings) as sh_client,
        GHNoticeClient(settings) as gh_client,
        UpstageClient(settings) as upstage,
        _open_geo_client(settings) as geo,
        FloorPlanClient(settings) as floor_plan_client,
    ):
        # 멈춘 공고를 다음 배치가 다시 해도 끝난 묶음은 다시 과금하지 않는다(360)
        llm, batch, fallback = build_extract_llm(settings, store, SERVER_CACHE_PREFIX)
        deps = PipelineDeps(
            store=store,
            llm=llm,
            batch=batch,
            fallback_llm=fallback,
            model=settings.gms_extract_model,
            parse=build_upstage_parse(upstage, store),
            credit_base=settings.gms_notice_credit_base,
            credit_per_page=settings.gms_notice_credit_per_page,
            max_attempts=settings.gms_retry_attempts,
            convert_pdf=build_pdf_converter(store),
        )
        run_batch(
            job,
            collectors=[
                LHCollector(lh_client),
                SHCollector(sh_client, supply_types=list_sh_supply_types(settings)),
                GHCollector(gh_client),
            ],
            connect=lambda: connect(settings),
            deps=deps,
            limits=BatchLimits(
                collect_days=settings.batch_collect_days,
                max_notices=settings.batch_max_notices,
                credit_limit=settings.batch_credit_limit,
                recheck_limit=settings.batch_recheck_limit,
                notice_credit_estimate=settings.batch_notice_credit_estimate,
            ),
            today=datetime.now(KST).date(),
            geo=geo,
            floor_plans=_build_floor_plan_update(settings, connect, store, floor_plan_client),
            sh_finder=SHHouseInfoFinder(floor_plan_client, settings.sh_base_url),
        )


def _build_floor_plan_update(
    settings: Settings, connect: Connect, store: ObjectStore, client: FloorPlanClient
) -> FloorPlanUpdate | None:
    """저장한 공고 버전 하나의 평면도 채우기(623). 설정으로 껐으면 None."""
    if not settings.floor_plan_enabled:
        return None
    finder = FloorPlanFinder(client, settings)
    return partial(update_notice_floor_plans, lambda: connect(settings), store, client, finder)


def run_fill_floor_plans(
    settings: Settings,
    connect: Connect,
    *,
    agencies: Sequence[Agency],
    ids: Sequence[str],
    refresh: bool = False,
) -> int:
    """이미 저장한 공고의 현재 버전에 평면도를 채운다(623). `ids`가 있으면 그 버전만.

    `refresh`(628)면 평면도 행이 있는 버전도 다시 찾아 단지 이름·주택형을 고친다.
    """
    if ids:
        targets = list(ids)
    else:
        with connect(settings) as conn:
            targets = [v for a in agencies for v in list_current_notice_versions(conn, a).values()]
    store = S3ObjectStore(settings)
    total: Counter[str] = Counter()
    with FloorPlanClient(settings) as client:
        finder = FloorPlanFinder(client, settings)
        for notice_version_id in targets:
            total.update(
                update_notice_floor_plans(
                    lambda: connect(settings),
                    store,
                    client,
                    finder,
                    notice_version_id,
                    refresh=refresh,
                )
            )
    logger.info("fill-floor-plans: 공고 버전 %d개, %s", len(targets), dict(total))
    return 0


def build_extract_llm(
    settings: Settings, store: ObjectStore, prefix: str
) -> tuple[Any, BatchFiller | None, Any]:
    """추출 LLM, Message Batch 채우기, GMS 대체(515).

    `LLM_PROVIDER=anthropic`이고 키가 있으면 Claude API 직접 호출(지시문 1시간 캐시)과 배치 회차를
    쓴다. 크레딧이 떨어지면 파이프라인이 GMS 대체로 넘긴다. 아니면 지금처럼 GMS만 쓴다.
    """
    client = create_anthropic_client(settings)
    try:
        gms = CachedLLM(create_extract_client(settings), store, prefix)
    except ConfigError:
        if client is None:
            raise
        gms = None  # run-local을 직접 호출로만 돌린다(GMS 키 없음)
    if client is None:
        return gms, None, None
    batch = BatchFiller(
        client,
        store,
        prefix,
        poll_seconds=settings.anthropic_batch_poll_seconds,
        wait_seconds=settings.anthropic_batch_wait_minutes * 60,
        max_rounds=settings.anthropic_batch_max_rounds,
    )
    return CachedLLM(DirectLLM(client), store, prefix), batch, gms


def _open_geo_client(settings: Settings) -> AbstractContextManager[GeoClient | None]:
    """도로명주소·VWorld 키가 있으면 위치 클라이언트, 없으면 None(단지는 위치 없이 저장)."""
    if can_locate(settings):
        return GeoClient(settings)
    logger.warning("JUSO_API_KEY·VWORLD_API_KEY가 비어 단지 위치를 찾지 않는다")
    return nullcontext(None)


def run_fill_complexes(settings: Settings, start: date, end: date, connect: Connect) -> int:
    """이미 저장한 LH 공고의 단지 위치를 채운다(505). 저장한 공고 수만큼 상세를 다시 받는다."""
    with connect(settings) as conn:
        saved = list_current_notice_versions(conn, Agency.LH)
    with LHNoticeClient(settings) as lh_client, _open_geo_client(settings) as geo:
        collector = LHCollector(lh_client)
        listings = [n for n in collector.fetch_notices(start, end) if n.source_notice_id in saved]
        logger.info(
            "fill-complexes %s~%s: 저장한 LH 공고 %d건 중 %d건",
            start,
            end,
            len(saved),
            len(listings),
        )
        filled = 0
        images = 0
        for listed in listings:
            detail = collector.fetch_detail(listed)
            version_id = saved[listed.source_notice_id]
            update_notice_complexes(lambda: connect(settings), geo, version_id, detail.complexes)
            names = {
                redact_url(ref.source_url): ref.complex_name
                for ref in detail.attachments
                if ref.complex_name
            }
            with connect(settings) as conn:
                save_source_responses(conn, version_id, detail.source_responses)
                images += update_image_complex_names(conn, version_id, names)
            filled += 1 if detail.complexes else 0
    logger.info("fill-complexes: 단지가 있는 공고 %d건, 단지명을 채운 이미지 %d건", filled, images)
    return 0


def run_link_complexes(
    settings: Settings, connect: Connect, ids: Sequence[str], *, apply: bool
) -> int:
    """공고 공개 차수를 단지·공급 주택형에 잇는다(784, SH·GH는 모집단위만 814). `apply`가 아니면
    세기만 한다. `ids`가 없으면 LH 현재 공고 버전 전부다.
    """
    with connect(settings) as conn:
        targets = list(ids) or list(list_current_notice_versions(conn, Agency.LH).values())
    units: Counter[str] = Counter()
    house_types: Counter[str] = Counter()
    linked = 0
    keys_filled = 0
    floor_plans: Counter[str] = Counter()
    floor_plan_keys = 0
    for version_id in targets:
        with connect(settings) as conn:
            if not apply:
                conn.read_only = True
            summary = save_complex_links(conn, version_id, apply=apply)
        if summary is None:
            continue
        linked += 1
        units.update(summary.units)
        house_types.update(summary.house_types)
        keys_filled += summary.keys_filled
        floor_plans.update(summary.floor_plans)
        floor_plan_keys += len(summary.floor_plan_keys)
        logger.info(
            "link-complexes %s: 모집단위 %s, 주택형 %s, 평면도 %s",
            version_id,
            dict(summary.units),
            dict(summary.house_types),
            dict(summary.floor_plans),
        )
    logger.info(
        "link-complexes%s: 공고 %d/%d, 모집단위 %s, 주택형 %s, 키를 고친 주택형 행 %d,"
        " 평면도 %s(키가 바뀐 평면도 %d)",
        "" if apply else "(세기만)",
        linked,
        len(targets),
        dict(units),
        dict(house_types),
        keys_filled,
        dict(floor_plans),
        floor_plan_keys,
    )
    return 0


def run_fill_agency_complexes(
    settings: Settings, connect: Connect, agency: Agency, ids: Sequence[str]
) -> int:
    """저장한 GH·SH 공고의 단지 위치를 채운다(507). `ids`가 없으면 그 기관의 현재 공고 버전 전부."""
    if not can_locate(settings):
        logger.error("JUSO_API_KEY·VWORLD_API_KEY가 비어 단지 위치를 찾지 않는다")
        return 1
    if ids:
        targets = list(ids)
    else:
        with connect(settings) as conn:
            targets = list(list_current_notice_versions(conn, agency).values())
    total: Counter[str] = Counter()
    open_db = partial(connect, settings)
    with ExitStack() as stack:
        geo = stack.enter_context(GeoClient(settings))
        if agency is Agency.GH:
            gh_client = stack.enter_context(GHNoticeClient(settings))
        else:
            client = stack.enter_context(FloorPlanClient(settings))
            finder = SHHouseInfoFinder(client, settings.sh_base_url)
        for notice_version_id in targets:
            if agency is Agency.SH:
                total.update(update_sh_complexes(open_db, geo, finder, notice_version_id))
                continue
            with open_db() as conn:
                target = find_floor_plan_target(conn, notice_version_id)
            if target is None or not target.source_url:
                total["missing"] += 1
                continue
            params = dict(parse_qsl(urlsplit(target.source_url).query))
            complexes = parse_gh_complexes(gh_client.fetch_notice_detail(params))
            total.update(update_notice_complexes(open_db, geo, notice_version_id, complexes))
            total["buildings"] += len(complexes)
    logger.info("fill-complexes %s: 공고 버전 %d개, %s", agency, len(targets), dict(total))
    return 0


def run_fill_house_complexes(settings: Settings, connect: Connect, ids: Sequence[str]) -> int:
    """주택목록 주택의 건물을 단지로 채운다(506). `ids`가 없으면 세 기관의 현재 공고 버전 전부."""
    if not can_locate(settings):
        logger.error("JUSO_API_KEY·VWORLD_API_KEY가 비어 건물 위치를 찾지 않는다")
        return 1
    if ids:
        targets = list(ids)
    else:
        with connect(settings) as conn:
            targets = [v for a in Agency for v in list_current_notice_versions(conn, a).values()]
    total: Counter[str] = Counter()
    with GeoClient(settings) as geo:
        for notice_version_id in targets:
            total.update(update_house_complexes(lambda: connect(settings), geo, notice_version_id))
    logger.info("fill-house-complexes: 공고 버전 %d개, %s", len(targets), dict(total))
    return 0


def run_convert_pdf(settings: Settings, connect: Connect, *, apply: bool) -> int:
    """저장한 HWP·HWPX 첨부를 보기용 PDF로 바꾼다(523). 바꾸지 못한 파일이 있으면 1."""
    store = S3ObjectStore(settings)
    counts = backfill_converted_pdfs(lambda: connect(settings), store, convert_to_pdf, apply=apply)
    return 1 if counts["failed"] else 0


def run_relocate_evidence(
    settings: Settings, connect: Connect, version_ids: Sequence[str], *, apply: bool
) -> int:
    """원본 HWP·HWPX로 파싱한 근거 조항을 보기용 PDF 위치로 옮긴 다음 차수를 만든다(615).

    기본은 DB·S3를 읽기만 하고 문서별 맞추기 결과를 로그에 남긴다(Upstage는 부르고 캐시는 안 남김).
    `apply`면 파싱 캐시를 남기고 공고 버전마다 새 차수를 저장·공개한 뒤 처리 기록 자리에 보고를
    둔다.
    """
    s3 = S3ObjectStore(settings)
    store: ObjectStore = s3 if apply else ReadOnlyStore(s3)
    with UpstageClient(settings) as upstage:
        parse = build_upstage_parse(upstage, store)
        for version_id in version_ids:
            with connect(settings) as conn:
                conn.read_only = not apply
                result = get_extraction_result(conn, version_id)
                revision = get_latest_rule_revision(conn, version_id) + 1
                relocation = relocate_evidence(result, revision=revision, store=store, parse=parse)
                report = relocation.to_report()
                logger.info("relocate-evidence %s", json.dumps(report, ensure_ascii=False))
                if not apply or relocation.result is None:
                    continue
                saved = save_notice_revision(conn, relocation.result)
                s3.save_object(
                    f"runs/{version_id}/{revision}/report.json",
                    json.dumps(report, ensure_ascii=False, indent=2).encode(),
                    "application/json",
                )
                logger.info(
                    "relocate-evidence %s: 차수 %d 저장, 공개=%s",
                    version_id,
                    revision,
                    saved.published,
                )
    return 0


def run_refresh_nearby(settings: Settings, connect: Connect) -> int:
    """주변 시설이 옛 종류인 단지 행을 다시 채운다(520). 실패한 행이 있으면 1."""
    with GeoClient(settings) as geo:
        counts = refresh_nearby(lambda: connect(settings), geo)
    return 1 if counts["failed"] else 0


def run_local(
    manifest_paths: Sequence[Path],
    *,
    settings: Settings,
    store_dir: Path,
    out_dir: Path,
    save_db: bool,
    use_s3: bool = False,
    credit_limit: int | None = None,
    replay_dir: Path | None = None,
    live_bundles: frozenset[str] = frozenset(),
    dry_run: bool = False,
) -> int:
    """목록 파일의 공고를 실제 Upstage·GMS로 처리하고 결과를 `out_dir`에 쓴다.

    `replay_dir`를 주면 GMS 대신 그 폴더의 처리 기록을 재생한다(`llm_cache.RecordedLLM`).
    `live_bundles`의 묶음만 실제 GMS를 부른다. `dry_run`이면 묶음 나누기까지만 한다(GMS 0).
    목록 파일이 여럿이면 공고마다 `out_dir/{공고 버전 id}/`에 쓰고, 직접 호출이면 서버 배치처럼
    회차를 합쳐 채운다(529).
    """
    sources = [load_manifest(path) for path in manifest_paths]
    store: ObjectStore = S3ObjectStore(settings) if use_s3 else FileObjectStore(store_dir)
    cached, batch, fallback = build_extract_llm(
        settings, FileObjectStore(store_dir), LOCAL_CACHE_PREFIX
    )
    llm: CachedLLM | RecordedLLM = cached
    if replay_dir is not None:
        llm = RecordedLLM(replay_dir, live=live_bundles, fallback=cached)
        batch = fallback = None
    with UpstageClient(settings) as upstage:
        deps = PipelineDeps(
            store=store,
            llm=llm,  # messages.parse만 감싼 클라이언트(추출은 그것만 쓴다)
            model=settings.gms_extract_model,
            parse=build_upstage_parse(upstage, store),
            credit_base=settings.gms_notice_credit_base,
            credit_per_page=settings.gms_notice_credit_per_page,
            credit_limit=credit_limit,
            max_attempts=settings.gms_retry_attempts,
            dry_run=dry_run,
            batch=batch,
            fallback_llm=fallback,
        )
        fills: dict[str, BatchFill] = {}
        if deps.batch is not None and not dry_run and len(sources) > 1:
            builds = {s.notice_version_id: (lambda s=s: s) for s in sources}
            try:
                fills = fill_notice_batches(builds, deps, deps.batch)
            except CreditExhaustedError as error:  # 공고마다 다시 부르며 GMS로 넘어간다
                logger.warning("회차를 합쳐 채우지 못함(크레딧 부족): %s", error)
        with open_connection(settings) if save_db else nullcontext() as conn:
            if conn is not None:
                deps.save = lambda result: save_notice_revision(conn, result)
            runs = [run_notice(s, deps, fill=fills.get(s.notice_version_id)) for s in sources]

    for source, run in zip(sources, runs, strict=True):
        target = out_dir if len(sources) == 1 else out_dir / source.notice_version_id
        target.mkdir(parents=True, exist_ok=True)
        (target / "report.json").write_text(
            json.dumps(run.report, ensure_ascii=False, indent=2, default=str), encoding="utf-8"
        )
        if run.result is not None:
            (target / "extraction-result.json").write_text(
                run.result.model_dump_json(indent=2, by_alias=True), encoding="utf-8"
            )
        logger.info(
            "run-local %s: %s 추정 %d크레딧 저장=%s",
            source.notice_version_id,
            run.status,
            run.est_credits,
            run.saved,
        )
    logger.info("run-local 기록 재사용 %d회", llm.reused)
    return 0 if all(run.status in ("SAVED", "DRY_RUN") for run in runs) else 3


def list_sh_supply_types(settings: Settings) -> tuple[str, ...]:
    """`SH_SUPPLY_TYPES`(쉼표). 비우면 주택임대 종류 전체."""
    types = tuple(t.strip() for t in settings.sh_supply_types.split(",") if t.strip())
    return types or DEFAULT_SUPPLY_TYPES


def run_collect(
    agency: Agency,
    start: date,
    end: date,
    *,
    settings: Settings,
    types: Sequence[str],
    store_dir: Path,
    out_path: Path,
    use_s3: bool = False,
    limit: int | None = None,
    ids: Sequence[str] = (),
) -> int:
    """기관 공고를 받아 원본을 저장소 `raw/`에 두고 수집 결과를 `out_path`에 쓴다. DB는 안 쓴다.

    `types`는 LH면 상위 유형 코드, SH면 주택임대 종류 코드, GH면 분류 코드(비우면 전체)다.
    `ids`를 주면 그 게시글만 상세·첨부를 받는다.
    """
    wanted = frozenset(ids)
    store: ObjectStore = S3ObjectStore(settings) if use_s3 else FileObjectStore(store_dir)
    with ExitStack() as stack:
        collector = create_collector(agency, settings, stack, types)
        result = collect_notices(
            collector,
            store,
            start,
            end,
            limit=limit,
            skip=(lambda listed: listed.source_notice_id not in wanted) if wanted else None,
        )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(result.to_json_dict(), ensure_ascii=False, indent=2, default=str),
        encoding="utf-8",
    )
    logger.info(
        "collect-%s %s~%s: 공고 %d건, 수집시도 %d건 → %s",
        agency.lower(),
        start,
        end,
        len(result.notices),
        len(result.attempts),
        out_path,
    )
    return 3 if result.is_list_failed else 0


def create_collector(
    agency: Agency, settings: Settings, stack: ExitStack, types: Sequence[str]
) -> AgencyCollector:
    """기관 수집기. HTTP 클라이언트는 `stack`이 닫는다. `types`는 `run_collect`와 같다."""
    if agency is Agency.SH:
        return SHCollector(stack.enter_context(SHNoticeClient(settings)), supply_types=types)
    if agency is Agency.GH:
        return GHCollector(stack.enter_context(GHNoticeClient(settings)), categories=types)
    return LHCollector(stack.enter_context(LHNoticeClient(settings)), upp_types=types)


def load_manifest(path: Path) -> NoticeSource:
    """`run-local` 목록 파일(JSON) → NoticeSource. 파일 경로는 목록 파일 기준 상대 경로다."""
    data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    files = [
        SourceFile(
            document_kind=DocumentKind(item["document_kind"]),
            file_format=FileFormat(item["file_format"]),
            source_label=item["source_label"],
            source_url=item["source_url"],
            content=(path.parent / item["path"]).read_bytes(),
            source_category_label=item.get("source_category_label"),
        )
        for item in data["files"]
    ]
    return NoticeSource(
        notice_id=data["notice_id"],
        notice_version_id=data["notice_version_id"],
        agency=Agency(data["agency"]),
        source_notice_ids=data["source_notice_ids"],
        source_post_key=data["source_post_key"],
        post_url=data["post_url"],
        title=data["title"],
        posted_on=date.fromisoformat(data["posted_on"]),
        collected_at=datetime.fromisoformat(data["collected_at"]),
        supply_frame=SupplyFrame(data["supply_frame"]),
        legal_type=LegalType(data["legal_type"]),
        product_key=data["product_key"],
        files=files,
        grouping_basis=GroupingBasis(data.get("grouping_basis", GroupingBasis.NONE)),
        house_fixing=HouseFixing(data["house_fixing"]) if data.get("house_fixing") else None,
        rule_revision=data.get("rule_revision", 0),
    )


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m oinkoink_ai.worker")
    commands = parser.add_subparsers(dest="command")
    commands.add_parser("serve", help="대기 배치를 가져가며 계속 돈다(기본)")
    local = commands.add_parser("run-local", help="로컬 파일로 공고 처리(실제 Upstage·GMS)")
    local.add_argument("manifest", type=Path, nargs="+", help="목록 파일. 여럿이면 공고마다 처리")
    local.add_argument("--store-dir", type=Path, default=Path(".local-store"))
    local.add_argument("--out", type=Path, default=Path(".local-runs"))
    local.add_argument("--save-db", action="store_true")
    local.add_argument("--s3", action="store_true", help="원본·파싱·처리 기록을 실제 S3에 쓴다")
    local.add_argument("--credit-limit", type=int, help="이번 실행의 공고당 크레딧 상한")
    local.add_argument(
        "--replay", type=Path, help="GMS 대신 이 폴더의 처리 기록(runs/…/llm/)을 재생한다"
    )
    local.add_argument(
        "--dry-run", action="store_true", help="묶음 나누기까지만 한다(GMS를 부르지 않음)"
    )
    local.add_argument(
        "--provider",
        choices=["gms", "anthropic"],
        help="추출 호출처(기본 LLM_PROVIDER). anthropic이면 Message Batch·프롬프트 캐시(515, 과금)",
    )
    local.add_argument(
        "--live",
        default="",
        help="--replay와 함께: 실제 GMS로 부를 묶음 id(쉼표로 구분). 예: SELECTION",
    )
    collect_helps = {
        "collect-lh": ("LH 공고 수집(공공데이터포털·LH 첨부 서버만, DB 안 씀)",
                       "06,13", "상위 유형 코드(쉼표). 06 임대, 13 주거복지"),
        "collect-sh": ("SH 공고 수집(청약 게시판만, DB 안 씀)",
                       ",".join(DEFAULT_SUPPLY_TYPES), "주택임대 종류 코드(쉼표). 07 행복주택 등"),
        "collect-gh": ("GH 공고 수집(청약센터만, DB 안 씀)",
                       "", "분류 코드(쉼표). 비우면 전체. 01 행복주택, 02 국민임대 등"),
    }  # fmt: skip
    for name, (help_text, default_types, types_help) in collect_helps.items():
        collect = commands.add_parser(name, help=help_text)
        collect.add_argument("--from", dest="start", type=date.fromisoformat, required=True)
        collect.add_argument("--to", dest="end", type=date.fromisoformat, required=True)
        collect.add_argument("--types", default=default_types, help=types_help)
        collect.add_argument("--limit", type=int, help="앞에서부터 이만큼만 상세·첨부를 받는다")
        collect.add_argument("--ids", default="", help="이 게시글 id(쉼표)만 상세·첨부를 받는다")
        collect.add_argument("--store-dir", type=Path, default=Path(".local-store"))
        collect.add_argument("--out", type=Path, default=Path(f".local-runs/{name}.json"))
        collect.add_argument("--s3", action="store_true", help="원본을 실제 S3에 쓴다")
    floor = commands.add_parser("fill-floor-plans", help="저장한 공고에 평면도 채우기(623)")
    floor.add_argument("--agency", default="LH,SH,GH", help="기관(쉼표). 기본 LH,SH,GH")
    floor.add_argument("--ids", default="", help="이 공고 버전 id(쉼표)만. 예: NV-SH428-1")
    floor.add_argument(
        "--refresh",
        action="store_true",
        help="평면도가 있는 버전도 다시 찾아 단지 이름·주택형을 고친다(628)",
    )
    fill = commands.add_parser(
        "fill-complexes", help="저장한 공고의 단지 위치 채우기(LH 505, GH·SH 507)"
    )
    fill.add_argument("--agency", default="LH", choices=["LH", "GH", "SH"], help="기관(기본 LH)")
    fill.add_argument("--from", dest="start", type=date.fromisoformat, help="LH만: 목록 시작일")
    fill.add_argument("--to", dest="end", type=date.fromisoformat, help="LH만: 목록 끝일")
    fill.add_argument("--ids", default="", help="GH·SH만: 이 공고 버전 id(쉼표)만")
    houses = commands.add_parser(
        "fill-house-complexes", help="기관 단지가 없는 공고에 주택목록 건물 위치 채우기(506)"
    )
    houses.add_argument("--ids", default="", help="이 공고 버전 id(쉼표)만. 예: NV-M08-1")
    commands.add_parser(
        "refresh-nearby", help="저장한 단지의 주변 시설을 지금 종류로 다시 구하기(520)"
    )
    convert = commands.add_parser(
        "convert-pdf", help="저장한 HWP·HWPX 첨부를 보기용 PDF로 바꾸기(523). 기본은 대상만 센다"
    )
    convert.add_argument("--apply", action="store_true", help="실제로 바꾸고 문서 행에 남긴다")
    relocate = commands.add_parser(
        "relocate-evidence",
        help="원본 HWP로 파싱한 근거 조항을 보기용 PDF 위치로 옮긴 차수 만들기(615). 기본은 보고만",
    )
    relocate.add_argument("notice_version_ids", nargs="+", help="공고 버전 id(예: NV-M08-1)")
    relocate.add_argument("--apply", action="store_true", help="새 차수를 저장·공개한다")
    plan = commands.add_parser("reextract-plan", help="문제 모양에 맞는 묶음과 예상 크레딧(500)")
    plan.add_argument("--shape", default="", help="모양 이름(쉼표). 없으면 모두")
    plan.add_argument("--ids", default="", help="이 공고 버전 id(쉼표)만. 없으면 공개 차수 전체")
    plan.add_argument("--out", type=Path, help="계획 JSON 파일. 없으면 표준 출력")
    rerun = commands.add_parser("reextract", help="계획한 묶음만 GMS로 다시 부르기(500)")
    rerun.add_argument(
        "--plan", type=Path, required=True, help="reextract-plan JSON. -면 표준 입력"
    )
    rerun.add_argument("--apply", action="store_true", help="GMS를 부르고 새 차수를 저장·공개한다")
    rerun.add_argument("--credit-limit", type=int, default=20000, help="공고당 크레딧 상한")
    docs = commands.add_parser("reextract-docs", help="서류 묶음만 GMS로 다시 부르기(652)")
    docs.add_argument("--ids", required=True, help="공고 버전 id(쉼표)")
    docs.add_argument("--apply", action="store_true", help="GMS를 부르고 새 차수를 저장·공개한다")
    docs.add_argument("--credit-limit", type=int, default=20000, help="공고당 크레딧 상한")
    links = commands.add_parser(
        "link-complexes", help="모집단위·주택형을 공고 단지에 잇기(784). 기본은 수만 센다"
    )
    links.add_argument(
        "--ids", default="", help="이 공고 버전 id(쉼표)만(SH·GH 포함). 없으면 LH 현재 버전 전부"
    )
    links.add_argument("--apply", action="store_true", help="연결 행을 저장한다")
    backfill = commands.add_parser("reextract-backfill", help="로컬 처리 기록을 공개 차수에 채우기")
    backfill.add_argument("notice_version_id")
    backfill.add_argument("--records", type=Path, required=True, help="처리 기록 폴더(llm/)")
    backfill.add_argument("--apply", action="store_true", help="같으면 S3에 올린다")
    args = parser.parse_args(argv)
    if args.command == "run-local" and args.live and args.replay is None:
        parser.error("--live는 --replay와 함께 쓴다")
    if args.command == "run-local" and args.dry_run and (args.save_db or args.live):
        parser.error("--dry-run은 --save-db·--live와 함께 쓰지 않는다")

    settings = get_settings()
    configure_logging(settings.log_level, settings.list_secret_values())
    if args.command in collect_helps:
        return run_collect(
            Agency(args.command.removeprefix("collect-").upper()),
            args.start,
            args.end,
            settings=settings,
            types=[t for t in args.types.split(",") if t],
            store_dir=args.store_dir,
            out_path=args.out,
            use_s3=args.s3,
            limit=args.limit,
            ids=[i for i in args.ids.split(",") if i],
        )
    if args.command == "fill-floor-plans":
        return run_fill_floor_plans(
            settings,
            open_connection,
            agencies=[Agency(a.strip().upper()) for a in args.agency.split(",") if a.strip()],
            ids=[i.strip() for i in args.ids.split(",") if i.strip()],
            refresh=args.refresh,
        )
    if args.command == "fill-complexes":
        if args.agency != "LH":
            ids = [i.strip() for i in args.ids.split(",") if i.strip()]
            return run_fill_agency_complexes(settings, open_connection, Agency(args.agency), ids)
        if args.start is None or args.end is None:
            parser.error("LH fill-complexes는 --from·--to가 필요하다")
        return run_fill_complexes(settings, args.start, args.end, open_connection)
    if args.command == "fill-house-complexes":
        return run_fill_house_complexes(
            settings, open_connection, [i.strip() for i in args.ids.split(",") if i.strip()]
        )
    if args.command == "refresh-nearby":
        return run_refresh_nearby(settings, open_connection)
    if args.command == "convert-pdf":
        return run_convert_pdf(settings, open_connection, apply=args.apply)
    if args.command == "relocate-evidence":
        return run_relocate_evidence(
            settings, open_connection, args.notice_version_ids, apply=args.apply
        )
    if args.command == "reextract-plan":
        return run_reextract_plan(
            settings,
            open_connection,
            shapes=[s.strip() for s in args.shape.split(",") if s.strip()] or None,
            ids=[i.strip() for i in args.ids.split(",") if i.strip()],
            out=args.out,
        )
    if args.command == "reextract":
        text = sys.stdin.read() if str(args.plan) == "-" else args.plan.read_text(encoding="utf-8")
        return run_reextract(
            settings,
            open_connection,
            json.loads(text),
            apply=args.apply,
            credit_limit=args.credit_limit,
        )
    if args.command == "reextract-docs":
        return run_reextract_docs(
            settings,
            open_connection,
            [i.strip() for i in args.ids.split(",") if i.strip()],
            apply=args.apply,
            credit_limit=args.credit_limit,
        )
    if args.command == "link-complexes":
        return run_link_complexes(
            settings,
            open_connection,
            [i.strip() for i in args.ids.split(",") if i.strip()],
            apply=args.apply,
        )
    if args.command == "reextract-backfill":
        return run_reextract_backfill(
            settings, open_connection, args.notice_version_id, args.records, apply=args.apply
        )
    if args.command == "run-local":
        if args.provider:
            settings = settings.model_copy(update={"llm_provider": args.provider})
        return run_local(
            args.manifest,
            settings=settings,
            store_dir=args.store_dir,
            out_dir=args.out,
            save_db=args.save_db,
            use_s3=args.s3,
            credit_limit=args.credit_limit,
            replay_dir=args.replay,
            live_bundles=frozenset(filter(None, args.live.split(","))),
            dry_run=args.dry_run,
        )
    stop = threading.Event()
    for signum in (signal.SIGTERM, signal.SIGINT):
        signal.signal(signum, lambda *_: stop.set())
    return serve(settings, stop=stop)


if __name__ == "__main__":
    sys.exit(main())
