"""배치 후보 처리 순서(518·549).

기관마다 하루 처리 수가 정해져 있어 후보를 모두 처리하지 못한다. 그래서 다음 순서로 처리한다.

1. 접수가 끝난 글(목록 상태에 「마감」, 또는 마감일이 오늘보다 앞섬)은 맨 뒤로 민다. 빼지는 않는다.
2. 정정 글(`PostKind.CORRECTION`)은 앞으로 당긴다. 같은 목록에 정정 글이 있으면 원공고를
   건너뛰므로(367), 정정 글이 처리되지 않으면 공고가 통째로 빠진다. 정정 글끼리는 게시일이
   오래된 순이다. 같은 원공고의 정정이 둘이면 가장 늦은 정정이 마지막에 저장되어 현재 버전이
   된다(549).
3. 나머지는 마감일이 이른 순이다. 밀린 공고가 있을 때 마감 전에 처리할 수 있는 공고를 먼저
   처리한다(549). 마감일이 없는 글(SH 목록 전체)은 그 뒤이고, 마감일이 같거나 없으면 게시일
   최신순이다.

게시일이 없는 글은 같은 무리에서 뒤로 간다. 나머지가 같으면 목록 순서를 지킨다.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date

from oinkoink_ai.collect.corrections import PostKind, read_post_kind
from oinkoink_ai.collect.models import ListedNotice


def order_candidates(listings: Sequence[ListedNotice], today: date) -> list[ListedNotice]:
    def key(item: tuple[int, ListedNotice]) -> tuple[bool, bool, bool, int, bool, int, int]:
        index, listed = item
        closed = listed.is_closed or (listed.closes_on is not None and listed.closes_on < today)
        no_post_date = listed.posted_on is None
        posted = listed.posted_on.toordinal() if listed.posted_on else 0
        if read_post_kind(listed.title) is PostKind.CORRECTION:
            return (closed, False, no_post_date, posted, False, 0, index)
        closes = listed.closes_on.toordinal() if listed.closes_on else 0
        return (closed, True, listed.closes_on is None, closes, no_post_date, -posted, index)

    return [listed for _, listed in sorted(enumerate(listings), key=key)]
