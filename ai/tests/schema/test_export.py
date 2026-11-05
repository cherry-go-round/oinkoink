"""커밋된 JSON Schema 파일이 지금 모델과 같은지 검사한다."""

from oinkoink_ai.schema.export import JSON_SCHEMA_PATH, dump_json_schema


def test_committed_json_schema_matches_models() -> None:
    committed = JSON_SCHEMA_PATH.read_text(encoding="utf-8")

    # 다르면 `uv run python -m oinkoink_ai.schema.export`로 다시 만든다
    assert committed == dump_json_schema()
