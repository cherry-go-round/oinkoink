# S15P31A303-206 — [FE][APP] 신청 목록·현재 상태 관리 구현

## 1. 머리말

- 티켓: [S15P31A303-206](https://ssafy.atlassian.net/browse/S15P31A303-206)
- 브랜치: `feat/S15P31A303-206-application-list`
- 계획서: [S15P31A303-206-application-list.md](../../plan/frontend/S15P31A303-206-application-list.md)
- 한 줄 요약: 신청 관리 탭의 「준비 중」 자리를 Figma 07 신청 목록(진행 중·종료·0건·불러오기 실패)으로 바꿨다. mock으로만 동작한다.

## 2. 구조

- 새 기능 폴더 `frontend/src/features/application/`
  - `types.ts`, `api.ts`, `nextAction.ts`, `queryKeys.ts`, `mocks.ts`
  - `hooks/useHousingApplications.ts`
  - `components/`: `ApplicationTabs`, `ActiveApplicationCard`, `ClosedApplicationCard`, `ApplicationListEmpty`, `AgencyLogo`, `MockScenarioSwitcher`
  - `screens/ApplicationListScreen.tsx`
  - 테스트: `api.test.ts`, `nextAction.test.ts`
- 공용으로 옮김(`git mv`). 홈과 신청 관리가 같이 쓴다.
  - `features/home/statusFlow.ts` → `utils/statusFlow.ts`
    - 관련 타입 `StatusFlow`·`HousingApplicationStatus`·`ProgressOption`·`TerminationReason`도 여기로 옮겼다.
    - `features/home/types.ts`는 이 타입들을 다시 내보낸다.
  - `features/home/components/ProgressEditMenu.tsx` → `components/ProgressEditMenu.tsx`
  - import만 바꾼 파일: `home/components/MyApplicationCard.tsx`, `applicationRecord/flow.ts`, `applicationRecord/labels.ts`
- 라우트: `app/(tabs)/applications/index.tsx`가 `ApplicationListScreen`을 그린다.
- mock 연결: `api/mocks/index.ts`의 `GET /me/housing-applications`가 `scope`별 mock을 돌려준다.
- 날짜: `utils/date.ts`에 `formatMonthDotDayWeekday`(예: `10.30 (금)`)를 추가했다.

## 3. 코드

- **B2 응답 캐시 + `select` 변환:** 응답은 그대로 캐시에 두고 화면에서 카드 모양으로 바꾼다. 진행 단계 수정이 캐시의 `status`만 고치면 요약 줄·다음 할 일이 다시 계산된다.
- **다음 할 일(`nextAction.ts`):** 명세 B2의 「다음 일정 없음이면 FE가 statusFlow·status로 안내 문구를 만든다」를 따랐다.
  - 할 일 이름은 상태별 표로 정한다.
  - 기한 줄은 `nextSchedule.dateStatus`로 만든다.
    - FIXED → `10.30 (금) 마감`
    - TBD → `계약 · 추후 공지`
    - INDIVIDUAL_NOTICE → `· 개별 안내`
  - 일정이 없는 당첨·예비·입주대상자 선정은 `기한 · 별도 안내`로 보인다.
  - 서류 진행 막대는 서류제출 대상만 보인다.
- **요약 줄(`getSummary`):** 순위는 이 순서로 정한다.
  1. 등록할 때 고른 순위
  2. 판정이 끝났을 때의 예상 순위
  3. 공고를 연결하지 않은 기록은 「직접 입력」
- **완료 기준별 구현:**
  - 진행 중·종료 구분: 탭마다 `scope`로 B2를 따로 부른다.
  - 0건 세 선택지:
    - 「신청 기록 등록 / 신청한 적 없어요 / 잘 모르겠어요」를 보인다.
    - 뒤의 둘은 고른 값을 화면 상태로만 기억하고, 서로 다른 안내로 바뀐다(열린 질문 1 결정).
  - 상태 모름 → 상태 등록: 「진행 단계 알려 주기 ›」가 진행 단계 수정 팝오버를 연다.
  - 공고 미연결·미정 일정 구분:
    - 직접 입력 기록은 요약 줄이 「직접 입력」이다. 진행 막대 대신 「현재 상태 · …」 줄을 보인다.
    - 미정 일정은 「추후 공지 / 개별 안내」로 보인다.
- **진행 단계 수정(목록):** 홈과 같은 팝오버를 쓴다.
  - 계약 완료·미선정·취소·포기를 고르면 그 기록이 종료 탭 맨 앞으로 바로 옮겨진다(열린 질문 2 결정: Figma 시안 C).
  - 계획서 본문에는 「고른 상태만 반영」으로 적혀 있었다. 열린 질문 2에서 C로 정해져서 위처럼 바꿨다. 축하 시트는 -208에 남겨 둔다.
- **mock 저장소에도 수정값을 남긴다:** `staleTime`이 0이라 탭을 바꾸면 B2를 다시 부른다. 캐시만 고치면 수정한 값이 mock 원본으로 돌아가는 문제가 웹 확인에서 나왔다.
  - 그래서 mock 모드에서는 `updateMockHousingApplication`으로 mock 저장소도 함께 고친다.
  - 실제 저장(B4)은 TODO(-208)로 남겼다.
- **개발용 시나리오 칩:** `기록 있음 / 기록 없음 / 불러오기 실패`. `__DEV__`이고 mock 모드일 때만 보인다.
- **mock 기록:** `mock-record-1`(공고 `mock-record-seoul`)은 신청 기록 등록(-205·-207)의 중복 확인이 쓰므로 id를 유지했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공. 경고·오류 없음 |
| `npm run typecheck` (`frontend/`) | 이번 변경 파일은 오류 없음. 오류는 추적하지 않는 기존 중복 파일(`* 2.ts`·`* 3.ts`, 예: `announcementDetail/labels 2.ts`)에서만 난다 |
| `npm run format:check` (`frontend/`) | 이번 변경 파일은 통과. 추적하지 않는 기존 파일 `announcementDetail/types 3.ts` 1개만 경고 |
| `npm test` (`frontend/`) | 40개 스위트, 571개 테스트 통과(새 `api.test.ts`·`nextAction.test.ts` 포함) |
| 웹 mock(375×812) `/applications` 진행 중 | 서류제출 대상(D-7·서류 2/8·중복신청 안내), 입주대상자 선정(기한 · 별도 안내), 예비입주자(계약 · 추후 공지), 상태 모름(진행 단계 알려 주기 ›), 직접 입력(현재 상태 · 신청 완료) 확인 |
| 웹 mock 「수정 ⌄」 → 계약 완료 | 진행 중에서 빠지고 종료 탭 맨 앞에 「계약 완료」로 보임. 수정 전에는 다시 부를 때 사라지는 문제가 있었고, 고친 뒤 다시 확인함 |
| 웹 mock 종료 탭 | 안내 문구 + 계약 완료·미선정·취소·포기 배지 확인 |
| 웹 mock 0건(진행 중) | 세 선택지 확인. 「신청한 적 없어요」 → 「공고 찾아보기 / 신청 기록 등록」 안내로 바뀜 |
| 웹 mock 불러오기 실패 | `ErrorState`(인터넷 연결 안내 + 다시 시도) 확인 |
| 홈 회귀 | 홈 「진행 단계 수정」 팝오버가 열리고 현재 단계가 선택돼 보임. 「전체 보기」 → `/applications` 이동 확인 |

- 생략·실행 불가 항목과 이유:
  - iOS·Android 실기기·시뮬레이터 확인은 하지 않았다. 웹 mock으로만 확인했다.
  - 종료 0건 화면은 코드로만 확인했다. 시나리오 칩 「기록 없음」은 진행 중 탭에서만 눌러 봤다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`에 이 브랜치보다 앞선 커밋이 없다(0개).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 단, 범위대로 mock 전용이다.
- 남은 작업·위험:
  - 실제 API(B2·B4) 연동, 신청 상세(-208), 계약 완료 축하 시트(-208), 과거 신청 상세(-209)
  - 카드 탭 → 상세(TODO -208), 중복신청 「자세히 보기」(TODO -213)
  - B2 명세는 계약 완료를 진행 중에 두고 「종료 목록으로 옮기기」를 보이지만, 화면은 바로 종료로 옮긴다(시안 C). BE에 명세 수정을 따로 알려야 한다.
  - 중복신청 안내 문구(`multipleApplicationNotice`)와 서류 진행(`documentProgress`)은 B2에 아직 없는 mock 전용 필드다(TODO -207).
  - 0건 「신청한 적 없어요 / 잘 모르겠어요」 답은 저장하지 않는다(저장 API 없음).
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
