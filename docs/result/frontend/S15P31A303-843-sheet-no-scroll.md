# S15P31A303-843 — 지역 고르기·장소 추가 바텀시트가 세로 800 폰에서 스크롤되지 않게 바꾸기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-843
- 브랜치: `feat/S15P31A303-843-sheet-no-scroll`
- 계획서: [S15P31A303-843-sheet-no-scroll.md](../../plan/frontend/S15P31A303-843-sheet-no-scroll.md)
- 한 줄 요약:
  - 추가 질문 시트의 지역 질문은 시트 안에 관심 지역 선택과 같은 두 칸(검색 포함)을 바로 놓는다. 시트는 스크롤되지 않는다.
  - 온보딩·내 정보의 지역 칸(`RegionField`)은 같은 두 칸을 전체 화면으로 연다.
  - 추가 질문 시트를 다듬었다.
    - 「프로필에 저장」 배지, 머리말 쓰임새 문구, 서버 기본 이유 문구를 없앴다.
    - 금액 칸은 상자형이다.
  - 장소 추가 시트는 검색 결과를 4개만 보인다.

## 2. 구조

- 지역 고르기
  - `frontend/src/components/RegionColumns.tsx`(새 파일): 두 칸(왼쪽 시·도 탭, 오른쪽 시·군·구 줄)이다. `InterestRegionSheet`에 있던 것을 떼어 냈다.
  - `frontend/src/components/InterestRegionSheet.tsx`: 두 칸을 `RegionColumns`로 바꿨다. 동작은 그대로다.
  - `frontend/src/components/form/RegionPicker.tsx`(새 파일): 검색 + `RegionColumns`로 시·군·구 하나를 고른다. 높이를 주면 바텀시트 안에, 주지 않으면 전체 화면에 놓인다.
  - `frontend/src/components/form/RegionSelectScreen.tsx`(새 파일): `RegionPicker`를 넣은 전체 화면이다.
  - `frontend/src/components/form/regionChoices.ts`(새 파일)·`regionChoices.test.ts`: 시·도 목록과 시·도별 가장 작은 단위 시·군·구 목록을 만든다. 검색·코드 찾기도 하며, 단위 테스트가 있다.
  - `frontend/src/components/form/RegionField.tsx`: `BottomSheet` 세로 목록 대신 `RegionSelectScreen`을 연다.
  - `frontend/src/theme/spacing.ts`: 시트 안 두 칸 높이 `regionPickerListHeight`(332)를 더했다.
- 추가 질문 시트
  - `frontend/src/features/additionalQuestions/components/QuestionFields.tsx`:
    - 지역 질문은 `RegionField` 대신 `RegionPicker`를 바로 놓는다.
    - 금액 질문은 `AmountField` 대신 `AmountBoxField`를 쓴다.
  - `frontend/src/components/form/AmountBoxField.tsx`(새 파일): 상자형 금액 칸이다.
  - `frontend/src/features/additionalQuestions/components/QuestionSheetLayout.tsx`: 배지를 뺐다. 머리말이 없으면 그리지 않고, 기본 이유 문구도 그리지 않는다.
  - `frontend/src/features/additionalQuestions/labels.ts`:
    - `getSaveBadge`와 배지 문구 표를 지웠다.
    - `getSheetEyebrow`는 순서만 돌려준다.
    - `getVisibleReason`을 더했다.
  - `frontend/src/features/additionalQuestions/labels.test.ts`(새 파일): 위 두 함수의 테스트다.
  - `AdditionalQuestionSheet.tsx`·`HouseholdMemberQuestion.tsx`·`PeriodQuestion.tsx`: 머리말 타입을 `string | null`로 바꿨다.
- 장소 추가: `frontend/src/features/commute/components/PlaceAddSheet.tsx`에서 검색 결과를 4개로 잘랐다.
- `frontend/src/components/README.md`: 위 변경에 맞춰 설명을 고쳤다.

## 3. 코드

### 지역 고르기

- 바텀시트는 스크롤되지 않아야 한다(11/16 결정). 한 줄에 하나씩인 세로 목록은 시·도 17개만으로 시트 최대 높이(640px)를 넘었다.
- 처음에는 4열 칩 시안(Figma `2911:738`)으로 정했다. 그 뒤 사용자 결정으로 이미 있는 관심 지역 선택(Figma `2012:1301`)의 두 칸을 다시 쓰기로 바꿨다.
- 두 칸은 `RegionColumns` 하나로 두고 관심 지역 화면과 같이 쓴다.
  - 관심 지역은 여러 곳을 고르고 「전체」·「전국」·적용 버튼이 있다.
  - 지역 고르기는 하나만 고르므로 검색까지 묶은 `RegionPicker`를 따로 둔다.
- 오른쪽에는 지금과 같이 가장 작은 단위 시·군·구만 보인다. 일반구가 있는 시는 「수원시 장안구」처럼 고른다. 저장 코드(5자리)와 `onChange` 계약은 바꾸지 않았다.
- 추가 질문 시트: 선택칸을 누르면 시트 위에 또 다른 화면이 열려 번거로웠다. 그래서 시트 안에 검색과 두 칸을 바로 놓았다(11/16 사용자 결정).
  - 두 칸 높이는 332px(7줄)로 고정했다. 시트 몸통은 스크롤되지 않고 두 칸만 안에서 스크롤된다.
  - 안드로이드에서 바깥 `ScrollView` 안의 두 칸이 스크롤되도록 `nestedScrollEnabled`를 켰다.
  - 누르면 ✓만 붙고, 저장은 「저장하기」로 한다.
- 온보딩·내 정보: 화면에 놓인 칸이라 선택칸 두 개(시·도, 시·군·구)는 그대로 둔다.
  - 어느 칸을 눌러도 같은 두 칸이 전체 화면으로 열리고, 누르면 고른 뒤 닫힌다.
  - 시·도 칸은 이제 고른 시·군·구에서 정해진다.

### 추가 질문 시트 문구·금액 칸

- 아래 문구는 사용자 결정(11/16)으로 뺐다. 질문은 모두 판정에 쓰이므로 덧붙일 필요가 없다.
  - 「프로필에 저장」 배지(대상이 있으면 「배우자 · 이 공고만」 등)
  - 머리말의 「판정에 필요한 정보」·「순위 계산에 필요한 정보」 등
- 머리말은 여러 질문을 이어 물을 때 「4 / 10」만 보인다. 한 질문이면 머리말이 없다.
- 이유 문구 처리
  - 서버 기본 문구 「{판정 조건}을 확인할 때 사용해요.」는 화면에서 숨긴다(「확인할 때 사용해요.」로 끝나면 숨김). 서버 문구는 바꾸지 않았다.
  - 「두 분이면 합쳐서 적어 주세요.」처럼 답하는 방법을 알려 주는 문구는 남는다.
- 금액(소득) 칸은 한 시트 안에서 혼자 밑줄형이라 모양이 달랐다. Figma 시안 `2915:5216`(05 공고 상세)을 사용자가 확정해 상자형 `AmountBoxField`로 바꿨다.
  - 날짜·횟수 칸과 같은 `FieldBox`에 「원」을 붙였다.
  - 상자 아래 오른쪽에 만 원 환산(`formatManWon`, 예: 300만원)을 보인다.
  - 온보딩 금액 칸(밑줄형 `AmountField`)은 그대로다.

### 장소 추가

- 서버(`KakaoLocalClient` `RESULT_SIZE` 10)는 그대로 두고 화면에서만 위 4개(카카오 정확도 순)를 그린다.
- 시안(`2911:2312`)에는 결과 아래 안내 한 줄이 있었지만 사용자 결정으로 넣지 않았다(11/16).
- 키보드가 올라왔을 때를 위해 시트 안 `ScrollView`는 남겼다.

## 4. 검증 결과

마지막 변경(상자형 금액 칸) 뒤에 실행한 결과:

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 110개 묶음, 1224건 모두 통과 |
| 웹 목업 360×800, 추가 질문 7번 「함께 거주하는 부모님의 월평균 소득」 | 머리말은 「7 / 10」뿐이다. 이유 문구는 「두 분이면 합쳐서 적어 주세요.」만 보인다. 금액 칸은 상자형이다. 3000000을 치면 「3,000,000」 원과 아래 「300만원」이 보인다 |

그 전에 실행한 화면 확인:

| 확인 방법 | 결과 |
| --- | --- |
| 웹 목업 360×800, 추가 질문 3번 「근무지」 | 선택칸 없이 시트 안에 검색과 두 칸이 바로 보인다. 시트 높이는 602px(최대 680px)다. 시트 몸통은 스크롤되지 않고, 두 칸(각 332px)만 안에서 스크롤된다. 배지가 없다. 경기 → 수원시 장안구를 누르면 ✓가 붙고 「저장하기」가 켜진다 |
| 웹 목업 375×812, 지역 선택 전체 화면(`RegionField`가 여는 화면, 그때는 추가 질문 시트에서 열어 봄) | 경기를 누르면 47개가 보인다. 「수원시 장안구」는 있고 「수원시」는 없다. 누르면 닫히고 선택칸이 「경기도」·「수원시 장안구」가 된다. 다시 열면 경기가 펼쳐져 있고 ✓가 있다. 「장안」 검색 결과는 「경기 수원시 장안구」 하나다 |
| 웹 목업, 홈 관심 지역 화면 | 시·도 탭(전국·서울…)이 보인다. 서울에는 「서울 전체」와 구 25개가 있다. 둘을 고르면 「2곳 적용하기」가 된다. 이전과 같다(적용하지 않고 닫음) |
| 웹 목업, 주택 상세 장소 추가 「서울」 검색 | 결과 3개, 시트 높이 612px, 시트 안 스크롤 없음. 이 확인은 안내 한 줄이 있을 때 했다. 그 뒤 안내 한 줄만 지웠고, 시트가 더 낮아질 뿐이라 다시 보지 않았다 |

- 생략·실행 불가 항목과 이유:
  - 목업 장소 검색은 결과가 최대 3개라, 4개로 자르는 것은 웹에서 보지 못했다. 실서버 APK로 폰에서 확인해야 한다.
  - 안드로이드 폰 확인은 아직 하지 않았다(폰 연결 안 됨). 특히 시트 안 두 칸의 스크롤(`nestedScrollEnabled`)은 폰에서 봐야 한다.
  - 온보딩·내 정보에서 지역 칸을 직접 열어 보지는 않았다. 같은 `RegionSelectScreen`을 추가 질문 시트에서 열어 확인했다.
  - 웹 스크린샷이 확대돼 찍힐 때가 있어, 일부 화면 확인은 DOM으로 했다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`(1cfc1de3, -844 머지까지)으로 rebase했다. 충돌은 없었다. rebase 뒤 `npm ci`를 하고 lint·format:check·typecheck·test를 다시 돌려 모두 통과했다(111개 묶음, 1234건).

## 5. 남은 것·위험

- 미충족 완료 기준: 「안드로이드 폰에서 확인」(장소 결과 4개 자르기, 시트 안 두 칸 스크롤 포함)
- 남은 작업·위험:
  - 세종은 아래 시·군·구가 없어 오른쪽 칸에 「고를 시·군·구가 없어요」가 보인다. 이전에도 고를 것이 없었고, 이번에 바꾸지 않았다.
  - 이유 문구 숨김은 서버 문구 끝(「확인할 때 사용해요.」)에 기대는 화면 규칙이다. 서버 문구가 바뀌면 다시 보여질 수 있다.
  - 내 정보 수정 화면의 금액 칸은 여전히 밑줄형이다(이번 범위 밖).
  - Figma 02 온보딩 `2911:738`(4열 칩 시안)은 쓰지 않게 됐다.
- 전달 상태: 미커밋·미push·미머지
