# S15P31A303-637 — 출퇴근 내 장소 고치기·지우기 메뉴

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-637
- 브랜치: `feat/S15P31A303-637-place-edit-menu`
- 완료 기준:
  - [ ] 출퇴근 칸에 보이는 편집 진입점을 두고, 고른 장소의 이름 바꾸기·위치 바꾸기·지우기를 할 수 있다(U8·U9)
  - [ ] 이름 겹침(409) 등 실패 문구를 보이고, 지운 뒤에는 남은 장소를 고른다
  - [ ] mock 모드로 화면 확인, FE 검사(jest·tsc·lint·prettier) 통과
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

-627의 출퇴근 칸에서는 장소를 더하고, 장소 칩을 길게 눌러 지우기만 할 수 있다.

- 길게 누르기는 화면에 안내가 없다. 스크린 리더 힌트와 처음 저장 고지(한 번만 보임)에만 있어 찾기 어렵다.
- 저장한 장소의 이름(「직장」 → 「본사」)이나 위치(이직·이사)를 바꿀 방법이 없다. 지우고 다시 더해야 한다.

BE에는 수정(U8 `PUT /me/places/{placeId}`)과 삭제(U9)가 이미 있다. 이번에는 FE만 바꾼다.

## 할 일 — 파일 단위

### 화면 흐름(추천안)

- 고른 장소의 「장소명 · 주소」 줄 오른쪽에 「편집」 글자 버튼을 둔다.
- 누르면 장소 추가 시트를 **고치기 모드**로 연다.
  - 제목 「장소 고치기」
  - 이름: 지금 이름이 골라져 있다. 다른 이름으로 바꿀 수 있다. 자기 이름은 「(저장됨)」으로 막지 않는다.
  - 위치: 지금 장소가 골라진 채로 보인다. 다시 찾아 다른 장소를 고를 수 있다.
  - 아래 버튼: 「저장」(U8)과 「이 장소 지우기」(확인 뒤 U9)
  - 고지 문구는 보이지 않는다(이미 저장한 회원이라서).
- 장소 칩 길게 누르기로 지우기는 그대로 둔다(빠른 길).

### 파일

- `frontend/src/features/commute/api.ts`: `updateMyPlace(placeId, request)`(U8) 추가.
- `frontend/src/features/commute/hooks/useMyPlaces.ts`: 수정 mutation(`updatePlace`, `isUpdating`) 추가. 끝나면 목록과 그 장소의 경로 캐시를 무효화한다(위치가 바뀌면 경로도 바뀐다).
- `frontend/src/features/commute/mocks.ts`, `frontend/src/api/mocks/index.ts`: `PUT /me/places/:placeId` mock. 서버처럼 다른 장소와 이름이 겹치면 409, 없으면 404.
- `frontend/src/features/commute/components/PlaceAddSheet.tsx`
  - `editingPlace?: MemberPlace`와 `onDelete?`를 받는다. 있으면 고치기 모드로 처음 값을 채우고, 저장은 U8을 부른다.
  - 처음 값: 이름이 기본 칩(직장·학교)이면 그 칩, 아니면 「직접 입력」에 이름을 넣는다. 위치는 지금 장소를 고른 후보로 둔다.
  - 「이미 쓰고 있는 이름」 검사에서 자기 이름은 뺀다.
  - 한 컴포넌트가 커지는 문제: 추가·고치기 모드 차이는 처음 값·버튼 문구·고지 표시뿐이라 한 시트에 둔다. 처음 값 계산은 `commuteDisplay.ts`의 함수로 빼서 단위 테스트한다.
- `frontend/src/features/commute/components/CommutePanel.tsx`
  - 「편집」 버튼과 고치기 시트 열기. 고치기 시트의 「이 장소 지우기」는 지금 있는 `DeleteConfirmDialog` 흐름을 함께 쓴다.
  - 지운 뒤에는 남은 첫 장소를 고른다(지금도 `selectedPlaceId`를 비우면 첫 장소로 간다. 테스트로 확인).
- `frontend/src/features/commute/commuteDisplay.ts`(+ 테스트): 고치기 모드 처음 값(`getInitialPlaceForm`) 함수.
- 문서: `docs/api/notice-analysis-api.md`는 U8 계약이 이미 있어 바꾸지 않는다. 고지 문구 「장소 칩을 길게 누르면 언제든 지울 수 있어요」는 「편집에서 언제든 고치거나 지울 수 있어요」로 바꾼다(명세의 고지 문구 줄도 같이).

## 검증 — 단계 → 확인 방법

- 처음 값·이름 검사 → `commuteDisplay.test.ts`(기본 칩 이름, 직접 입력 이름, 자기 이름 허용)
- mock 화면 → 8081(mock, 모바일 크기)에서 공고 상세 주택 탭 → 「출퇴근」
  - 장소 2개 저장 → 「편집」 → 이름을 「본사」로 바꾸기 → 칩 이름이 바뀜
  - 위치를 다른 후보로 바꾸기 → 장소명 줄과 경로 카드가 다시 불림
  - 다른 장소와 같은 이름 → 409 문구
  - 「이 장소 지우기」 → 확인 → 남은 장소가 골라짐
- FE 검사 → `npx jest`, `npx tsc --noEmit`, `npx expo lint`, `npx prettier --check src`
- 실 API: 웹은 서버 CORS가 없어 부를 수 없다. 배포 뒤 앱에서 고치기 1건을 본다.

## 하지 않을 것

- BE 변경(U8·U9는 그대로 쓴다)
- 내 정보 화면의 장소 관리 목록
- 장소 순서 바꾸기
- 길게 누르기 지우기 없애기

## 열린 질문

1. 「편집」 위치: 고른 장소의 「장소명 · 주소」 줄 오른쪽(추천) / 장소 칩 줄 맨 끝 「편집」 칩. 앞쪽은 어느 장소를 고치는지 바로 보이고, 칩 줄이 길어지지 않는다.
