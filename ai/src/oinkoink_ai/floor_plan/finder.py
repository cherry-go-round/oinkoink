"""공고 버전 하나의 평면도 찾기(623). 출처 순서를 정한다.

- LH: 공고 상세 화면 → 없으면 단지마다 마이홈포털. 단지 하나 공고는 단지 이름을 비운다
- GH: 공고 상세 화면
- SH: 모집단위(단지)마다 SH주택정보

출처 하나가 실패해도(기관 서버 오류·응답 모양 변화) 다음 출처·단지로 넘어간다. 실패는 건수로
돌려주고 올리지 않는다.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from functools import partial

from oinkoink_ai.core.config import Settings
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.floor_plan.client import FloorPlanClient
from oinkoink_ai.floor_plan.gh_web import fetch_gh_floor_plans
from oinkoink_ai.floor_plan.lh_web import fetch_lh_floor_plans
from oinkoink_ai.floor_plan.models import FloorPlanRef, FloorPlanTarget
from oinkoink_ai.floor_plan.myhome import MyHomeFinder
from oinkoink_ai.floor_plan.sh_houseinfo import SHHouseInfoFinder
from oinkoink_ai.schema.codes import Agency

logger = logging.getLogger(__name__)

type Fetch = Callable[[], list[FloorPlanRef]]


@dataclass
class FloorPlanSearch:
    """찾은 평면도와 단지 맞추기 건수."""

    refs: list[FloorPlanRef] = field(default_factory=list)
    complexes: int = 0  # 단지 출처로 찾아 본 단지 수
    complexes_matched: int = 0  # 그중 평면도를 찾은 단지 수
    errors: int = 0  # 실패한 출처 요청 수


class FloorPlanFinder:
    def __init__(self, client: FloorPlanClient, settings: Settings):
        self._client = client
        self._lh_base_url = settings.lh_web_base_url
        self._myhome = MyHomeFinder(client, settings.myhome_base_url)
        self._sh = SHHouseInfoFinder(client, settings.sh_base_url)

    def fetch_floor_plans(self, target: FloorPlanTarget) -> FloorPlanSearch:
        search = FloorPlanSearch()
        notice_url = target.source_url
        if target.agency is Agency.LH:
            if notice_url:
                self._try(
                    search,
                    target,
                    lambda: fetch_lh_floor_plans(
                        self._client,
                        self._lh_base_url,
                        notice_url,
                        [c.name for c in target.complexes],
                    ),
                )
            if not search.refs:
                for complex_info in target.complexes:
                    self._try_complex(
                        search, target, partial(self._myhome.fetch_floor_plans, complex_info)
                    )
            if len(target.complexes) <= 1:
                # 단지 하나 공고는 단지 이름을 비운다. 모집단위 이름이 주소 모양이면(「…중문로
                # 55 영구임대주택」) 화면이 단지 이름과 맞추지 못해 평면도를 숨긴다(GH 845와 같다)
                search.refs = [replace(ref, complex_name=None) for ref in search.refs]
        elif target.agency is Agency.GH:
            if notice_url:
                self._try(search, target, lambda: fetch_gh_floor_plans(self._client, notice_url))
        elif target.agency is Agency.SH:
            for unit in target.recruit_complexes:
                self._try_complex(search, target, partial(self._sh.fetch_floor_plans, unit))
        search.refs = list({ref.image_url: ref for ref in search.refs}.values())
        return search

    def _try_complex(self, search: FloorPlanSearch, target: FloorPlanTarget, fetch: Fetch) -> None:
        search.complexes += 1
        before = len(search.refs)
        self._try(search, target, fetch)
        if len(search.refs) > before:
            search.complexes_matched += 1

    def _try(self, search: FloorPlanSearch, target: FloorPlanTarget, fetch: Fetch) -> None:
        try:
            search.refs.extend(fetch())
        except ExternalServiceError as error:
            search.errors += 1
            logger.warning("%s 평면도 찾기 실패: %s", target.notice_version_id, error)
