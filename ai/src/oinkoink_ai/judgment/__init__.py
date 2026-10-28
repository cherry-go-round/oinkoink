"""판정 엔진(결정 82). 지금은 판정 API 계약 모델만 있다(183 초안, 182가 들임)."""

from oinkoink_ai.judgment.contract import (
    BatchRequest,
    BatchResponse,
    DetailRequest,
    DetailResponse,
)

__all__ = ["BatchRequest", "BatchResponse", "DetailRequest", "DetailResponse"]
