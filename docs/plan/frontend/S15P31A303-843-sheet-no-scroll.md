# S15P31A303-843 — 지역 고르기·장소 추가 바텀시트가 세로 800 폰에서 스크롤되지 않게 바꾸기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-843
- 브랜치: `feat/S15P31A303-843-sheet-no-scroll`
- 완료 기준:
  - [ ] 지역 고르기는 관심 지역 선택과 같은 두 칸(왼쪽 시·도, 오른쪽 시·군·구, 위 검색)으로 하나만 고른다(「전체」·「전국」 없음). 11/16 변경: 4열 칩 시안 대신 관심 지역 모양을 다시 쓴다
  - [ ] 추가 질문 시트의 지역 질문은 선택칸 없이 시트 안에 두 칸을 바로 놓는다. 시트는 스크롤되지 않고 두 칸만 안에서 스크롤된다
  - [ ] 온보딩·내 정보의 지역 칸(`RegionField`)은 누르면 같은 두 칸이 전체 화면으로 열리고, 누르면 바로 고르고 닫힌다
  - [ ] 추가 질문 시트에서 「프로필에 저장」 배지, 머리말의 쓰임새 문구(「판정에 필요한 정보」 등, 순서 「4 / 10」만 남김), 서버 기본 이유 문구(「○○을 확인할 때 사용해요.」)를 없앤다(11/16 결정)
  - [ ] 추가 질문 시트의 금액(소득) 칸은 다른 칸과 같은 상자형이다. 상자 안 「원」, 아래 오른쪽에 만 원 환산(Figma `2915:5216` 제안, 11/16 확정)
  - [ ] 장소 추가 시트는 검색 결과를 위에서 4개만 보인다(안내 문구는 두지 않는다, 11/16)
  - [ ] 세로 800 화면에서 장소 추가 시트가 스크롤 없이 다 보인다(장소 결과 4개 682px)
  - [ ] 고른 값 저장·형식(시·군·구 코드 5자리)과 장소 저장 동작, 관심 지역 화면 동작은 그대로
  - [ ] 단위 테스트, frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목업·안드로이드 폰에서 확인

## 왜 필요한가

바텀시트는 스크롤되면 안 된다(11/16 결정). 세로 800 화면에서 두 시트가 최대 높이를 넘어 시트 안에서 스크롤된다.

- **지역 고르기**(`RegionField`)는 추가 질문(근무지 등)·온보딩·내 정보에서 쓴다. 지금은 한 줄에 하나씩 세로 목록이다. 시·도 17개는 1016px, 서울 구 25개는 1592px라 시트 최대 높이(80% = 640px)에서 멈추고 안에서 스크롤된다. 폰에서 추가 질문을 입력할 때 「시트가 활짝 안 열리고 스크롤된다」고 보인 문제가 이것이다(11/16 웹 목업 360×800에서 재현).
- **장소 추가**(`PlaceAddSheet`)는 장소 검색 결과를 서버가 주는 대로 최대 10개 그린다. 한 줄이 78px라 5개부터 최대 높이(90% = 720px)를 넘는다.

시안:

- 지역 고르기: 관심 지역 선택 전체 화면(Figma `2012:1301`)을 그대로 다시 쓴다(11/16 결정). 02 온보딩 `2911:738`의 4열 칩 시안은 쓰지 않는다.
- 장소 추가: Figma 06 주택 상세 `2911:2312`, 장소 검색 결과 4개. 시안의 안내 한 줄은 넣지 않는다(11/16 결정).

## 할 일 — 파일 단위

- `frontend/src/components/RegionColumns.tsx`(새 파일): `InterestRegionSheet`의 두 칸(왼쪽 시·도 탭, 오른쪽 시·군·구 줄)을 떼어 낸 부품. 모양·스타일은 지금 그대로 옮긴다.
- `frontend/src/components/InterestRegionSheet.tsx`: 두 칸을 `RegionColumns`로 바꾼다. 여러 곳 고르기·「전체」·「전국」·적용 버튼 등 동작은 그대로 둔다.
- `frontend/src/components/form/RegionSelectScreen.tsx`(새 파일): 하나만 고르는 지역 선택 전체 화면.
  - 관심 지역 화면과 같은 틀이다(닫기 X, 제목 「지역 선택」, 검색, `RegionColumns`).
  - 오른쪽에는 가장 작은 단위 시·군·구만 보인다. 일반구가 있는 시는 「수원시 장안구」처럼 구로 고른다. 지금 `RegionField`와 같다.
  - 누르면 바로 고르고 닫힌다. 「전체」·「전국」·적용 버튼은 없다.
  - 처음에는 고른 값의 시·도가 열려 있고, 그 시·군·구가 표시돼 있다.
- `frontend/src/components/form/regionChoices.ts`(새 파일): 위 화면의 목록을 만드는 순수 함수.
  - 시·도별 가장 작은 단위 시·군·구 목록(가나다순).
  - 검색어로 거른 목록.
  - 지금 `RegionField`의 `listDistricts`를 옮긴다.
- `frontend/src/components/form/regionChoices.test.ts`(새 파일): 위 함수의 단위 테스트.
  - 경기에는 「수원시 장안구」가 있고 「수원시」는 없다.
  - 서울은 25개다.
  - 「장안」으로 찾으면 수원시 장안구가 나온다.
- `frontend/src/components/form/RegionField.tsx`:
  - `BottomSheet`와 세로 `OptionRow` 목록을 `RegionSelectScreen`으로 바꾼다.
  - 시·도·시·군·구 선택칸 두 개는 그대로다. 어느 칸을 눌러도 같은 화면이 열린다.
  - 저장하는 코드(5자리)와 `onChange` 계약은 그대로 둔다.
- `frontend/src/features/commute/components/PlaceAddSheet.tsx`:
  - 검색 결과를 위에서 4개까지만 그린다.
- `frontend/src/components/form/RegionPicker.tsx`(새 파일): 검색 + `RegionColumns`. 하나만 고른다. `RegionSelectScreen`과 추가 질문 시트가 같이 쓴다. 시트 안에서는 두 칸 높이를 고정한다(`sizes.regionPickerListHeight` 332, 7줄).
- `frontend/src/features/additionalQuestions/components/QuestionFields.tsx`: 지역 질문은 `RegionField` 대신 `RegionPicker`를 시트 안에 바로 놓는다.
- `frontend/src/features/additionalQuestions/components/QuestionSheetLayout.tsx`, `labels.ts`:
  - 「프로필에 저장」 배지와 `getSaveBadge`를 지운다.
  - 머리말은 순서만 남긴다(`getSheetEyebrow`). 한 질문이면 머리말이 없다.
  - 「확인할 때 사용해요.」로 끝나는 서버 기본 이유 문구는 보이지 않는다(`getVisibleReason`).
- `frontend/src/features/additionalQuestions/labels.test.ts`(새 파일): 위 두 함수의 단위 테스트.
- `frontend/src/components/form/AmountBoxField.tsx`(새 파일): 상자형 금액 칸. `FieldBox` + 「원」 + 아래 만 원 환산.
- `frontend/src/features/additionalQuestions/components/QuestionFields.tsx`: 금액 질문은 `AmountField`(밑줄형) 대신 `AmountBoxField`를 쓴다.
- `frontend/src/theme/spacing.ts`: `regionPickerListHeight` 추가.
- `frontend/src/components/README.md`: `RegionField` 설명을 「누르면 지역 선택 전체 화면」으로 고친다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `npm test -- regionChoices`
- frontend 검사 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 지역 화면 → 웹 목업 360×800, 공고 상세 추가 질문 「근무지」에서 확인한다.
  - 전체 화면으로 열린다.
  - 경기 → 수원시 장안구를 누르면 닫히고, 선택칸에 「경기도」·「수원시 장안구」가 보인다.
  - 「장안」 검색으로도 고를 수 있다.
  - 저장한 값이 그대로다.
- 관심 지역 화면 → 홈에서 열어 이전과 같은지 본다(여러 곳 고르기·전체·적용).
- 장소 시트 → 웹 목업 360×800, 출퇴근 장소 추가에서 검색해 확인한다. 결과는 4개까지 보이고 시트 안 스크롤이 없다.
  - 목업 결과가 4개 미만이면 결과가 적을 때도 화면이 괜찮은지만 본다.
- 안드로이드 폰 → 로컬 APK로 두 시트를 본다. 설치 전에 묻는다.

## 하지 않을 것

- 백엔드 장소 검색 결과 수(`KakaoLocalClient` `RESULT_SIZE` 10)는 바꾸지 않는다. 화면에서만 4개로 자른다.
- 장소 추가 시트의 `ScrollView`는 키보드가 올라왔을 때를 위해 그대로 둔다. 키보드가 없을 때 넘치지 않게만 한다.
- 다른 시트(주택형 찜·유형 고르기·근거·선택 시트 등)의 넘침은 이 티켓에서 고치지 않는다.
- 관심 지역 화면의 동작·모양은 바꾸지 않는다(두 칸을 부품으로 떼어 내기만 한다).
- 온보딩·내 정보의 시·도·시·군·구 선택칸 두 개를 하나로 합치지 않는다.
- 온보딩·내 정보의 금액 칸(밑줄형 `AmountField`)은 바꾸지 않는다.
- 서버의 이유 문구(`{판정 조건}을 확인할 때 사용해요.`)는 바꾸지 않는다.

## 열린 질문

- 없음. 참고로 세종은 아래 시·군·구가 없어 지금도 시·군·구 칸에 고를 것이 없다. 이 동작은 그대로 둔다.
