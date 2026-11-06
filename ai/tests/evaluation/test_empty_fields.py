"""화면·판정이 읽는 추출 칸의 빈 칸 보고(493)."""

from oinkoink_ai.evaluation.empty_fields import build_report, list_empty_counts


def _result(**objects) -> dict:
    return {"clause": [{"text": "1. 건설위치 : 강원특별자치도 정선군 사북6길 8"}], **objects}


def test_counts_only_read_fields_and_treats_blank_values_as_empty() -> None:
    result = _result(
        recruit_unit=[
            {"sido": None, "sigungu": "", "location": None},
            {"sido": "충청남도", "sigungu": "공주시", "location": None},
        ],
        schedule_item=[{"starts_at": "2026-11-16", "ends_at": []}],
    )

    counts = {c.field: c for c in list_empty_counts(result, "정선")}

    assert (counts["recruit_unit.sido"].empty, counts["recruit_unit.sido"].total) == (1, 2)
    assert counts["recruit_unit.sigungu"].empty == 1
    assert counts["schedule_item.ends_at"].empty == 1
    assert "recruit_unit.location" not in counts  # 읽는 곳이 없는 칸
    assert "rent_condition.deposit" not in counts  # 행이 없는 객체


def test_marks_signal_when_source_text_suggests_a_value() -> None:
    result = _result(
        recruit_unit=[{"sido": None, "sigungu": None}],
        rent_condition=[{"exclusive_area_m2": None}],
    )

    counts = {c.field: c for c in list_empty_counts(result, "정선")}

    assert counts["recruit_unit.sido"].has_signal  # 「건설위치」 줄
    assert not counts["rent_condition.exclusive_area_m2"].has_signal  # 「전용면적」이 없다


def test_report_lists_notices_with_empty_fields() -> None:
    counts = list_empty_counts(_result(recruit_unit=[{"sido": None, "sigungu": "정선군"}]), "정선")
    counts += list_empty_counts(
        _result(recruit_unit=[{"sido": "충청남도", "sigungu": "공주시"}]), "공주"
    )

    report = build_report(counts)

    assert (
        "| `recruit_unit.sido` | DB 지역 연결(지역 필터), 판정 근무지 | 1/2 | 정선 1/1 확인 |"
        in report
    )
    assert "| `recruit_unit.sigungu` | DB 지역 연결(지역 필터), 판정 근무지 | 0/2 | - |" in report
