# S15P31A303-327 — 목록 필터를 공고 상세에 이어 주기

## 티켓·완료 기준

- 티켓: [S15P31A303-327](https://ssafy.atlassian.net/browse/S15P31A303-327) (진행 중)
- 브랜치: `feat/S15P31A303-327-filter-context` (develop `84a81c8`에서 분리)
- 티켓 완료 기준 4: 「상세 진입 시 넘긴 필터 컨텍스트가 경로·모집 구분 기본 선택에 반영된다」.
- 이번 작업의 완료 기준:
  - [ ] 공고 목록에서 신청대상을 골라 놓고 공고를 열면, 「내 분석」이 그 신청대상의 유형부터 보여 준다.
  - [ ] 신청대상을 여러 개 골랐으면 맞는 유형 가운데 결과가 가장 좋은 유형부터 보여 준다.
  - [ ] 목록에서 지역을 골라 놓고 공고를 열면, 주택 탭이 그 지역의 단지·주택을 맨 위에 보여 준다.
  - [ ] 필터 없이(전국·신청대상 없음) 열거나 홈·검색에서 열면 지금과 같다.

## 정한 것(사용자 확인)

- **유형 우선순위**: 목록에서 고른 신청대상 → 내가 지정해 둔 유형(`MY_TRACK`) → 서버 기본 유형(`defaultTrack`).
  - 보기만 바꾼다. 저장해 둔 내 유형(A6)은 바꾸지 않는다.
- **여러 개를 골랐을 때**: 골라 둔 신청대상에 맞는 유형 중 결과가 가장 좋은 유형.
  - 결과 순서: 신청 가능 → 정보 입력 필요 → 확인 필요 → 신청 불가
  - 같은 결과끼리는 예상 순위가 높은 쪽, 그래도 같으면 서버가 준 순서
  - 이 경우 「어떤 유형으로 분석해 볼까요?」 팝업은 띄우지 않는다. 정정으로 내 유형이 없어진 「다시 고르기」 시트는 지금처럼 띄운다.
  - 맞는 유형이 없으면 지금과 같다(서버 기본 유형, 팝업 조건 그대로).
- **지역**: 주택 탭에서 고른 지역의 모집단위를 맨 위로 올리고 나머지는 그 아래에 그대로 둔다. 숨기지 않는다.
  - A15에는 지역 코드가 없고 지역 이름(`regionLabel`, 예: 「경기 구리시 갈매동」)만 있다.
  - 고른 지역 이름으로 시작하는지로 맞춘다. 구현 중 BE가 시·도를 전체 이름(「서울특별시 강동구」)으로 주는 것을 확인해, 지역 사전의 별칭(「경기도 구리시」·「경기 구리시」)으로 맞추도록 바꿨다.
  - 「전국」이면 순서를 바꾸지 않는다.
- **검색 화면에서 들어올 때**: 검색에는 필터가 없으니 넘길 값도 없다(지금과 같음).

## 할 일 — 파일 단위

- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`: 카드를 누르면 지금 필터를 주소 파라미터로 넘긴다.
  - `applicantTypes`: 신청대상 코드, 쉼표로 잇기
  - `regions`: 지역 5자리 코드, 쉼표로 잇기. 전국은 넘기지 않는다
- `frontend/src/app/announcements/[id].tsx`: 두 파라미터를 읽어 상세 화면에 넘긴다. 모르는 값은 버린다.
- `frontend/src/features/announcementDetail/filterContext.ts`(새 파일): 순수 함수
  - `parseFilterContext`: 파라미터 → 신청대상 목록·지역 목록(코드는 지역 사전 `findRegionByCode`로 이름을 찾는다)
  - `findPreferredTrack`: 유형 목록·신청대상 → 먼저 보여 줄 유형 또는 null
  - `sortUnitsByRegions`: 모집단위·지역 → 고른 지역이 앞에 오는 순서. 나머지 순서는 그대로
- `frontend/src/utils/region/regionData.ts`: `getRegionAliases(code)`(구현 중 추가). 지역 사전의 여러 표기를 돌려준다.
- `frontend/src/features/announcementDetail/filterContext.test.ts`(새 파일): 위 함수 테스트
  - 한 개·여러 개·맞는 유형 없음
  - 결과·순위 순서
  - 지역 시·군·구·시·도 전체·전국·이름 없음
- `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts`: 선택 인자 `preferredApplicantTypes`.
  - 판정을 처음 받았을 때 맞는 유형이 있으면 그 유형으로 시작하고, 처음 1회 팝업은 띄우지 않는다.
  - 앱 복귀로 다시 받을 때는 지금처럼 보던 유형을 지킨다.
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 선택 속성 `applicantTypes`·`regions`.
  - 신청대상은 훅에 넘긴다.
  - 지역은 주택 탭에 넘길 목록을 정렬하는 데 쓴다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`가 통과한다.
- mock(`EXPO_PUBLIC_USE_MOCK=true` 임시)
  - 신청대상 「신혼부부」를 걸고 공고를 열면 「내 분석」이 신혼부부 유형부터 보이고 팝업이 없다.
  - 「청년+신혼부부」를 걸면 둘 중 결과가 좋은 유형부터 보인다.
  - 필터 없이 열면 지금처럼 기본 유형과 팝업이 나온다.
  - 지역을 걸고 열면 주택 탭에서 그 지역 단지가 맨 위다.
- 에뮬레이터 실서버
  - 지역을 걸고 공고를 열면 주택 탭 순서가 바뀐다(판정과 무관해 실서버로 확인 가능).
  - A15 `regionLabel` 표기가 고른 지역 이름과 맞는지 본다(「경기」/「경기도」 등).
  - 유형 고르기는 실서버 계정에 판정이 없어(프로필 입력 대기) mock으로만 확인한다.

## 하지 않을 것

- 검색 결과에 필터 적용, 검색에서 상세로 필터 넘기기.
- 판정 배지·결과 필터(-327 남은 항목, 다음 작업).
- A1·A15 요청에 필터를 실어 보내기(BE 계약 변경).
- 상세 화면의 표시·문구 변경.

## 열린 질문

없음. 위 「정한 것」은 사용자가 정했다. 「처음 보여 줄 유형을 FE가 필터로 바꾼다」는 명세(`defaultTrack`은 BE가 정함)와 다르므로, 결과 문서와 MR에 적고 BE에 알린다.
