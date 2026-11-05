"""공고 규칙 추출 결과 스키마(ver1.2)의 Pydantic 모델."""

from oinkoink_ai.schema.models import SCHEMA_VERSION
from oinkoink_ai.schema.result import ExtractionResult

__all__ = ["SCHEMA_VERSION", "ExtractionResult"]
