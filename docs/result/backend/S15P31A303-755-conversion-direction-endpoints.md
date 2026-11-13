# S15P31A303-755 — [BE][NTC] 보증금 전환 끝점을 방향별로 쓰고 한 방향 실패가 전체를 막지 않게 하기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-755 (앞 작업: S15P31A303-754 AI)
- 브랜치: `feat/S15P31A303-755-conversion-direction-endpoints`
- 계획서: [S15P31A303-755-conversion-direction-endpoints.md](../../plan/backend/S15P31A303-755-conversion-direction-endpoints.md)
- 한 줄 요약: A18이 방향마다 그 방향의 「최대 전환 시」 끝점으로 따로 계산한다. 한 방향을 확정하지 못해도 다른 방향은 보이고, 확정하지 못한 방향은 `incompleteDirections`로 알린다. A17에 감액 끝 `minConversion`을 더했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/.../notice/detail/domain/ConversionEndpoints.java`(새) | 기본 보증금과 두 끝점에서 방향별 끝점을 정하는 도메인 값 |
| `backend/.../notice/detail/application/DepositConversionService.java` | 방향별 계산, 방향별 끝점을 계산기·`limit.value`에 넘김, 실패한 방향 모으기 |
| `backend/.../notice/detail/application/dto/response/DepositConversionResponse.java` | `incompleteDirections` |
| `backend/.../notice/detail/application/NoticeQueryRepository.java`·`infrastructure/JdbcNoticeQueryRepository.java` | `RentAmounts.minConversionDeposit`·`minConversionRent`(`payload_json`의 `min_conversion_*`) |
| `backend/.../notice/detail/application/dto/response/RentConditionsResponse.java`·`NoticeDetailService.java` | A17 행 `minConversion {deposit, monthlyRent}` |
| `backend/src/test/.../notice/detail/domain/ConversionEndpointsTest.java`(새) | 나눠 저장된 행, 감액 끝이 증액 칸에 있는 옛 행, 같은 값·없음 |
| `backend/src/test/.../notice/detail/application/DepositConversionServiceTest.java` | 16A 두 방향 계산, 끝점 한 칸뿐인 옛 행, 한 방향만 미확정일 때 부분 결과, `incompleteDirections` |
| `NoticeDetailRentOrderTest`·`NoticeDetailControllerTest` | 생성자 칸 추가 |
| `docs/api/notice-analysis-api.md` | 변경 이력 「11/13 보증금 전환 방향별 끝점 (-755)」, A17 `minConversion`, A18 `incompleteDirections`·예시·BE 구현 계약(부분 결과, TABLE 방향별 끝점) |

## 3. 코드

- **끝점은 크기로 나눈다**
  - `ConversionEndpoints.from`은 `max_conversion_deposit`·`min_conversion_deposit` 중 기본 보증금보다 큰 것을 증액 끝, 작은 것을 감액 끝으로 본다.
  - -754 전 추출은 끝점 한 칸에 두 방향이 섞여 있다(감액 한도 TABLE 공고 28건, 323행 중 증액 끝 64·감액 끝 175). 그래서 재추출 전에도 그 행에 있는 쪽 방향은 계산된다.
  - 기본 보증금과 같거나 없으면 그 방향 끝점은 없다.
- **방향별 계산**
  - 방향마다 `selectRule` → `calculateSteps` → `toDirection`을 한 `try`로 묶었다.
  - 예외(동순위 규칙, 필수값 누락, 끝점 없는 TABLE, 음수 한도, 알 수 없는 방향)가 나면 그 방향만 `incompleteDirections`에 넣는다.
  - 성공한 방향이 하나라도 있으면 `AVAILABLE`, 없으면 `RULE_INCOMPLETE`(`directions`·`steps`는 빈 배열)다.
  - 단계 표는 성공한 방향의 단계와 기본 금액만 담는다.
- **응답 호환**
  - `incompleteDirections`·`minConversion`은 칸이 늘어나기만 한다. 기존 FE는 그대로 동작한다.
  - 감액을 확인하지 못한 공고에서 지금까지 비던 막대에 증액 쪽이 보이게 된다.
- **끝점 단계는 공고 값(재현님 결정, 11/13)**: 공고 표 끝점 보증금에 닿은 단계는 표의 월임대료를 쓴다(`useTableRent`). 16A 감액 끝은 계산 139,173원 대신 공고 139,170원이다. 중간 단계는 계산값(원 미만 버림)이다. `ConversionEndpoints`가 끝점마다 보증금·월임대료(`Endpoint`)를 같이 든다.
- **A17 `minConversion`**: 저장 칸 그대로 내린다(재추출 뒤 감액 끝). `maxConversion`은 바꾸지 않았다. 옛 추출에서는 감액 끝이 들어 있을 수 있다는 것을 명세에 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd backend && ./gradlew test --tests "*DepositConversion*" --tests "*ConversionEndpoints*" --tests "*NoticeDetailRentOrder*" --tests "*NoticeDetailControllerTest*"` (JDK 21) | 통과 |
| `./gradlew checkstyleMain checkstyleTest test` (JDK 21) | BUILD SUCCESSFUL(5분). `OpenApiDocumentationTest`·`DependencyRulesTest` 포함 전체 통과. 끝점 공고 값 수정 뒤 다시 돌려 BUILD SUCCESSFUL(8분 34초) |
| 16A 숫자(테스트) | 증액 끝 26,080,000 / 64,590, 감액 끝 4,080,000 / 139,170(공고 값), 중간 단계 5,080,000 / 136,256(계산). `limit.value`는 방향별 끝점 |

- 생략·실행 불가 항목과 이유:
  - 실서버 A18 확인은 배포 뒤 재현님이 한다.
  - 958 화성동탄은 재추출(차수 5) 전이라 16A는 증액 막대만 보일 것이다(끝점 칸에 증액 끝만 있음).

- 최신 기준 브랜치 반영 여부: `origin/develop` a0a5749f(-762 공고 숨김 머지 뒤)로 rebase했다. -762가 `JdbcNoticeQueryRepository`·명세를 함께 고쳐 겹쳤지만 충돌은 없었고, rebase 뒤 `./gradlew checkstyleMain checkstyleTest test`를 다시 돌려 BUILD SUCCESSFUL(4분 41초)이었다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 1의 「16A 재추출 뒤 양방향 표시」는 958 재추출(임시 스크립트, 재현님 승인 뒤)이 끝나야 확인할 수 있다.
  - 계산은 테스트로 확인했다.
- 남은 작업·위험
  - 중간 단계 월임대료는 계산값(원 미만 버림)이라 공고가 10원 단위로 끊는 공고는 중간 단계에서 몇 원 차이가 날 수 있다. 끝점은 공고 값이다. 절사 코드(`FLOOR_WON`·`ROUND_WON`) 확장은 별도로 다룬다.
  - FE: `incompleteDirections`로 「감액 전환은 공고문에서 확인」 같은 안내를 붙이는 것은 FE 후속이다.
