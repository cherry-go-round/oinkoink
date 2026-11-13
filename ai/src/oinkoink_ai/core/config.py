"""환경 변수 설정. 프로세스 환경 변수만 읽고, 파일은 읽지 않는다.

파일 → 환경 변수 변환은 앱 밖에서 한다. 서버는 compose `env_file`(인프라가 둔 서버 파일),
로컬은 `uv run --env-file .env …`. 그래서 코드는 `.env` 경로를 모른다.

키가 비어 있어도 서버는 뜬다(`/health`·CI 테스트). 키가 필요한 클라이언트를 만들 때
`require_secret`이 비어 있는 변수 이름만 담아 `ConfigError`를 낸다. 변수 이름과 출처는
`ai/.env.example`에 있다.
"""

from functools import lru_cache
from typing import Literal
from urllib.parse import unquote

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from oinkoink_ai.core.errors import ConfigError


class Settings(BaseSettings):
    """ai-api·ai-worker 공통 설정. 비밀값은 `SecretStr`이라 repr·로그에 값이 나오지 않는다."""

    model_config = SettingsConfigDict(
        # env 파일의 빈 칸(KEY=)은 빈 문자열로 들어온다. 기본값을 쓰게 한다(숫자 칸 오류 방지)
        env_ignore_empty=True,
        extra="ignore",
    )

    # GMS. 제공사 공통 주소이고, 제공사 경로(/api.anthropic.com 등)는 llm.py가 붙인다
    gms_api_key: SecretStr | None = None
    gms_base_url: str = "https://gms.ssafy.io/gmsapi"
    gms_extract_model: str = "claude-sonnet-5-5"
    gms_filter_model: str = "claude-haiku-5-5"
    gms_timeout_seconds: float = 300.0
    gms_max_retries: int = 2
    # 추출 호출의 일시 오류(429·5xx·연결) 재시도 횟수. 추출은 SDK 재시도를 끄고 여기서 센다(229)
    gms_retry_attempts: int = 3
    # 공고 1건 추출 크레딧 상한(추정치) = 기본 + 쪽당 × 문서 쪽수. 넘으면 남은 묶음을 부르지 않고
    # 다음 배치로 미룬다(229). 쪽수에 비례하게 둔다(230 실측: 쪽당 약 200~520, SH 64쪽 약 3.3만)
    gms_notice_credit_base: int = 2000
    gms_notice_credit_per_page: int = 500

    # Claude API 직접 호출(515). `anthropic`이고 키가 있으면 서버 배치 추출을 Message Batches와
    # 프롬프트 캐시로 한다. 키가 없으면 GMS로 동작한다. 배치는 회차마다 최대 대기 분까지 기다리고,
    # 넘으면 취소하고 남은 요청을 바로 부른다
    llm_provider: Literal["gms", "anthropic"] = "gms"
    anthropic_api_key: SecretStr | None = None
    anthropic_timeout_seconds: float = 300.0
    anthropic_batch_poll_seconds: float = 30.0
    anthropic_batch_wait_minutes: float = 30.0
    anthropic_batch_max_rounds: int = 5

    # Upstage Document Parse
    upstage_api_key: SecretStr | None = None
    upstage_base_url: str = "https://api.upstage.ai/v1/document-digitization"
    upstage_timeout_seconds: float = 180.0
    upstage_max_attempts: int = 3

    # LH 임대 공고 API(공공데이터포털), 수집기(279). 키는 포털이 준 값 그대로(인코딩 키도 됨)
    data_go_kr_key: SecretStr | None = None
    lh_list_url: str = "https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1"
    lh_detail_url: str = (
        "https://apis.data.go.kr/B552555/lhLeaseNoticeDtlInfo1/getLeaseNoticeDtlInfo1"
    )
    # 공고별 공급정보(단지별 주택형·면적·세대수, 783). 따로 활용신청한 키라야 한다(아니면 403)
    lh_supply_url: str = (
        "https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1"
    )
    # 요청 사이 간격(초). 기관 서버 부담을 줄인다(첨부 다운로드 포함)
    lh_request_interval_seconds: float = 1.0
    lh_timeout_seconds: float = 60.0
    lh_max_attempts: int = 3

    # SH 청약 게시판(295). 공급유형 코드는 쉼표로 구분(비우면 주택임대 종류 전체)
    sh_base_url: str = "https://www.i-sh.co.kr"
    sh_supply_types: str = ""
    sh_request_interval_seconds: float = 1.0
    sh_timeout_seconds: float = 60.0
    sh_max_attempts: int = 3

    # GH 청약센터(296). 첨부는 CDN 호스트에서 받는다
    gh_base_url: str = "https://apply.gh.or.kr"
    gh_download_base_url: str = "https://apply-cdn.gh.or.kr"
    gh_request_interval_seconds: float = 1.0
    gh_timeout_seconds: float = 60.0
    gh_max_attempts: int = 3

    # 평면도(623): 공고 저장 뒤 LH·GH 공고 화면, 마이홈포털(기존 LH 단지), SH주택정보(SH 단지)에서
    # 주택형별 평면도를 받아 문서 행으로 더한다. 끄면 배치가 평면도를 찾지 않는다
    floor_plan_enabled: bool = True
    lh_web_base_url: str = "https://apply.lh.or.kr"
    myhome_base_url: str = "https://www.myhome.go.kr"
    floor_plan_request_interval_seconds: float = 1.0
    floor_plan_timeout_seconds: float = 30.0
    floor_plan_max_attempts: int = 3

    # 단지 위치(505): 도로명주소 검색(행정안전부)·VWorld 지오코더로 좌표를, 카카오 로컬로 주변
    # 시설을 구한다. 도로명주소·VWorld 키가 비면 위치를 찾지 않고, 카카오 키가 비면 시설만 뺀다
    juso_api_key: SecretStr | None = None
    juso_search_url: str = "https://business.juso.go.kr/addrlink/addrLinkApi.do"
    vworld_api_key: SecretStr | None = None
    vworld_address_url: str = "https://api.vworld.kr/req/address"
    kakao_rest_api_key: SecretStr | None = None
    kakao_category_url: str = "https://dapi.kakao.com/v2/local/search/category.json"
    # 버스 정류장(522). 키는 data_go_kr_key. 서울시 API는 http만 열려 있다
    tago_bus_stop_url: str = (
        "https://apis.data.go.kr/1613000/BusSttnInfoInqireService/getCrdntPrxmtSttnList"
    )
    seoul_bus_stop_url: str = "http://ws.bus.go.kr/api/rest/stationinfo/getStationByPos"
    geo_request_interval_seconds: float = 0.2
    geo_timeout_seconds: float = 15.0
    geo_max_attempts: int = 3

    # PostgreSQL. 드라이버·연결은 228
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "oinkoink"
    postgres_user: str = "oinkoink"
    postgres_password: SecretStr | None = None
    # 연결 상한(초). backend 배치 호출의 읽기 상한 3초 안에 503을 돌려주는 값이다(450)
    postgres_connect_timeout_seconds: int = 2

    # S3(infra/s3, S15P31A303-157). 업로드는 228
    aws_region: str = "ap-northeast-2"
    aws_access_key_id: SecretStr | None = None
    aws_secret_access_key: SecretStr | None = None
    s3_bucket: str | None = None

    # 판정 API(-273). 시간 상한은 Java timeout과 같은 값(-249 D1). 샘플 폴더는 DB 로더(-276)
    # 전까지만 쓴다
    judgment_sample_dir: str | None = None
    judgment_detail_timeout_seconds: float = 1.5
    judgment_batch_timeout_seconds: float = 3.0
    judgment_max_concurrency: int = 4
    # 워커 프로세스마다 담아 두는 공개 차수 추출 결과 수(-364). 0이면 캐시를 쓰지 않는다
    judgment_bundle_cache_size: int = 32

    # ai-worker가 대기 배치를 보는 간격(초)
    worker_poll_seconds: float = 30.0
    # 배치 흐름(294): 오늘 - 일수 ~ 오늘 게시 공고를 받고, 기관당 처리 공고 수(503)·배치당 추정
    # 크레딧 상한(기관마다 몫을 나눈다)
    batch_collect_days: int = 14
    batch_max_notices: int = 5
    batch_credit_limit: int = 100_000
    # Claude API 직접 호출(529): 회차를 합치려고 공고를 모을 때 기관 몫에 미리 세는 공고당 크레딧
    # (515 실측 평균 약 2,100)
    batch_notice_credit_estimate: int = 2500
    # 기관당 다시 볼 저장 공고 수(GH, 상세만 받아 첨부를 비교, 크레딧 없음, 366)
    batch_recheck_limit: int = 20

    log_level: str = "INFO"

    def list_secret_values(self) -> list[str]:
        """채워진 비밀값 목록. 로그 가림 필터가 쓴다."""
        secrets = (
            self.gms_api_key,
            self.anthropic_api_key,
            self.upstage_api_key,
            self.data_go_kr_key,
            self.postgres_password,
            self.aws_access_key_id,
            self.aws_secret_access_key,
            self.juso_api_key,
            self.vworld_api_key,
            self.kakao_rest_api_key,
        )
        values = [s.get_secret_value() for s in secrets if s and s.get_secret_value()]
        # 공공데이터포털 키는 퍼센트 인코딩 형태와 푼 형태가 둘 다 쓰일 수 있다
        if self.data_go_kr_key and "%" in self.data_go_kr_key.get_secret_value():
            values.append(unquote(self.data_go_kr_key.get_secret_value()))
        return values


def require_secret(value: SecretStr | None, env_name: str) -> str:
    """비밀값을 꺼낸다. 비어 있으면 변수 이름만 담아 `ConfigError`를 낸다."""
    if value is None or not value.get_secret_value().strip():
        raise ConfigError(f"환경 변수 {env_name}가 비어 있습니다 (ai/.env.example 참고)")
    return value.get_secret_value().strip()


def require_value(value: str | None, env_name: str) -> str:
    """비밀이 아닌 필수 값을 꺼낸다. 비어 있으면 `ConfigError`."""
    if value is None or not value.strip():
        raise ConfigError(f"환경 변수 {env_name}가 비어 있습니다 (ai/.env.example 참고)")
    return value.strip()


@lru_cache
def get_settings() -> Settings:
    """프로세스에서 한 번 읽은 설정. FastAPI 의존성으로도 쓴다. 테스트는 `cache_clear()`."""
    return Settings()
