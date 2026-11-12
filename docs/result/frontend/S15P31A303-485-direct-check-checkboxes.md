# S15P31A303-485 — 직접 확인 목록에 「해당 없음」 체크와 확인 상태 붙이기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-485
- 브랜치: `feat/S15P31A303-485-direct-check-checkboxes`
- 계획서: [S15P31A303-485-direct-check-checkboxes.md](../../plan/frontend/S15P31A303-485-direct-check-checkboxes.md)
- 한 줄 요약: 결격 직접 확인 목록(제목 「결격 사유에 해당하는지 확인해요」)을 펼치기·접기 하나로 묶고, 머리에 확인 상태 배지(확인 전 0/3·확인 중 1/3·확인 완료)를, 줄마다 「비해당 ☐」 체크를 붙였다. 체크는 A31·A32(BE -665)로 저장하고 판정 결과는 바꾸지 않는다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/announcementDetail/components/eligibility/DirectCheckList.tsx` | 다시 짬. 머리(제목 「결격 사유에 해당하는지 확인해요」·상태 배지·펼침 화살표, 늘 접힌 채 시작), 펼치면 안내 한 줄과 줄(이름 › → 근거 시트 또는 공고 원문, 오른쪽 `비해당 ☐`) |
| `frontend/src/features/announcementDetail/directChecks.ts` (새) | 확인 상태 계산(`getDirectCheckProgress`), 체크를 먼저 화면에 반영하는 계산(`replaceDirectCheck`) |
| `frontend/src/features/announcementDetail/hooks/useDirectChecks.ts` (새) | 체크 저장(`useMutation`): 보는 경로 A3 캐시를 먼저 바꾸고, 실패하면 되돌리고 알림, 끝나면 모든 경로 A3를 새로 받음 |
| `labels.ts` | 상태 배지(`getDirectCheckBadge`)와 안내 문구(`DIRECT_CHECK_GUIDE_TEXT`) |
| `api.ts`·`types.ts`·`queryKeys.ts` | A31·A32 함수, `EligibilityCondition.checked`·`DirectCheckResponse`, 모든 경로 A3 키(`allConditions`) |
| `EligibilityStep.tsx`·`JourneyArea.tsx`·`screens/AnnouncementDetailScreen.tsx` | 체크 저장·원문 열기를 목록까지 넘김. 실패 토스트 「저장하지 못했어요. 체크를 되돌렸어요.」 |
| `mocks.ts`, `frontend/src/api/mocks/index.ts` | 목업 A31·A32 경로(앱이 켜져 있는 동안 메모리에 저장), 목업 A3 직접 확인 줄 `checked`, 근거 없는 직접 확인 줄 하나 |
| `directChecks.test.ts` (새) | 상태·배지, 체크 반영, 목업 저장 |
| `labels.ts` `getPlainStepCopy`, `labels.test.ts` | (범위 추가, 지영 요청) 4단계 추첨 문구 고정: 「자격을 갖춘 신청자 중에서 추첨해요」 / 「예비 순번을 받을 수 있어요」 |
| `docs/api/notice-analysis-api.md` | A31·A32 「역할」·「FE 규칙」에 화면(제목·배지·`비해당 ☐`)과 저장 뒤 다른 신청 구분 A3 새로 받기, 변경 이력 11/11(-485) |

## 3. 코드

계획서 결정(11/11): D1 A-1(이름 → 근거·원문, 오른쪽 체크. 화면 확인 뒤 지영 수정으로 글자 「비해당」, 체크박스는 글자 오른쪽 `비해당 ☐`, 목록 제목 「결격 사유에 해당하는지 확인해요」), D2 B(늘 접힌 채 시작), D3 A(바로 바꾸고 실패하면 되돌림), D4 A(제목 옆 상태 배지, 확인 전도 0/m), D5 A(안내 「아래 항목에 하나라도 해당하면 이 공고에 신청할 수 없어요. 공고문을 확인하고 해당하지 않는 항목에 체크해 주세요.」).

- **판정과 분리**: 1단계 문구(`getEligibilityStepCopy`)·할 일 수·신청 구분 결과는 직접 확인 줄을 원래 세지 않아 그대로다. 체크는 A3 `checked`만 바꾼다.
- **상태 계산**: FE가 A3 직접 확인 줄의 `checked`로 센다(BE -665 D4). 체크 0개 확인 전(회색), 일부 확인 중(파랑), 전부 확인 완료(초록). `checked`가 null인 직접 확인 줄은 체크 안 함으로 센다.
- **저장**: 서류 체크와 같이 `onMutate`에서 화면을 먼저 바꾸고 `onError`에서 되돌린다. 같은 결격 규칙이 다른 경로에도 있으면 그 줄도 체크되므로(-665) `onSettled`에서 모든 경로의 A3(`noticeDetailKeys.allConditions`)를 무효화한다.
- **근거·원문**: 이름을 누르면 `evidenceCount`가 있으면 근거 시트(A7, 결과 배지 없음), 없으면 화면 아래 「공고 원문 보기」와 같은 함수(`handleNoticeOpenPress`)로 공고 원문을 연다.
- **체크박스**: `features/onboarding/components/Checkbox`를 가져다 쓴다(내 정보 화면과 같은 방식). 「비해당」 글자와 네모를 한 `Pressable`(`accessibilityRole="checkbox"`, 이름표 「{줄 이름} 비해당」)으로 묶었다. API·DB 이름은 「해당 없음」 체크 그대로이고 화면 글자만 「비해당」이다. 같은 화면의 조건 배지 「해당 없음」(이 유형에 적용되지 않음)과 겹치지 않게 하려는 것이다. 이름 쪽 `Pressable`과 나란히 두어 웹에서 버튼 안에 버튼이 들어가지 않는다.
- **추첨 문구(범위 추가)**: 화면 확인 중 지영 요청으로 4단계 추첨 문구를 고정했다. 전에는 순위·가점 단계가 있으면 「가점까지 같으면 추첨해요」였는데, 무엇이 같은지 모호하고 가점 단계가 없는 공고(순위 + 추첨)에도 나와 틀렸다. 설명도 예비 순번 유효기간(`waitlistValidity`) 대신 「예비 순번을 받을 수 있어요」로 고정했다. 신청 순서 단계의 유효기간 설명(`getWaitlistText`)은 그대로다.
- **계획 변경**: 계획서 「할 일」은 쓰는 곳이 없어지면 줄마다 쓰던 직접 확인 사유 문구를 정리한다고 했다. `ConditionDetails`는 일반 조건 줄·순위 줄에 계속 쓰이고, 그 안의 직접 확인 처리(`REVIEW_REASON_TEXTS.DIRECT_CHECK`, `getDisplayComparison`의 직접 확인 분기)는 직접 확인 줄이 다시 들어와도 안전하게 보이도록 남겼다. 지금 화면에서는 직접 확인 줄이 `ConditionDetails`를 거치지 않는다.

### 커밋 전 규칙 대조(11/11)

읽은 것: 루트·`frontend/AGENTS.md`, [FE 함수 네이밍](../../conventions/frontend/function-naming.md), `frontend/README.md`(코드 규칙·테스트·커밋 전 검사), `frontend/src/features/README.md`(파일 역할·기능 사이 import), `frontend/src/stores/README.md`(서버 데이터·저장 뒤 새로 받기).

| 규칙 | 이 티켓 코드 | 결과 |
| --- | --- | --- |
| 서버 데이터는 react-query, 저장은 `useMutation` + `invalidateQueries`, 키는 `queryKeys.ts` | `useDirectChecks`, `noticeDetailKeys.allConditions` | 맞음 |
| 이름: 값은 `get`, 교체는 `replace`, 컴포넌트 PascalCase, Hook `use`+대상, 콜백 prop `on`+의도, 내부 핸들러 `handle` | `getDirectCheckProgress`·`getDirectCheckBadge`, `replaceDirectCheck`(서류 체크 `replaceTargetStates`와 같은 꼴), `DirectCheckRow`, `useDirectChecks`, `onCheckChange`·`onDirectCheckChange`·`onNoticeOpen`, `handleNamePress` | 맞음 |
| API 함수 이름 | `checkDirectCondition`·`uncheckDirectCondition`(BE A31·A32와 같은 동작 동사) | 맞음 |
| 파일 역할(`labels.ts` 화면 문구, `mocks.ts` mock, 계산은 기능 폴더의 순수 모듈) | 배지·안내는 `labels.ts`, 계산은 `directChecks.ts`(서류 체크 `checklist.ts`와 같은 꼴) | 맞음 |
| 기능 사이 import | `@/features/onboarding/components/Checkbox` | 내 정보(`features/profile`)도 같은 파일을 가져다 쓴다. 범용 UI라 `components/`로 옮길 후보지만, features README대로 그 기능(온보딩)을 고칠 때 옮긴다 |
| 테스트: 대상 옆 `.test.ts`, 화면을 그리지 않는 순수 함수, 시험하려고 export 안 함 | `directChecks.test.ts`가 공개 함수·목업 함수로 시험. 목업 저장은 시험 끝에 되돌림 | 맞음 |
| 커밋 전 검사 `lint`·`typecheck`·`format:check`·`test` | 모두 실행 | 통과 |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci` (`frontend/`) | 성공 |
| `npx jest src/features/announcementDetail` | 성공. 10개 묶음 184개(새 `directChecks.test.ts` 포함) |
| `npm test` | 성공. 68개 묶음 840개 |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공. 경고·오류 없음 |
| `npm run format:check` | 성공 |
| `git diff --check`, 새 파일 CRLF | 공백 오류 없음, CRLF 0 |
| 웹 목업 화면(`expo start --web`, `.env` 없음 → 목업 모드) | 제주 청년 매입임대주택 우선공급·청년. ① 접힌 머리 「신청 전에 직접 확인하세요 [확인 전 0/3] ⌄」(뒤에 제목을 「결격 사유에 해당하는지 확인해요」로 바꿈) ② 펼치면 안내 한 줄과 세 줄의 「☐ 해당 없음」(뒤에 「비해당 ☐」으로 바꿈) ③ 「외국인 신청 불가」 체크 → 바로 ☑, 배지 「확인 중 1/3」 ④ 1단계 「신청할 수 있어요 / 확인할 조건이 2개 있어요」 그대로 ⑤ 이름을 누르면 근거 시트(제목 「외국인 신청 불가」) ⑥ 일반공급·청년으로 바꿨다 돌아와도 「확인 중 1/3」 유지(목록은 접힌 채) ⑦ 근거 없는 줄의 이름을 누르면 공고 원문 뷰어(`/documents/…`) |
| 문구 수정 뒤(지영 요청) `npm test`·`typecheck`·`lint`·`format:check`, 웹 목업 화면 | 테스트 859개(develop rebase 뒤) 등 모두 통과. 머리 「결격 사유에 해당하는지 확인해요 [확인 전 0/3]」, 줄 오른쪽 「비해당 ☐」 확인 |

- 생략·실행 불가 항목과 이유:
  - 저장 실패 시 되돌림·토스트는 화면에서 보지 못했다. 목업 A31·A32는 늘 성공한다. 같은 방식(서류 체크)의 코드를 따랐고, 되돌림 계산(`replaceDirectCheck`)은 시험으로 본다.
  - 개발 서버 실데이터(실제 A31·A32 저장)는 보지 못했다. 로컬 웹은 서버 CORS 설정이 없어 실 API를 부를 수 없다. 머지·배포 뒤 지영이 앱에서 확인한다.
- 최신 기준 브랜치 반영 여부: develop `81e5edbe`(-665 머지)에서 땄다. 11/11 fetch 기준 develop은 `6436b2b7`이고, 그 사이 `frontend/src/api/mocks/index.ts`·`screens/AnnouncementDetailScreen.tsx`(주택 탭 저장한 주택)가 바뀌었다. MR 직전 rebase 때 겹침을 풀고 검사를 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge, 개발 서버 실데이터 확인.
- 남은 작업·위험:
  - 공용 `Checkbox`는 온보딩 기능 폴더에 있다. 온보딩을 고칠 때 `components/`로 옮긴다.
  - 노션 FE-BE 명세의 A31·A32·A3 `checked` 반영(지영).
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다.
