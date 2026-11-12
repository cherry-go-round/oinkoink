# S15P31A303-527 — Claude API 전환 후 첫 서버 배치 확인과 처리량 조정

## 티켓·완료 기준

- 티켓: [S15P31A303-527](https://ssafy.atlassian.net/browse/S15P31A303-527)
- 브랜치: `chore/S15P31A303-527-batch-check`
- 크기: 보통(조사·문서. 코드 변경 없음)
- 완료 기준:
  - [ ] 서버 ai-worker 컨테이너가 Anthropic 설정을 읽는지 확인한다(키는 있는지·접두어·길이만 본다)
  - [ ] 첫 배치 결과를 확인한다: batch_job 상태, 처리·연기·건너뜀 건수, 보고서의 Batch 회차·소요 시간, 공고당 추정 크레딧
  - [ ] Anthropic 콘솔 청구액과 추정 크레딧을 맞춰 본다
  - [ ] 결과를 보고 BATCH_MAX_NOTICES·BATCH_CREDIT_LIMIT 값을 정해 서버 환경변수 변경안을 남긴다(적용은 재현님)
  - [ ] 노션 「AI 비용 절감」 문서 수치를 실제 배치 기준으로 고치고 결과 문서를 쓴다

## 왜 필요한가

515·529로 운영 추출을 Claude API Message Batches로 옮겼다. 11/09 05:00 배치(batch_job 7)는 6건만 처리하고 25건을 한도로 미뤘다. 실제 공고당 비용·대기 시간을 보고 한도를 다시 정해야 밀린 공고를 며칠 안에 따라잡는다.

## 할 일 — 파일 단위

조사는 모두 읽기 전용이다. 서버에는 `ssh … docker exec -i oinkoink-ai-worker python -`에 heredoc 스크립트를 넘기고 DB는 `conn.read_only=True`로 연다. 결과는 파일로 받아 읽는다.

1. **설정 확인**: 컨테이너 env에서 `LLM_PROVIDER`, `BATCH_MAX_NOTICES`, `BATCH_CREDIT_LIMIT`, `BATCH_NOTICE_CREDIT_ESTIMATE` 값과 `ANTHROPIC_API_KEY`의 유무·접두어·길이만 본다. 이미지가 어느 커밋인지(529 포함 여부)도 본다.
2. **batch_job 모으기**: `housing.batch_job`에서 11/07~11/09 행의 상태·시작·끝 시각·`summary_json`·오류를 표로 만든다.
3. **공고별 비용·시간**: 처리한 공고마다 S3 `runs/{notice_version_id}/{rule_revision}/report.json`의 `batch.rounds[]`(batch_id, requested, recorded, failed, seconds, 토큰, est_credits)와 `credit_limit`을 모아 공고당 실제 크레딧·대기 시간·회차 수를 표로 만든다.
4. **한도 추천안**: 미룬 25건(기관별 내역. `summary_json`에 기관별 수가 없어 서버에서 기관 목록만 다시 받아 배치와 같은 거르기로 센다. 상세·첨부는 받지 않고 쓰지 않는다)과 위 실측으로 `BATCH_MAX_NOTICES`·`BATCH_CREDIT_LIMIT`·`BATCH_NOTICE_CREDIT_ESTIMATE` 값과 따라잡는 데 걸리는 날 수, 하루 비용을 계산한다. 근거 코드는 `ai/src/oinkoink_ai/worker/batch.py`의 `BatchLimits`(기관당 공고 수, 기관별 크레딧 몫)와 `core/config.py`다. 배치 시각은 backend 스케줄러(`NOTICE_BATCH_SCHEDULER_CRON`)가 정하므로, 하루 두 번 돌리는 안이 필요하면 그 값도 함께 적는다.
5. **미저장 원인**: LH `2015122300020977`, GH `845`가 상세는 받았는데 저장되지 않은 이유를 `collect_attempt`(batch_job 7)와 ai-worker 로그(`docker logs`)로 확인한다.
6. 문서
   - `docs/plan/ai/S15P31A303-527-batch-check.md`: 이 계획서
   - `docs/result/ai/S15P31A303-527-batch-check.md`: 1~5의 표와 추천 env 변경안(복사해 쓸 수 있는 형태), 콘솔 대조·노션 갱신에 쓸 수치

## 검증 — 단계 → 확인 방법

- 조사 수치 → 결과 문서의 표가 DB `summary_json`·S3 보고서 원값과 맞는지 두 건 이상 손으로 대조한다(예: NV-SH-311962-1 2회차 1,049+533 크레딧, 403초+367초).
- 추천 한도 → `BatchLimits` 몫 계산식(`남은 크레딧 ÷ 남은 기관 수`, 기관당 `max_notices`)에 넣어 하루 처리 건수가 기대대로 나오는지 계산을 결과 문서에 남긴다.
- 문서 전용 변경이라 애플리케이션 테스트는 생략하고 이유를 결과 문서에 적는다.

## 하지 않을 것

- 서버 env 변경, 컨테이너 재생성, 배치 재실행, DB·S3 쓰기(재현님이 한다)
- `BatchLimits`·배치 코드 변경(필요하면 후속 티켓으로 제안만)
- Anthropic 콘솔 로그인·청구액 조회, 노션 문서 수정: 콘솔 대조와 노션에 넣을 수치는 결과 문서에 정리하고, 실제 대조·수정은 재현님이 한다
- 키 값 출력, Opus 비교(별도 티켓)

## 열린 질문

- 완료 기준 중 「콘솔 청구액 대조」와 「노션 수정」은 접근 권한이 없어 수치만 준비하고 재현님께 넘기는 것으로 둔다. 다르게 하려면 알려 달라.
- 따라잡기 목표 기간은 3일 안으로 잡고 추천안을 낸다(다르면 알려 달라).
