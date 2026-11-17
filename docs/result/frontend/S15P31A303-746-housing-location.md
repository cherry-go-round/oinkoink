# S15P31A303-746 — [FE][NTC] 주택 상세 위치·주변 시설 다듬기 (아이콘 칩·지도 표시·단지 핀·주소 복사·출퇴근 분리)

## 1. 머리말

- 티켓: [S15P31A303-746](https://ssafy.atlassian.net/browse/S15P31A303-746)
- 브랜치: `feat/S15P31A303-746-housing-location`
- 계획서: [S15P31A303-746-housing-location.md](../../plan/frontend/S15P31A303-746-housing-location.md)
- 한 줄 요약: 위치·주변 시설 칸을 새 확정 시안으로 바꿨다. 칩은 토스페이스 그림, 지도 표시는 색 원 + 흰 Lucide 아이콘, 단지 핀은 남색 물방울 + 집이다. 단지 카드에 주소 복사(`expo-clipboard`)를 더했고, 출퇴근은 칩에서 빼 단지 카드 아래에 늘 펼쳐 두었고(Figma 제안 D·E), 경로 목록을 수단 그림 타임라인으로, 장소 추가·수정 시트를 새 시안(A·B·C)으로 바꿨다. 블록 번호만 다른 단지(화성동탄2)에서 위치 칸이 안 보이던 이름 맞추기도 고쳤다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/assets/icons/lucide/*.svg`(새 파일 13개) | train-front·bus·shopping-cart·store·coffee·hospital·pill·landmark·building-2·school·baby·house(지도 HTML 마커 원본) · copy (lucide-static 1.72.0, ISC) |
| `frontend/src/components/Icon.tsx` | `copy` 등록 |
| `frontend/assets/icons/tossface/*.svg`(새 파일 18개)·`LICENSE.md` | 토스페이스 원본 SVG(`toss/tossface` `dist/svg`, 파일 이름 그대로)와 저작권 안내·라이선스 전문 |
| `frontend/src/components/Tossface.tsx`(새 파일) | 토스페이스 그림. 색을 바꾸지 않고 파일 그대로 그린다 |
| `frontend/src/features/announcementDetail/components/housing/DepositSlider.tsx` | (-744 막대) 「최소 / ○만」·「최대 / ○만」 두 줄. 기본 금액이 최소에 가까우면 「최소 1,440만」과 「기본」이 붙던 문제(사용자 결정 ②, Figma 제안 `2198:791`, 확정 A도 고침) |
| `frontend/src/features/profile/screens/CreditsScreen.tsx`·`frontend/src/app/my-info/credits.tsx`(새 파일)·`ProfileMenuScreen.tsx`·`app/_layout.tsx` | 내 정보 「약관」 카드 맨 아래 「오픈소스·그림 출처」 줄과 화면(토스페이스 출처 문장, Lucide ISC) |
| `frontend/src/theme/colors.ts`·`spacing.ts` | `fineSpacing[7]`, 칩 흰 원·경로 타임라인·삭제 버튼 크기 |
| `frontend/src/features/announcementDetail/complexMap.ts`·`complexMap.test.ts` | 종류 코드 → 칩 그림 표(`PLACE_TOSSFACE_NAMES`·`getPlaceTossface`), 지도 HTML 마커(단지 핀·이름표·시설 원) 교체, 반경 원 선 없이 남색 8%, 표시 바뀜·핀 내려앉기 애니메이션, 블록 번호 맞추기(`getBlockCode`) |
| `frontend/src/features/announcementDetail/components/housing/NearbyCategoryChips.tsx` | 연파랑 칩 + 토스페이스 그림 16, 고른 칩은 남색 + 흰 글자 + 그림을 흰 원(22) 안에. 맨 앞 「출퇴근」 칩(`leadingChip`) 삭제 |
| `frontend/src/features/announcementDetail/components/housing/ComplexExplorer.tsx` | 단지 카드(연회색, 그림자 없음), 주소 + 「복사」, 세대수·입주 줄 삭제. 카드 아래 「출퇴근 시간」 제목 + `CommutePanel`을 늘 펼침(좌표가 있을 때) |
| `frontend/src/features/announcementDetail/components/housing/NearbyPlaceList.tsx` | 「1km 안에 **지하철역 1곳**」 제목, 거리 알약 → 글자, 빈 목록 안내 줄 삭제 |
| `frontend/src/features/announcementDetail/labels.ts`·`labels.test.ts` | `getNearbyCountText`(있음·없음·받침 조사) |
| `frontend/src/features/announcementDetail/components/housing/ComplexLocationSection.tsx`·`HousingTab.tsx`·`screens/HousingDetailScreen.tsx` | 토스트 문구(`onMessage`) 전달. 주택 상세 토스트 상태 이름 `likeMessage` → `toastMessage` |
| `frontend/src/features/commute/components/CommutePanel.tsx` | 장소 없음: 연회색 상자(토스페이스 💼 28 · 안내 · 「장소 추가」). 장소 칩을 연파랑 / 남색으로, 「장소 추가」 칩에 plus 아이콘, 칩 길게 눌러 지우기 삭제, 출처 줄 「대중교통 정보: TMAP」 삭제 |
| `frontend/src/features/commute/components/CommuteRouteCard.tsx` | 연회색 상자(모서리 20), 맨 위 장소 이름 + 「수정」(글자만), 「최소 시간 \| 요금」 줄을 「환승 · 도보 · 요금」 한 줄로 합침, 구간 목록을 색 점 + 점선 + 수단 그림(토스페이스 24) 타임라인으로 |
| `frontend/src/features/commute/commuteDisplay.ts`·`commuteDisplay.test.ts` | 수단 → 그림 표(`getModeTossface`) |
| `frontend/src/hooks/useKeyboardHeight.ts`(새 파일)·`frontend/src/features/commute/hooks/usePlaceSearch.ts` | 키보드 높이 훅, 검색 시점 주석 |
| `frontend/src/features/commute/components/PlaceAddSheet.tsx` | 새 시안 A·B·C: 제목 22(설명 줄 없음 — 출퇴근 칸 안내와 겹쳐 뺐다), 이름 칩(연파랑/남색), 직접 입력 칸(위치 검색창과 같은 연회색 둥근 칸 44, 예시·글자 수, Figma 제안 D), 찾은 장소 줄(고른 줄만 하늘 바탕 + 굵은 남색 + 오른쪽 ✓), 수정은 「장소 수정」 + 지금 위치 카드·「변경」 + 「삭제」·「저장」. 개인정보 안내 상자 삭제, 버튼은 늘 「저장」 |
| `docs/api/notice-analysis-api.md` | A29 표시 문구(칩 → 늘 펼침, `provider` 표시 안 함, 요약 줄) |
| `frontend/package.json`·`package-lock.json` | `expo-clipboard ~57.0.2` 추가(잠금 파일은 이 패키지 항목만) |

## 3. 코드

- **지도 표시:** 카카오·OSM 모두 같은 HTML 마커를 쓴다. 시설 원 26(그림자 0 1 3 18%) 안에 흰 선 아이콘 15, 단지 핀은 남색 물방울 36×46 + 흰 집 18이고 핀 머리 중심이 단지 좌표·반경 원 가운데다. 이름표는 흰 알약(1px 테두리, 그림자 0 2 6 12%, Caption/12 Bold, 핀과 사이 6). 반경 원 색은 Figma 원 SVG(`#19244D`, 8%)와 같다.
- **동작 ⑤⑥:** 칩을 누르면 이전 표시가 0.1초에 사라지고 새 표시가 0.15초 동안 작게 → 제 크기로 나온다. 단지 핀은 처음 보일 때 위에서 8px 내려앉는다(0.3초). WebView 안 CSS 애니메이션이다.
- **주소 복사(결정 1):** `expo-clipboard`는 불러오기만 해도 네이티브 모듈이 없으면 오류를 내는 방식(`requireNativeModule`)이다. 그래서 누를 때 `import('expo-clipboard')`로 불러오고 실패하면 「주소를 복사하지 못했어요」를 띄운다. 새 빌드 전 앱도 죽지 않는다.
- **주소 글자:** A28 `address`를 그대로 한 줄로 쓴다. Figma 예시의 「주소 + 단지 이름」은 카드 맨 위에 이름이 이미 있어 붙이지 않았다.
- **출퇴근(결정 2, 11/12 변경):** 처음엔 「출퇴근 시간 보기」 줄 → 새 화면으로 만들었다가, 사용자 의견으로 예전처럼 칸 안에 펼쳐 두되 칩 없이 늘 보이게 바꿨다. Figma 「06 주택 상세」에 제안 D(장소 없음)·E(장소 있음) `2174:280`을 먼저 그려 확인받았다. 제목 아래 「대중교통 · 다음 평일 오전 8시 출발 기준」은 BE(`CommuteService`: 내일부터 토·일을 건너뛴 첫날 08:00, FE는 시각을 보내지 않음)와 맞다. 공휴일은 건너뛰지 않는다. 좌표가 없는 단지는 칸을 숨긴다. 공고 상세 「주택」 탭도 같은 `ComplexExplorer`를 써서 같이 바뀐다.
- **장소 수정:** 경로 카드 맨 위 장소 이름 오른쪽 「수정」(Caption/12 Bold 남색, 아이콘 없음)으로 지금 고른 장소의 시트를 연다. 주소는 수정 시트의 지금 위치 카드에서 보인다. 지우기는 시트의 「삭제」로만 한다. 출퇴근 칸 「장소 추가」 버튼은 기존 `Button`(small, 44)을 써서 모서리 16·글자 16 Bold다(Figma 제안은 12·14).
- **장소 시트(Figma 제안 `2181:442`):** 확정 「신청 유형 바꾸기」 시트 짜임(제목 22, 사이 20, 라디오 카드, 56 버튼)이다. 개인정보 안내는 가입 약관(-508, 출퇴근 장소·TMAP 위탁)에 이미 있어 시트에서 뺐다. 위치는 치다 0.3초 멈추면 찾는다(전에는 검색 키를 눌러야만 찾아 「회사」를 쳐도 아무것도 안 나왔다). 「직접 입력」을 고르면 Figma 제안 D대로 칩 아래 이름 칸(아래 위치 검색창과 같은 연회색 둥근 칸 44, 테두리 없음, 예시 「예: 본가, 헬스장」과 글자 수 「0/10」)이 열리고 바로 입력이 시작된다. 키보드가 올라오면 시트를 키보드 높이만큼 띄운다(`useKeyboardHeight`, 시트 Modal이 상태·내비 바 투명이라 안드로이드도 창이 줄지 않는다). 공용 검색창(`SearchField`)은 `flex: 1`이라 시트의 세로 스크롤 안에서 높이가 눌려, 시트 안에서 높이 44 가로 줄로 감쌌다(웹 mock 335×44 확인). 찾은 장소 줄은 처음 그린 라디오 카드 대신 앱 「Selectable Row」 규칙(고른 줄만 ✓)으로 바꿨다(사용자 결정, Figma 제안 B도 같이 고침). 이름은 Figma 15 대신 Foundations의 Body/14 Bold, 모서리는 14 대신 12(카드 속 상자 규칙)다.
- **토스페이스 출처:** 저작권 안내가 요구하는 출처 표시(「이 앱에는 토스팀에서 제공한 토스페이스가 적용되어 있습니다.」)를 내 정보 「약관」 카드 맨 아래 「오픈소스·그림 출처」 화면에 둔다(사용자 결정). Lucide(ISC) 출처도 같이 적었다.
- **토스페이스:** 레퍼런스와 같은 결의 그림으로 칩·경로 타임라인에 쓴다. 저작권 안내상 변형·색 바꾸기·소스코드로 바꾸기가 금지라, 원본 SVG 파일을 `expo-image`로 그대로 그리고(`tintColor` 없음) 저작권 안내와 라이선스 전문을 `assets/icons/tossface/LICENSE.md`에 함께 둔다. 지도 표시는 작은 크기에서 색 원이 더 잘 구분돼 Lucide 선 아이콘 그대로다.
- **단지 이름 표시(11/12 추가):** A28 `name`은 수집(ai)이 기관 원값을 그대로 저장한 것이라 LH는 「구리갈매(09,보금4) S1」처럼 괄호(사업 연도·지구 차수)가 붙는다. 화면(단지 카드 제목·지도 이름표)에서만 괄호 부분을 빼 「구리갈매 S1」로 보인다(`getComplexDisplayName`). 단지 맞추기·평면도 맞추기는 원값을 그대로 쓴다. GH는 상세의 「지구명」 칸을 쓰지만 값이 「화성진안1 경기행복주택」처럼 단지 단위라 그대로 둔다.
- **위치 칸이 안 보이던 단지(완료 기준 5):** 실서버 화성동탄2 공고(`N-LH-2015122300020958`)의 A28 단지 이름은 「화성동탄2 A4-1블록 행복주택」·「화성동탄2 A-53블록 행복주택」 등 7곳이고, 모집단위 이름은 「A4-1블록」·「화성동탄2 A4-1블록」이다. 지명 비교(`getNameCore`)는 한글만 남겨서 「A4-1블록」은 빈 이름이 되고, 「화성동탄2 A4-1블록」은 단지 7곳에 다 맞아 하나로 정하지 못했다. 주택형 수와는 상관없었다. 이제 블록 번호(「A4-1」, 「A-53」 → `A53`, 「지원6-2」)가 같은 단지가 딱 하나면 그 단지로 정하고, 아니면 지금 규칙을 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx tsc --noEmit` | 추적 중인 파일 오류 없음(오류는 추적하지 않는 중복 폴더 `components 3`에서만) |
| `npx eslint --no-cache src` | 성공(경고 0) |
| `npx prettier --check src` | 성공 |
| `npx jest` | 88개 묶음, 972개 통과(블록 번호 맞추기·「1km 안에 …」 문구·수단 그림 표·단지 표시 이름 추가) |
| 실서버 응답 확인(로그인한 탭, 읽기만) | A15 모집단위 10개·A28 단지 이름으로 원인 확인, 같은 이름으로 단위 테스트 작성 |
| 웹 mock(375×812) 구리갈매 주택 상세 · Figma `2167:5298` 대조 | 칩(토스페이스 그림, 고른 칩 남색 + 흰 원), 지도 핀·이름표·시설 원(OSM), 카드(이름·주소·복사·「1km 안에 지하철역 1곳」·876m)이 Figma와 같음 |
| 웹 mock 칩 고르기 | 「버스 정류장」을 고르면 「500m 안에 버스 정류장 13곳」·목록·지도 범위가 바뀜 |
| 웹 mock 복사 | 「복사」를 누르면 토스트 「주소를 복사했어요」, 웹 클립보드에 주소가 들어감 |
| 웹 mock 출퇴근 칸·장소 시트 | 장소 없음: 제안 D 모양 → 「장소 추가」 시트 A. 「강남」 검색 → 라디오 카드 2개(B) → 강남역 2호선 고르고 저장 → 제안 E 모양(「직장」·「장소 추가」(plus) 칩, 「강남역 2호선」 + 「수정」, 「직장까지 45분 걸려요」, 「환승 2회 · 도보 14분 · 요금 2,050원」, 구간 막대, 점·점선·그림 타임라인). 「수정」 → 「장소 수정」 시트 C(지금 위치 카드 + 「변경」, 「삭제」·「저장」) |
| 웹 mock 장소 시트 검색 | 「회사」·「강남」을 치고 엔터 없이 기다리면 결과가 나옴. 고른 줄만 하늘 바탕 + 남색 이름 + ✓ |
| 웹 mock 보증금 막대(구리갈매 46A) | 「최소 / 1,440만」(x 36~76) · 「기본」(x 104) · 「최대 / 4,320만」(오른쪽 정렬), 겹치지 않음(DOM 위치) |
| 웹 mock 출퇴근 칸 장소 없음 | 💼 그림 + 안내 + 「장소 추가」(Figma 제안 D) |
| 웹 mock 내 정보 | 「약관」 카드 맨 아래 「오픈소스·그림 출처」 → 출처 화면(토스페이스·Lucide) |
| 웹 mock 공고 상세 주택 탭 | 「출퇴근」 칩 없이 카드 아래 출퇴근 칸이 보임 |
| 웹 mock 콘솔 | 새로 불러온 뒤 주택 상세·공고 상세에서 오류 없음 |

- 생략·실행 불가 항목과 이유:
  - 실서버 화성동탄2 A4-1블록 위치 칸: 배포 전이라 볼 수 없다. 머지·배포 뒤 확인한다.
  - 안드로이드 폰(카카오 지도 핀·표시 모양, 복사): `expo-clipboard`가 든 새 빌드가 있어야 한다(결정 1: 이 티켓 머지 뒤 -744·-745와 함께 새 빌드).
  - 이름 직접 입력 칸의 마지막 모양(연회색 둥근 칸)은 미리보기 창을 함께 쓰는 중이라 웹에서 끝까지 보지 못했다. 정적 검사만 했다.
  - 키보드와 시트가 겹치지 않는지: 웹에서는 화면 키보드가 없어 확인하지 못했다. 안드로이드 폰(새 빌드)에서 확인한다.
  - 지도 표시·핀 애니메이션의 움직임 자체는 끝난 상태만 화면으로 봤다(미리보기 창 프레임).
- 최신 기준 브랜치 반영 여부: `origin/develop`(331bc034)에서 땄다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 실서버·안드로이드 폰 대조: 배포·새 빌드 뒤.
- 남은 작업·위험
  - `expo-clipboard`(네이티브 모듈)로 `runtimeVersion: fingerprint`가 바뀐다. 개발용 앱·preview APK를 새로 빌드해 다시 깔아야 한다(-744 `expo-haptics`와 함께).
  - Figma 확정 A·B의 출퇴근 줄(「출퇴근 시간 보기」)은 제안 D·E로 바뀌었다. 시설 칩은 A·B·칩 모음 모두 토스페이스로 맞췄다.
  - 블록 번호가 같은 단지가 여럿이면(다른 지구의 같은 블록 번호) 지금처럼 지명 비교로 넘어간다.
  - 면적 단위(-748), 건물 미정 공고(-747), 공고 미기재 주택형(-750)은 그 티켓에서 한다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
