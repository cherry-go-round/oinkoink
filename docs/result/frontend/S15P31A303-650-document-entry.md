# S15P31A303-650 — [FE][APP·PRE] 신청 상세에서 서류 체크 진입 경로 추가

## 1. 머리말

- 티켓: [S15P31A303-650](https://ssafy.atlassian.net/browse/S15P31A303-650)
- 브랜치: `feat/S15P31A303-650-document-entry` (`origin/develop` afb3459에서 분리)
- 계획서: [S15P31A303-650-document-entry.md](../../plan/frontend/S15P31A303-650-document-entry.md)
- 한 줄 요약: 신청 상세 다음 할 일 카드의 서류 체크 입구를 서류 제출 단계 밖으로 넓혔어요. 당첨·예비·계약처럼 지금 단계에 체크할 서류가 있으면 「계약 서류 준비 0 / 2 · 서류 체크 ›」가 보여요.

## 2. 구조

- `frontend/src/features/documentCheck/labels.ts`(새 파일): 서류 단계 이름 `DOCUMENT_STAGE_LABELS`를 `checklist.ts`에서 옮겼어요. 서류 체크 미리 보기(-212)와 신청 상세 입구가 같이 써요
- `frontend/src/features/documentCheck/checklist.ts`·`components/DocumentPreviewSection.tsx`·`stagePreview.test.ts`: 옮긴 표를 `labels.ts`에서 가져와요
- `frontend/src/features/application/documentProgress.ts`: 요약에 B22 `stage`를 더하고, 입구 글자를 만드는 `getDocumentEntryLabel`을 더했어요
- `frontend/src/features/application/components/NextTaskCard.tsx`: 입구 줄 조건을 「서류 제출 단계·제출 뒤」에서 「B22에 지금 단계 서류가 있으면」으로 넓혔어요
- `frontend/src/features/application/documentProgress.test.ts`: 단계가 들어간 요약, 입구 글자 테스트
- Figma 07 신청 상세: 예비입주자(`985:1975`)·물색형 입주대상자 선정(`985:1931`)의 다음 할 일 카드 아래에 「계약 서류 준비 n / m · 서류 체크 ›」 줄을 넣고, 서류제출 대상 · 제출 전(`985:1826`)의 「체크리스트 열기 ›」를 앱과 같은 「서류 체크 ›」로 맞췄어요

## 3. 코드

- **보일 때**: B22(`useDocumentProgress`, -621)가 `READY`이고 대상이 1건 이상이면 다음 할 일 카드에 입구 줄을 보여요. 신청 상태로 정한 지금 서류 단계(B20 `currentStage`와 같은 규칙)라, 예비·당첨이면 계약 서류가 잡혀요.
- **글자**: 서류 제출 단계와 제출 뒤 결과 대기는 지금처럼 「서류 준비 n / m」이에요(제출 뒤 「읽기 전용」도 그대로). 그 밖의 단계는 단계 이름을 붙여 「계약 서류 준비 n / m」, 「신청 서류 준비 n / m」처럼 보여요.
- **숨길 때**: 지금 단계에 낼 서류가 없을 때(`NO_TARGETS`), 서류 정보가 없는 기록(직접 입력 등, `DOCUMENT_INFO_MISSING`), B22를 불러오지 못했을 때는 줄이 없어요(열린 질문 1 추천안).
- **종료 기록**: 과거 신청 상세의 「서류 체크 기록 · 읽기 전용」 줄은 그대로 두었어요(누르지 않음).
- **기능 간 import(-458)**: `application`이 단계 이름을 쓰려고 `documentCheck/checklist.ts`(계산 모듈)를 가져오지 않도록, 표를 `documentCheck/labels.ts`로 옮겼어요(열린 질문 2 추천안).

## 4. 검증 결과

| 명령·확인 방법                                                     | 결과                                                                                                                       |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                                                | 성공                                                                                                                       |
| `npm run lint`                                                     | 성공(경고·오류 없음)                                                                                                       |
| `npm run format:check`                                             | 성공                                                                                                                       |
| `npm test -- --ci`                                                 | 성공. 61개 묶음, 779개 테스트. 입구 글자 테스트 2개 추가                                                                   |
| Android 에뮬레이터(Pixel_8, Expo Go, mock) — 예비 기록(행복주택 A) | 다음 할 일 카드에 「계약 서류 준비 0 / 2 · 서류 체크 ›」. 누르면 서류 체크(계약 단계, 「서류 준비 0 / 2」·계약 11.20)로 감 |
| 에뮬레이터 — 서류제출 대상 기록(제주 청년 매입임대)                | 「서류 준비 2 / 5 · 서류 체크 ›」 그대로                                                                                   |
| 에뮬레이터 — 직접 입력 기록                                        | 입구 줄 없음                                                                                                               |
| Figma 07                                                           | 예비입주자 상세 프레임에 입구 줄이 보이는 것을 화면으로 확인                                                               |

- 생략·실행 불가 항목과 이유: 실서버 확인은 하지 않았어요. 당첨·예비 단계의 실서버 테스트 기록이 없고, 입구는 621에서 실서버로 확인한 B22 값을 그대로 쓰는 표시 조건 변경이에요.
- 확인 중 생긴 일: 처음 띄운 에뮬레이터가 멈춰 있어(기기 시계가 하루 전) 다시 켜고 확인했어요. Expo Go에서 `expo-notifications` 경고 창이 떠서 닫고 확인했어요(-558·-592에서 들어온 알림 모듈의 Expo Go 제한, 이 티켓과 무관).
- 최신 기준 브랜치 반영 여부: `origin/develop` afb3459에서 분리했어요. 커밋 뒤 다시 확인해요.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - 지금 단계에 낼 서류가 없을 때(`NO_TARGETS`) 다음 단계 미리 보기로 보내는 입구는 두지 않았어요
  - 종료 기록에서 서류 체크(읽기 전용)를 여는 길은 없어요
- 전달 상태: 커밋·push·MR 전이에요. 커밋 승인이 필요해요.
