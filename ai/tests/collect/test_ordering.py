"""배치 후보 처리 순서(518): 접수 끝난 글 맨 뒤, 정정 글 앞, 나머지 게시일 최신순."""

from datetime import date

from oinkoink_ai.collect.models import ListedNotice
from oinkoink_ai.collect.ordering import order_candidates
from oinkoink_ai.schema.codes import Agency

TODAY = date(2026, 11, 8)


def _listed(
    post_id: str,
    title: str = "국민임대 예비입주자 모집공고",
    *,
    posted_on: date | None = date(2026, 11, 1),
    closes_on: date | None = None,
    is_closed: bool = False,
) -> ListedNotice:
    return ListedNotice(
        agency=Agency.LH,
        source_notice_id=post_id,
        title=title,
        post_url=None,
        posted_on=posted_on,
        closes_on=closes_on,
        is_closed=is_closed,
    )


def _ids(listings: list[ListedNotice]) -> list[str]:
    return [n.source_notice_id for n in order_candidates(listings, TODAY)]


def test_newest_first_and_ties_keep_list_order() -> None:
    listings = [
        _listed("old", posted_on=date(2026, 10, 27)),
        _listed("new-a", posted_on=date(2026, 11, 5)),
        _listed("mid", posted_on=date(2026, 11, 1)),
        _listed("new-b", posted_on=date(2026, 11, 5)),
        _listed("no-date", posted_on=None),
    ]
    assert _ids(listings) == ["new-a", "new-b", "mid", "old", "no-date"]


def test_correction_goes_before_newer_posts() -> None:
    listings = [
        _listed("new", posted_on=date(2026, 11, 6)),
        _listed(
            "fix",
            "[정정공고]광주하남1 영구임대주택 예비입주자 모집공고",
            posted_on=date(2026, 10, 28),
        ),
        _listed("mark", "[변경] 행복주택 입주자 모집", posted_on=date(2026, 10, 29)),
    ]
    assert _ids(listings) == ["fix", "new", "mark"]  # 약한 표시는 당기지 않는다


def test_closed_posts_go_last_even_if_corrections() -> None:
    listings = [
        _listed("closed-state", posted_on=date(2026, 11, 7), is_closed=True),
        _listed("closed-fix", "[정정공고]국민임대 모집", closes_on=date(2026, 11, 7)),
        _listed("open-old", posted_on=date(2026, 10, 26), closes_on=date(2026, 11, 20)),
        _listed("closes-today", posted_on=date(2026, 10, 30), closes_on=TODAY),
    ]
    assert _ids(listings) == ["closes-today", "open-old", "closed-fix", "closed-state"]
