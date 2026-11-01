"""공고 수집(SYS-01·02): 기관 어댑터 + 공통 흐름. 진입점은 collect_notices."""

from oinkoink_ai.collect.base import AgencyCollector, collect_notices, redact_url
from oinkoink_ai.collect.lh import LHCollector
from oinkoink_ai.collect.lh_client import LHNoticeClient
from oinkoink_ai.collect.models import (
    AttachmentRef,
    AttachmentUse,
    CollectedFile,
    CollectedNotice,
    CollectResult,
    ListedNotice,
    NoticeDetail,
)
from oinkoink_ai.collect.sh import SHCollector
from oinkoink_ai.collect.sh_client import SHNoticeClient

__all__ = [
    "AgencyCollector",
    "AttachmentRef",
    "AttachmentUse",
    "CollectResult",
    "CollectedFile",
    "CollectedNotice",
    "LHCollector",
    "LHNoticeClient",
    "ListedNotice",
    "NoticeDetail",
    "SHCollector",
    "SHNoticeClient",
    "collect_notices",
    "redact_url",
]
