# S15P31A303-649 — 필수 서류가 없는 단계에서 서류 체크 입구가 사라지는 문제

## 1. 머리말

- 티켓: [S15P31A303-649](https://ssafy.atlassian.net/browse/S15P31A303-649)
- 브랜치: `fix/S15P31A303-649-document-entry-without-required`
- 계획서: [S15P31A303-649 계획서](../../plan/backend/S15P31A303-649-document-entry-without-required.md)
- 한 줄 요약: 지금 단계 서류가 모두 해당자 서류여도 B22가 `READY`를 내리고, 화면은 「해당하면 내는 서류 n개」로 서류 체크 입구를 보인다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| BE `housingapplication/application/DocumentProgressService` | `progress`를 셀 대상 수가 아니라 B20 `totalCount`(지금 단계 서류 수)로 정한다. 해당자 서류 수 `conditionalCount`를 센다 |
| BE `application/dto/response/DocumentProgressResponse` | `conditionalCount` 칸, `Progress` 설명 |
| BE `presentation/api/DocumentProgressApi`·`DocumentProgressExamples` | 설명·예시 |
| BE 테스트 | 통합 테스트(해당자 서류만 있는 단계), 컨트롤러 테스트, 공용 픽스처에 입주 후 해당자 서류 `DR-M08-20` |
| FE `application/documentProgress.ts` | `READY`면 `total` 0이어도 요약을 돌려준다. 글자 함수 `getDocumentCountText`, 입구 글자에 해당자 경우 |
| FE `ActiveApplicationCard`·`ClosedRecordSection` | 「해당하면 내는 서류 n개」 글자, 진행 막대는 `total` > 0일 때만 |
| FE `documentCheck/types.ts`·`mocks.ts` | `conditionalCount`, mock 진행 상태를 서류 수로 |
| 문서 | API 명세 B22·변경 이력 |

범위는 계획서대로 좁게 했다. 입구를 보이는 단계는 -650 그대로이고, 접수 서류를 다른 단계로 넘겨 보이는 처리는 하지 않았다(AI가 추출 단계 분류를 고치는 중).

## 3. 코드

- 원인: -638 이후 진행률은 해당자 서류를 체크해야 센다. B22가 셀 대상 0이면 `NO_TARGETS`, FE는 `NO_TARGETS`이거나 `total` 0이면 요약을 숨겼고, 신청 상세의 서류 체크 입구는 이 요약이 있을 때만 보였다.
- BE: 「지금 단계에 서류가 있는가」와 「몇 개를 셀 것인가」를 나눴다. 앞은 B20 `totalCount`로 `progress`를 정하고, 뒤는 그대로 `prepared`·`total`이다. 화면이 0일 때 쓸 숫자로 `conditionalCount`(서류 수)를 더했다. 진행률 규칙은 바꾸지 않았다.
- FE: 숨김 조건에서 `total === 0`을 뺐다. 글자는 `total` > 0이면 지금과 같고, 0이면 「해당하면 내는 서류 n개」. 서류 제출 단계 밖이면 -650처럼 단계 이름을 붙여 「계약 · 해당하면 내는 서류 n개」. 목록 카드의 진행 막대는 0으로 나누지 않게 `total` > 0일 때만 그린다.
- 테스트 픽스처: 추출 행은 공개 뒤 고치거나 더할 수 없어(`guard_extracted_row`) 테스트 안에서 바꾸지 못한다. 공용 픽스처의 공개 전 구간에 입주 후 단계 해당자 서류 1건을 더했다. id `DR-M08-08`·`09`는 재분석 픽스처가 쓰고 있어 `DR-M08-20`으로 했다.

가독성 검토: `decideProgress`의 인자 이름을 `documentCount`로 바꿔 무엇으로 정하는지 드러냈고, 해당자 서류 수는 `countConditional` 한 곳에서 센다. FE 글자 규칙은 `getDocumentCountText` 하나로 모아 상세·종료 기록이 같이 쓴다. 남은 한계: 목록 카드 기한 줄은 「서류 t개 중 p개 준비」라는 다른 문장이라 별도 함수(`getDocumentText`)로 남겼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (backend) | 성공. 1605개 테스트 통과. 새 통합 테스트(입주 후 단계 → `READY`·`total` 0·`conditionalCount` 1)와 기존 테스트의 `conditionalCount` 2 확인 포함 |
| `npm ci` (frontend) | 성공. develop에서 더해진 `expo-crypto`가 로컬에 없어 다시 설치했다 |
| `npm run typecheck` | 성공(낡은 `.expo/types/router.d.ts`를 잠시 옮기고 실행, 끝난 뒤 되돌림) |
| `npx eslint` (바꾼 FE 파일 + `NextTaskCard.tsx`) | 오류 없음 |
| `npm run format:check` | 성공 |
| `npm test -- --ci` | 64개 묶음, 801개 테스트 통과 |
| Expo 웹 mock 모드 `mock-record-1` 신청 상세 | 「서류 준비 2 / 5 · 서류 체크 ›」 입구가 그대로 보임 |

- 생략·실행 불가 항목과 이유: mock 데이터에 해당자 서류만 있는 단계가 없어 「해당하면 내는 서류 n개」 글자는 화면에서 보지 못했다. 글자는 단위 테스트로 확인했다. 실제 서버 기록(공주시 국민임대)으로는 배포 뒤 확인이 필요하다.
- 최신 기준 브랜치 반영 여부: 작업 시작 때 `origin/develop`(624f2566) 위로 rebase했다. 그 뒤 develop에 9개 커밋이 더 들어왔지만 이 작업의 파일은 건드리지 않았다. push 전에 다시 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험: 서류 단계가 잘못 나뉜 공고(접수 서류가 대부분이고 심사 서류가 적은 공고)는 AI 쪽 재분류를 기다린다. 공주시 선정순위 이름 겹침(「2순위 · 선정방법 2순위」 2개)은 따로 정해야 한다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
