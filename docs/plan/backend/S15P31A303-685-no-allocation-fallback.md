# S15P31A303-685 — 공급 배정이 없는 공고는 신청 유형으로 주택을 거르지 않기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-685
- 브랜치: `fix/S15P31A303-685-no-allocation-fallback`
- 크기: 보통 작업(BE 공용 서비스 두 곳). 석호·지영님 리뷰가 필요하다.
- 완료 기준:
  - [ ] 공고 차수에 공급 배정이 0건이면 A15 주택 목록·A17 임대조건·지금 주택이 신청 유형으로 거르지 않는다. 배정이 있는 공고는 지금과 같다
  - [ ] 배정 있음·없음 두 경우 테스트, 명세(docs/api/notice-analysis-api.md) A15·A17 설명 보강
  - [ ] 리뷰·develop Merge·결과 문서 작성

## 왜 필요한가

공고문에 유형별 물량이 없거나 AI가 못 읽은 공고는 공급 배정이 0건이다. 11/11 개발 DB 공개 차수 36개 중 19개다. 이런 공고는 신청 유형을 고르는 순간 주택이 하나도 안 보이고, 찜도 안 된다(677 리허설, 동탄·평택송화).

- A15 `NoticeDetailService.getRecruitUnits`: `trackId`가 있으면 `hasAllocation`으로 거른다 → 0건
- A17 임대조건: 행에 경로가 없으면 `isForTrack`이 `hasAllocation`으로 본다 → 경로 없는 행이 모두 빠짐
- `CurrentHousesService.getCurrentHouses`: 주택(모집단위 × 주택형)을 **공급 배정에서만** 만든다 → 배정이 없으면 `trackId`가 없어도 주택 0개라 찜(F1~F3)·저장한 주택이 동작하지 않는다

AI가 표에서 배정을 채우는 일(684)은 공급대상 칸이 있는 표만 다룬다. 나머지 공고를 위해 BE에 안전장치를 둔다.

## 할 일 — 파일 단위

- `backend/.../notice/application/NoticeDetailService.java`
  - `getRecruitUnits`: 배정 목록이 비면 `trackId`로 거르지 않는다.
  - 임대조건(A17): 배정 목록이 비면 경로 없는 행을 `hasAllocation`으로 거르지 않는다. 행에 경로가 적힌 경우(`rowTrack != null`)는 지금처럼 그 경로만.
  - 두 곳이 같은 판단을 쓰도록 「배정이 없으면 거르지 않음」을 한 메서드로 둔다.
- `backend/.../housingapplication/application/CurrentHousesService.java`: 배정이 비면 지금 차수 임대조건의 (모집단위, 주택형)으로 주택을 만든다. 모집단위 없는 행(공고 단위)과 주택형이 빈 행은 뺀다. 배정이 있으면 지금과 같다.
  - 임대조건 조회는 `NoticeQueryRepository.findRentConditions`를 쓴다. 찜 키(모집단위 id + 주택형)는 그대로다.
- 테스트: `NoticeDetailServiceTest`(A15·A17, 배정 있음·없음 × 유형 있음·없음), `CurrentHousesService` 테스트(배정 없음 → 임대조건 주택).
- `docs/api/notice-analysis-api.md` A15·A17(필요하면 찜 F1)에 「공급 배정이 없는 공고는 신청 구분으로 거르지 않는다」 한 줄.
- `docs/result/backend/S15P31A303-685-no-allocation-fallback.md`.

## 검증 — 단계 → 확인 방법

- `backend/`에서 실제 wrapper·CI 설정의 검사 명령(`./gradlew` test·checkstyle 등)을 확인해 돌린다.
- 개발 서버 배포 뒤(머지 뒤) 평택송화로 A15·찜이 보이는지 본다. 동탄은 684가 배정을 채우므로 지금처럼 거르는 쪽을 본다.

## 하지 않을 것

- 임대조건 계층 표기(`applies_if_key`의 `TARGET=…`)로 더 좁히기. 공고마다 표기가 달라 이번에는 거르지 않는 쪽만 한다.
- FE 변경. 응답 모양은 그대로다.
- AI 배정 채우기(684).

## 열린 질문

- 없음. 리뷰어는 석호님(BE)으로 MR에 둔다.
