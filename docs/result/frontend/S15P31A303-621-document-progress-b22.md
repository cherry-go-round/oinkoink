# S15P31A303-621 — [FE][PRE] 신청 목록·상세 「서류 준비 n / m」을 B22로 받기

## 1. 머리말

- 티켓: [S15P31A303-621](https://ssafy.atlassian.net/browse/S15P31A303-621)
- 브랜치: `fix/S15P31A303-621-document-progress-b22` (`origin/develop` dd70f7f에서 분리)
- 계획서: [S15P31A303-621-document-progress-b22.md](../../plan/frontend/S15P31A303-621-document-progress-b22.md)
- 한 줄 요약: 신청 목록·상세의 「서류 준비 n / m」을 B22로 받아, 실서버에서도 보이고 서류 체크로 들어갈 수 있게 했어요.

## 2. 구조

- 새 hook `frontend/src/features/application/hooks/useDocumentProgress.ts`: B22를 불러 「서류 준비 n / m」을 돌려줘요. 서류 체크 화면과 같은 react-query 키(`documentCheckKeys.progress`)를 써요
- 새 파일 `features/application/documentProgress.ts`(+ 테스트): `getDocumentProgressSummary`(B22 응답 → n / m, `READY`가 아니면 `null`)와 `DocumentProgressSummary` 타입
- 기능 간 import(develop -458 규칙): `application`은 `documentCheck`의 `api`·`queryKeys`·`types`만 가져와요. 처음에는 hook과 요약 함수를 `documentCheck`에 두었다가, rebase 뒤 규칙에 맞게 `application`으로 옮겼어요
- 신청 상세(`ApplicationDetailScreen.tsx`): hook 값을 다음 할 일 카드(`NextTaskCard.tsx`)와 과거 신청 상세 서류 기록(`ClosedRecordSection`)에 넘겨요
- 목록 카드(`ActiveApplicationCard.tsx`): 서류제출 대상(`DOCUMENT_TARGET`) 카드만 hook을 불러 기한 줄과 막대를 그려요
- 진행 단계 수정(`useHousingApplications.ts`): 저장 뒤 `documentCheckKeys.all`도 다시 받아요
- 지운 것: B2·B17 타입의 `documentProgress`, `NextAction.documents`, 신청 관리 mock의 `documentProgress` 값과 210에서 더한 `withMockDocumentProgress`

## 3. 코드

- **원인.** 명세 「신청 관리 호출 구성」은 서류 준비 n/m을 B22로 받게 했어요. 그런데 FE는 B2·B17에 없는 `documentProgress`를 읽고 있었고, 이 값은 mock에만 있어서 실서버에서는 세 곳 모두 줄이 안 보였어요.
- **같은 캐시.** hook과 서류 체크 화면이 같은 키를 써서, 체크(B16) 뒤 210의 `documentCheckKeys.all` 무효화로 목록·상세 숫자도 다시 받아요.
- **숨김 규칙.** B22 `progress`가 `READY`이고 대상이 1건 이상일 때만 보여요. 불러오지 못하거나 `NO_TARGETS`·`DOCUMENT_INFO_MISSING`이면 그 줄만 숨겨요(명세 「실패하면 n/m 자리만 숨긴다」).
- **목록 호출 수.** 명세대로 서류 단계 카드만 B22를 불러요. 다른 단계 카드는 부르지 않아요(`enabled`).
- **다시 받기.** 진행 단계 수정(B4) 뒤에 서류 대상이 바뀌므로 B22도 다시 받아요. B16 뒤는 210에서 이미 다시 받아요. B12(입력 내용 수정)는 아직 화면이 없어요.
- **mock.** 서류 체크 mock(B22)이 이미 같은 숫자를 내서, 신청 관리 mock의 따로 맞춘 값은 지웠어요. 서류 체크 mock이 없는 기록(종료 기록 등)은 n/m이 숨겨져요.

## 4. 검증 결과

| 명령·확인 방법                        | 결과                                                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                   | 성공                                                                                                             |
| `npm run lint`                        | 성공(경고·오류 없음)                                                                                             |
| `npm run format:check`                | 성공                                                                                                             |
| `npm test -- --ci`                    | 성공. 48개 묶음, 634개 테스트. `documentProgress.test.ts` 2개 추가, `documentProgress` 기대값 정리               |
| 에뮬레이터 실서버(oinkoink.kr) — 목록 | 210 확인 때 만든 테스트 기록(평택송화 국민임대, 서류제출 대상) 카드에 「12.18 (금) 마감 · 서류 1개 중 1개 준비」 |
| 에뮬레이터 실서버 — 상세              | 「서류 준비 1 / 1 · 서류 체크 ›」가 보이고, 누르면 서류 체크로 감                                                |
| 에뮬레이터 실서버 — 체크 뒤 돌아오기  | 서류 체크에서 체크를 풀고 돌아오니 상세 「서류 준비 0 / 1」, 목록 「서류 1개 중 0개 준비」                       |
| 에뮬레이터 mock                       | 목록 「10.30 (금) 마감 · 서류 9개 중 3개 준비」, 상세 「서류 준비 3 / 9 · 서류 체크 ›」                          |

- 생략·실행 불가 항목과 이유: 실서버에서 과거 신청 상세의 서류 기록 줄은 종료한 테스트 기록이 없어 확인하지 않았어요. 같은 hook 값을 넘기는 코드라 상세 확인으로 갈음했어요.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`(4ae25f2)으로 충돌 없이 rebase했어요. 새로 들어온 기능 간 import 규칙(-458)에 맞춰 hook·요약 함수를 옮긴 뒤 위 검사를 다시 돌렸어요. 옮긴 코드로 실서버도 다시 확인했어요(목록 「서류 1개 중 0개 준비」, 상세 「서류 준비 0 / 1 · 서류 체크 ›」, 서류 체크에서 체크하고 돌아오니 상세 1 / 1·목록 「1개 중 1개 준비」).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - 목록에 서류 단계 카드가 많으면 카드마다 B22를 불러요(명세가 정한 방식). 느려지면 BE와 묶음 호출을 이야기해요
  - 실서버 테스트 신청 기록(평택송화)은 아직 남아 있어요. 머지 뒤 지울지 정해요
- 전달 상태: fix·docs 커밋 뒤 규칙 맞춤 변경은 아직 커밋 전이에요. push·MR 전이에요.
