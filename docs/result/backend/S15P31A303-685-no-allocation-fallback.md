# S15P31A303-685 — 공급 배정이 없는 공고는 신청 유형으로 주택을 거르지 않기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-685
- 브랜치: `fix/S15P31A303-685-no-allocation-fallback`
- 계획서: [S15P31A303-685-no-allocation-fallback.md](../../plan/backend/S15P31A303-685-no-allocation-fallback.md)
- 한 줄 요약: 공고 차수에 공급 배정이 하나도 없으면 A15 모집단위·A17 임대조건을 신청 구분으로 거르지 않고, 찜·지금 주택은 임대조건의 (모집단위, 주택형)을 주택으로 본다. 배정이 있는 공고는 그대로다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `backend/.../notice/application/NoticeDetailService.java` | `isOffered`(새): 배정이 없거나 그 신청 구분 배정이 있으면 내놓은 모집단위. A15 `getRecruitUnits`와 A17 `isForTrack`이 같이 쓴다 |
| `backend/.../housingapplication/application/CurrentHousesService.java` | 배정이 없으면 `findRentHouses`: 모집단위·주택형이 있는 임대조건 행. `trackId`는 신청 구분이 적힌 행만 거른다 |
| `backend/src/test/.../NoticeDetailServiceTest.java` | 배정을 지운 SH428: 청년을 골라도 모집단위 전부, 임대조건은 신청 구분 없는 행 전부 |
| `backend/src/test/.../HouseLikeIntegrationTest.java` | 배정을 지운 SH428: 임대조건에만 있는 「29」형을 청년으로 찜·조회 |
| `docs/api/notice-analysis-api.md` | A15·A17 `trackId`, F 찜 조건에 한 줄씩 |

## 3. 코드

- 11/11 개발 DB 공개 차수 36개 중 19개가 배정 0건이었다(684로 동탄이 채워져 지금 18개). 공고에 유형별 물량이 없는 꼴(국민임대·영구임대·매입·전세임대의 모집대상 표)이 대부분이다. 이 공고들은 신청 유형을 고르면 주택이 0곳이 되고, 찜은 신청 유형과 상관없이 막혔다(주택을 배정에서만 만듦).
- 행에 신청 구분이 적힌 임대조건(예: SH428 고령자 행)은 배정이 없어도 그 신청 구분만 보인다. 다른 신청 구분 금액이 섞이지 않게 하려는 것이다.
- 시험은 공개 차수 행을 지우려고 그 테스트 트랜잭션 안에서만 `SET LOCAL session_replication_role = replica`로 불변 트리거를 끈다. 트랜잭션이 되돌려지면서 같이 원래대로 돌아간다.
- AI가 모집대상 표에서 배정을 채우는 일(684)은 공급대상 칸이 있는 표만 다룬다. 이 동작은 그 밖의 공고를 위한 안전장치다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew checkstyleMain checkstyleTest test`(JDK 21, Testcontainers, develop `0bb8e105` 기준) | 시험 1650개 실패 0. checkstyle은 줄 길이 2곳을 고친 뒤 통과 |
| 줄 고친 뒤 `NoticeDetailServiceTest`·`housingapplication.application.*` | 155개 실패 0 |
| develop `2874d2ea`로 옮긴 뒤 `./gradlew checkstyleMain checkstyleTest test` | 통과. 시험 1651개 실패 0 |
| `git diff --check` | 공백 오류 없음 |

- 생략·실행 불가 항목: 개발 서버 확인(평택송화 A15·찜)은 머지·배포 뒤.
- 최신 기준 브랜치 반영 여부: develop `0bb8e105`에서 구현하고 `2874d2ea`로 옮겼다(충돌 없음).

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰(석호님)·develop Merge.
- 남은 작업·위험: 배정이 없는 공고는 신청 유형에 맞지 않는 단지도 보일 수 있다(예: 고령자 전용 주택형). 임대조건 계층 표기(`applies_if_key`의 `TARGET=…`)로 더 좁히는 일은 공고마다 표기가 달라 이번에 하지 않았다.
- 전달 상태: MR에서 본다.
