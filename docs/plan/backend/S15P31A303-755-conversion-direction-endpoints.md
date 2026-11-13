# S15P31A303-755 — [BE][NTC] 보증금 전환 끝점을 방향별로 쓰고 한 방향 실패가 전체를 막지 않게 하기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-755 (앞 작업: S15P31A303-754 AI)
- 브랜치: `feat/S15P31A303-755-conversion-direction-endpoints` (최신 `origin/develop`에서 딴다)
- 크기: 보통(A18 계산·A17 응답 칸 하나·명세)
- 완료 기준:
  - [ ] A18이 증액·감액 방향별 끝점으로 TABLE 한도를 계산한다(N-LH-2015122300020958 16A 재추출 뒤 양방향 표시)
  - [ ] 한 방향을 확정하지 못해도 다른 방향 막대가 보인다
  - [ ] 명세 A17·A18을 고치고 BE 테스트가 통과한다

## 왜 필요한가

A18은 임대 조건의 끝점 하나(`max_conversion_deposit`)를 증액·감액 양쪽 TABLE 한도에 넘긴다. 화성동탄2 A4-1 16A(기본 보증금 21,080,000)에 증액 끝 26,080,000이 들어 있으면, 감액 한도가 「21,080,000 − 26,080,000」으로 음수가 되어 계산기가 예외를 던진다. 지금 규칙은 「한 방향이라도 실패하면 전체 RULE_INCOMPLETE」라서 막대 전체가 비고, FE는 「전환 기준을 확인하지 못했어요」를 보인다.

-754가 감액 끝점 칸(`min_conversion_deposit`·`min_conversion_rent`)을 더했다. 다만 이미 저장된 공고는 재추출 전까지 끝점이 한 칸에 섞여 있다(감액 한도 TABLE 공고 28건, 323행 중 증액 끝 64·감액 끝 175·없음 84).

## 할 일 — 파일 단위

- `backend/.../notice/detail/application/NoticeQueryRepository.java`(`RentAmounts`): `minConversionDeposit`·`minConversionRent`를 더한다.
- `backend/.../notice/detail/infrastructure/JdbcNoticeQueryRepository.java`: `payload_json`의 `min_conversion_deposit`·`min_conversion_rent`를 읽는다.
- `backend/.../notice/detail/domain/ConversionEndpoints.java`(새, 도메인 값)
  - 기본 보증금과 두 끝점에서 방향별 끝점을 정한다. 증액 끝은 기본 보증금보다 큰 것, 감액 끝은 작은 것이다.
  - 칸 이름이 아니라 크기로 보므로, 재추출 전 섞인 행도 그 방향 끝점이 하나 있으면 쓴다.
  - 끝점이 기본 보증금과 같거나 없으면 그 방향은 끝점 없음이다.
- `backend/.../notice/detail/application/DepositConversionService.java`
  - 방향마다 `ConversionEndpoints`에서 그 방향 끝점을 계산기(`calculateSteps`)와 응답 `limit.value`(`toDirection`)에 넘긴다.
  - 방향마다 따로 계산한다. 한 방향이 예외(규칙 미확정·끝점 없음·음수 한도)여도 성공한 방향은 `AVAILABLE`로 보인다. 모든 방향이 실패해야 `RULE_INCOMPLETE`다.
  - 확정하지 못한 방향은 응답 `incompleteDirections`(새 칸, 방향 코드 목록)에 넣는다(열린 질문 1).
- `backend/.../notice/detail/application/dto/response/DepositConversionResponse.java`: `incompleteDirections`(빈 목록 기본).
- `backend/.../notice/detail/application/dto/response/RentConditionsResponse.java`·`NoticeDetailService.java`(A17): `maxConversion` 옆에 `minConversion {deposit, monthlyRent}`를 둔다. 저장 칸 그대로(재추출 뒤 감액 끝)이고, 없으면 null이다.
- `backend/.../presentation/api/NoticeDetailExamples.java`: A17·A18 예시에 새 칸을 넣는다.
- 테스트
  - `ConversionEndpointsTest`(새): 나눠 저장된 행, 섞인 옛 행(증액 칸에 감액 끝), 끝점 없음, 같은 값
  - `DepositConversionServiceTest`: 16A 숫자로 양방향 계산, 감액만 실패하면 증액만 `AVAILABLE` + `incompleteDirections=[DEPOSIT_DECREASE]`, 둘 다 실패하면 `RULE_INCOMPLETE`
  - 컨트롤러·OpenAPI 테스트
- `docs/api/notice-analysis-api.md`
  - A17 `minConversion` 칸을 더한다.
  - A18 「BE 구현 계약(-381)」의 「부분 계산 결과 없음」을 방향별 결과로 바꾼다.
  - TABLE 끝점 줄(「해당 행의 max_conversion_deposit」)을 방향별 끝점으로 고치고 `incompleteDirections`를 적는다.
  - 변경 이력에 한 줄을 남긴다.

## 검증 — 단계 → 확인 방법

- BE 검사 → `cd backend && ./gradlew checkstyleMain checkstyleTest test`(JDK 21)
- 16A 숫자 → 테스트에서 증액 끝 26,080,000 / 64,590, 감액 끝 4,080,000 / 139,170이 `steps` 양 끝과 원 단위까지 같은지(연 6%·3.5%, 100만 원 단위)
- 배포 뒤 실서버 → 재현님 확인
  - 화성동탄2 A18을 본다. 재추출 전에는 끝점이 있는 쪽 막대만, 958 재추출(차수 5) 뒤에는 양방향이 나와야 한다.

## 하지 않을 것

- FE 화면 변경. `incompleteDirections`·`minConversion`은 FE 타입에 없어도 깨지지 않는다. 문구 추가는 FE 후속.
- 재추출·적재(-754 후속, 재현님)
- 비율 한도(RATIO_OF_RENT 등) 계산 변경

## 열린 질문

1. 확정하지 못한 방향을 응답에 알릴까요(`incompleteDirections`)?
   - 추천: 알립니다. FE가 「감액 전환은 공고문에서 확인」처럼 보일 수 있고, 칸이 늘어나기만 해서 기존 화면은 그대로입니다.
   - 대안은 알리지 않고 그 방향을 빼기만 하는 것입니다. 그러면 사용자는 감액이 없는 공고와 구별하지 못합니다.
