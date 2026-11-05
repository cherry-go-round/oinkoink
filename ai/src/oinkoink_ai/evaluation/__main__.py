"""평가 실행기 진입점. 상품별 판정 개방 합격 여부를 출력하고 보고서 JSON을 쓴다.

    cd ai
    uv run python -m oinkoink_ai.evaluation --extraction-dir <추출 결과 폴더> --out <보고서.json>

`--extraction-dir` 아래 `extraction-result.json`을 모두 찾아 공고 버전 id로 맞춘다. `--product`로
상품 하나만 돌릴 수 있다. 불합격은 정상 결과라 종료 코드는 0이다.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

from oinkoink_ai.evaluation.runner import DEFAULT_EVAL_DIR, run_evaluation


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--extraction-dir", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--eval-dir", type=Path, default=DEFAULT_EVAL_DIR)
    parser.add_argument("--product", help="product_key 하나만 평가(예: LH|PURCHASE|청년매입임대)")
    args = parser.parse_args(argv)

    report = run_evaluation(args.extraction_dir, args.eval_dir, args.product)
    report["git_commit"] = _find_git_commit()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(report, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8"
    )

    print(report["run_id"], f"engine {report['engine_version']}", report["git_commit"] or "")
    for key, product in report["products"].items():
        s = product["stats"]
        verdict = "합격" if product["passed"] else "불합격"
        print(
            f"{verdict} {key}: 경로 {s['track_exact']}/{s['tracks']}, 공고 대표 "
            f"{s['notice_match']}/{s['cases']}, 처리 실패 {s['failed']}"
        )
        for reason in product["reasons"]:
            print(f"  - {reason}")
    return 0


def _find_git_commit() -> str | None:
    """보고서에 남길 커밋. git이 없거나 저장소 밖이면 None."""
    try:
        done = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, check=True
        )
    except (OSError, subprocess.CalledProcessError):
        return None
    return done.stdout.strip() or None


if __name__ == "__main__":
    sys.exit(main())
