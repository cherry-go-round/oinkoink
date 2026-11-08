"""배치 후보 처리 순서(518).

기관마다 하루 처리 수가 정해져 있어 후보를 모두 처리하지 못한다. 사용자는 새 공고를 빨리 보고
싶어 하므로 게시일 최신순을 기본으로 두고 두 가지만 바꾼다.

1. 접수가 끝난 글(목록 상태에 「마감」, 또는 마감일이 오늘보다 앞섬)은 맨 뒤로 민다. 빼지는 않는다.
2. 정정 글(`PostKind.CORRECTION`)은 앞으로 당긴다. 같은 목록에 정정 글이 있으면 원공고를
   건너뛰므로(367), 정정 글이 처리되지 않으면 공고가 통째로 빠진다.

나머지는 게시일 최신순이고, 게시일이 없는 글은 뒤로 간다. 같으면 목록 순서를 지킨다.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date

from oinkoink_ai.collect.corrections import PostKind, read_post_kind
from oinkoink_ai.collect.models import ListedNotice


def order_candidates(listings: Sequence[ListedNotice], today: date) -> list[ListedNotice]:
    def key(item: tuple[int, ListedNotice]) -> tuple[bool, bool, bool, int, int]:
        index, listed = item
        closed = listed.is_closed or (listed.closes_on is not None and listed.closes_on < today)
        correction = read_post_kind(listed.title) is PostKind.CORRECTION
        posted = listed.posted_on.toordinal() if listed.posted_on else 0
        return (closed, not correction, listed.posted_on is None, -posted, index)

    return [listed for _, listed in sorted(enumerate(listings), key=key)]
