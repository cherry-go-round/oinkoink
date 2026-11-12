# S15P31A303-647 — 공고 필터 시트에서 지역 변경을 누르면 필터 시트가 닫히는 문제 수정

## 티켓·완료 기준

- 티켓: [S15P31A303-647](https://ssafy.atlassian.net/browse/S15P31A303-647)
- 브랜치: `fix/S15P31A303-647-filter-sheet-region-change`
- 완료 기준:
  - [ ] 필터 시트에서 지역 「변경 ›」을 누르면 필터 시트가 열린 채 관심 지역 시트가 위에 뜬다
  - [ ] 관심 지역 시트를 적용하거나 닫으면 필터 시트로 돌아오고, 그 전에 고른 신청대상·공급유형·공급주체가 유지된다
  - [ ] 지역을 적용하면 필터 시트의 지역 요약과 「공고 n건 보기」 건수가 바뀐 지역 기준으로 갱신된다
  - [ ] Android·iOS(가능한 환경)에서 동작을 확인한다

## 왜 필요한가

- `AnnouncementListScreen`의 `handleRegionChangePress`가 `setIsFilterSheetOpen(false)`로 필터 시트를 닫은 뒤 지역 시트를 연다(-196부터).
- `FilterSheet`는 닫히면 사라지므로(`isFilterSheetOpen &&`) 고르던 `draftFilters`가 버려진다. 신청대상 등을 고른 뒤 지역을 바꾸면 고른 값이 사라지고 목록 화면으로 돌아간다.
- 지역은 시트에서 적용하는 즉시 기기에 저장되는데, 필터 시트의 지역 요약·건수는 열 때 복사한 `draftFilters.regions`를 쓴다. 필터 시트를 닫지 않게만 바꾸면 요약·건수가 옛 지역으로 남는다.

## 할 일 — 파일 단위

- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`
  - `handleRegionChangePress`에서 `setIsFilterSheetOpen(false)`를 뺀다. 지역 시트만 연다(`handleRegionSheetOpen`).
  - 지역 시트를 한 번만 만들고, 필터 시트가 열려 있으면 `FilterSheet`의 `children`으로, 아니면 지금처럼 화면 아래에 렌더링한다. 빈 화면의 「지역 변경」(필터 시트 없이 여는 경로)은 그대로 동작한다.
  - 두 시트 모두 RN `Modal`(필터 시트는 전체 화면 `Modal`, 지역 시트는 `SheetModal`)이라 형제로 동시에 띄우면 iOS에서 두 번째가 뜨지 않을 수 있다. 필터 시트의 `Modal` 안에 넣어 겹친다.
- `frontend/src/features/announcements/components/FilterSheet.tsx`
  - `children?: ReactNode`를 받아 `Modal` 안 맨 끝에 렌더링한다(위에 띄울 시트 자리).
  - 지역은 `draftFilters.regions` 대신 매 렌더링의 `initialFilters.regions`(화면이 넘기는 현재 관심 지역)를 쓴다. 지역 요약·`useNoticeCount`·`onApply`에 넘기는 값 모두 `{ ...draftFilters, regions: initialFilters.regions }`로 맞춘다. 화면은 이미 적용 시 지역을 관심 지역으로 덮어쓰므로(`filters`) 목록 동작은 바뀌지 않는다.
  - 컴포넌트 설명 주석에 「지역은 시트 안에서 고르지 않고 현재 관심 지역을 따른다」를 덧붙인다.
- `docs/result/frontend/S15P31A303-647-filter-sheet-region-change.md` — 결과

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
  - 컴포넌트 테스트 환경(`*.test.tsx`)이 저장소에 없어 단위 테스트는 추가하지 않는다. 바뀌는 로직이 화면 연결뿐이라 기기 확인으로 대신한다.
- Android 에뮬레이터(실서버, 공고 탭)
  - 전체 필터 → 신청대상·공급유형·공급주체를 하나씩 고른다 → 지역 「변경 ›」 → 필터 시트가 뒤에 남은 채 관심 지역 시트가 뜨는지
  - 관심 지역 시트를 막·닫기·뒤로 가기로 닫는다 → 필터 시트로 돌아오고 고른 값이 그대로인지
  - 다른 지역으로 바꿔 적용한다 → 필터 시트로 돌아오고, 지역 요약과 「공고 n건 보기」 건수가 바뀌는지(A13 요청의 지역 확인)
  - 「공고 n건 보기」 → 목록이 바뀐 지역·고른 필터로 나오는지
  - 필터 시트에서 뒤로 가기 → 지역 시트가 열려 있으면 지역 시트만 닫히는지
  - 빈 화면 「지역 변경」 → 필터 시트 없이 지역 시트가 지금처럼 뜨는지
- iOS → 확인 환경이 없어(Windows, 시뮬레이터 없음) 확인하지 않는다. 결과 문서에 미확인으로 적는다(11/11 사용자 결정).

## 하지 않을 것

- 지역을 필터 시트의 임시 선택(`draftFilters`)으로 바꾸는 것: 지역은 홈과 같은 관심 지역 저장값이며 적용 즉시 저장되는 지금 방식을 유지한다.
- 홈의 관심 지역 시트, `InterestRegionSheet`·`SheetModal` 자체 변경.
- 필터 시트 디자인·애니메이션 변경, 상세 필터 기기 저장(화면의 TODO).

## 열린 질문

- 없음. 브랜치는 11/11 사용자 결정으로 480 미커밋 변경을 버리고 `origin/develop`에서 새로 만들었다.
