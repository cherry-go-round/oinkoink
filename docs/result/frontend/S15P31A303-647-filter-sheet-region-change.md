# S15P31A303-647 — 공고 필터 시트에서 지역 변경을 누르면 필터 시트가 닫히는 문제 수정

## 1. 머리말

- 티켓: [S15P31A303-647](https://ssafy.atlassian.net/browse/S15P31A303-647)
- 브랜치: `fix/S15P31A303-647-filter-sheet-region-change`
- 계획서: [S15P31A303-647-filter-sheet-region-change.md](../../plan/frontend/S15P31A303-647-filter-sheet-region-change.md)
- 한 줄 요약: 필터 시트에서 지역 「변경 ›」을 누르면 필터 시트가 열린 채 관심 지역 시트가 위에 뜬다. 고른 신청대상·공급유형·공급주체가 유지되고, 지역 요약과 건수는 바뀐 관심 지역을 따른다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcements/components/FilterSheet.tsx` | `children`을 받아 `Modal` 안 맨 끝에 렌더링. 지역은 `draftFilters.regions` 대신 매 렌더링의 `initialFilters.regions`를 씀(`currentFilters`) |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | `handleRegionChangePress`(필터 시트를 닫던 함수) 삭제. 지역 시트를 `regionSheet`로 한 번 만들고, 필터 시트가 열려 있으면 그 `children`으로, 아니면 화면 아래에 렌더링 |

## 3. 코드

- **필터 시트를 닫지 않음**
  - 「변경 ›」은 이제 빈 화면 「지역 변경」과 같은 `handleRegionSheetOpen`만 부른다.
  - 두 시트 모두 RN `Modal`이라 형제로 동시에 띄우면 iOS에서 두 번째가 뜨지 않을 수 있다. 그래서 필터 시트가 열려 있으면 지역 시트를 필터 시트의 `Modal` 안에 넣는다.
  - 필터 시트가 닫혀 있을 때(빈 화면 「지역 변경」)는 지금처럼 화면 아래에 띄운다.
- **지역은 현재 관심 지역을 따름**
  - 관심 지역은 지역 시트에서 적용하는 즉시 기기에 저장된다. 필터 시트가 열 때 복사한 `draftFilters.regions`를 쓰면 요약·건수가 옛 지역으로 남는다.
  - 화면은 저장된 관심 지역을 `initialFilters.regions`로 계속 넘기므로, 지역 요약·`useNoticeCount`·`onApply`가 모두 `{ ...draftFilters, regions: initialFilters.regions }`를 쓴다.
  - 화면은 원래 적용할 때 지역을 관심 지역으로 덮어쓰므로(`filters`) 목록 조회 방식은 바뀌지 않는다.
  - `useNoticeCount`는 React Query 키로 비교해서, 매 렌더링 새 객체를 넘겨도 다시 요청하지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | 성공. 68개 묶음, 843개 통과 |
| `npm run typecheck` | 성공 |
| `npx eslint src/features/announcements` | 성공 |
| `npm run lint` | 실패 6개. 모두 이번에 바꾸지 않은 파일의 `import/no-unresolved`(`@react-native-kakao/*`, `expo-crypto`, `expo-notifications`). 패키지는 `node_modules`에 설치돼 있고 테스트·typecheck는 통과해 로컬 import 해석 환경 문제로 본다 |
| `npm run format:check` | 성공 |
| Android 에뮬레이터(Expo Go, 실서버, 계정 qx12, 접수 중 탭) | 아래 확인 내용 참고 |

에뮬레이터 확인 내용:

- 전체 필터에서 청년·행복주택·LH를 골랐다. 서울 종로구 기준 「공고 0건 보기」.
- 지역 「변경 ›」 → 관심 지역 시트가 떴다. 닫기(×)를 누르니 필터 시트로 돌아왔고, 필터 시트는 그 아래에 열린 채 남아 있었다.
- 다시 「변경 ›」 → 「서울 전체」로 바꿔 「1개 지역 적용」 → 필터 시트로 돌아왔다. 고른 칩 3개가 그대로였고, 지역 요약은 「서울 전체」, 버튼은 「공고 1건 보기」로 바뀌었다.
- 지역 시트가 열린 상태에서 뒤로 가기 → 지역 시트만 닫히고 필터 시트(「공고 1건 보기」)가 남았다.
- 「공고 1건 보기」 → 목록이 서울·고른 필터 기준 1건으로 나왔다.
- 필터를 초기화하고 지역을 「세종 전체」로 바꿔 적용 → 「현재 관심 지역에 접수 중인 공고가 없어요.」 빈 화면이 나왔다. 「지역 변경」을 누르니 필터 시트 없이 관심 지역 시트가 떴다.
- 확인 뒤 관심 지역을 원래 값(서울 종로구)으로 되돌렸다.

- 생략·실행 불가 항목과 이유: iOS는 확인 환경이 없어(Windows, 시뮬레이터 없음) 확인하지 않았다(11/11 사용자 결정). 컴포넌트 테스트 환경(`*.test.tsx`)이 없어 단위 테스트는 추가하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`480d0108`)으로 rebase한 뒤 `npm test`·`typecheck`·`format:check`·`announcements` lint를 다시 돌려 통과했다. 에뮬레이터 확인은 `bf03054c` 기준에서 했다(이후 들어온 커밋은 바꾼 두 파일과 겹치지 않음).

## 5. 남은 것·위험

- 미충족 완료 기준: iOS 동작 확인(「가능한 환경」 조건, 환경 없음).
- 남은 작업·위험: iOS에서 `Modal` 안의 `Modal`(필터 시트 안 지역 시트)이 정상으로 뜨는지는 실제로 확인하지 않았다.
- 전달 상태: 커밋·push 완료(11/11 승인). MR 생성과 머지는 사용자가 한다.
