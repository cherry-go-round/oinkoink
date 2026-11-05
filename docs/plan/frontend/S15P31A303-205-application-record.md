# S15P31A303-205 — 신청 기록 등록 화면

## 티켓·완료 기준

- 티켓: [S15P31A303-205](https://ssafy.atlassian.net/browse/S15P31A303-205) (진행 중)
- 브랜치: `feat/S15P31A303-205-application-record`
- 디자인: Figma 「06 최종 Wireframes」
  - [신청 기록 등록 모음 (07-3·07-4) · 기본 흐름](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=971-1496)
  - [10/27 수정 (147) · 02 진입 / 중복 안내](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=971-1607)
  - [07-3 ② 신청 항목 선택 · 분기](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=1016-2461)
- 계약: [FE-BE API 명세](../../api/notice-analysis-api.md) B8~B11, 「Reference · 신청 기록 등록 코드」
- 완료 기준:
  - [ ] 공고 검색부터 확인·등록까지 화면 흐름이 동작한다.
  - [ ] 연결된 공고에서 진입하면 해당 공고를 유지한 채 등록을 진행한다.
  - [ ] 신청 항목·현재 상태를 선택하거나 허용된 경우 건너뛸 수 있다.
  - [ ] 직접 입력 변형으로도 등록 화면을 완료할 수 있다.
  - [ ] 건너뛴 값에 임의 기본값을 넣지 않는다(「모름」과 「미입력」을 구분해 보인다).
  - [ ] 진행 중 신청이 있으면 ④에 중복신청 안내를 보인다.
  - [ ] 같은 공고·같은 신청 구분의 기록이 있으면 ④에서 확인을 보이고, 막지 않는다(mock).

## 왜 필요한가

신청 기록은 신청 관리의 시작점인데 등록 화면이 없다. BE 등록 API(B10·B11, -310)가 나오기 전에 화면과 상태를 먼저 만들어 -207에서 호출만 연결하게 하고, 그 과정에서 등록 요청의 모양을 일찍 확정한다.

## 정한 것

- 화면·상태만 만든다. B8·B9·B10·B11과 진행 중 기록 조회(B2)는 저장소의 mock 경로표로 응답한다. 실서버 호출 확인은 -207에서 한다.
- 등록 흐름은 라우트 하나 안에서 단계 상태로 넘긴다. 중간 저장이 없고(명세) 값을 「등록하기」 때 한 번에 보내므로, 단계 사이 값을 한 곳에 둔다.
- 하단 탭 없는 탭 밖 화면으로 연다(공고 검색과 같음).
- 칸 구성은 Figma 분기 중 명세가 받는 칸만 쓴다: 신청자 유형 → 공급구분 → 선정순위. 주택형·주택군은 1차에서 받지 않는다(명세).
- ③ 종료는 FE 안에서 `종료 사유`로 들고 있고, `status: CLOSED` 타입은 만들지 않는다. 문서는 `CLOSED`, -375 구현은 `is_completed`로 달라서 요청 변환은 -310 계약이 정해진 뒤 -207에서 한다.
- 「등록하기」 뒤에는 `/applications`로 간다. 원래 목적지 07-6(-208)이 아직 없기 때문이다. mock이라 기록은 남지 않는다.
- 진입(사용자 확인): 신청 관리 탭 플레이스홀더에 임시 등록 버튼을 두고 -206에서 교체한다. 공고 고정 진입은 `noticeId` 값을 붙인 주소로 확인한다. 공고 상세 「+ 신청 기록」 버튼은 만들지 않는다.
- 칸 이름(사용자 확인): 용어사전대로 「신청자 유형」을 쓴다.
- 같은 내용 재등록 확인(사용자 확인): 화면을 보기 위해 mock으로 넣는다. ④ 「등록하기」 전에 같은 공고·같은 신청 구분의 기록이 있으면 Figma 147의 안내를 보이고, 막지 않고 「그래도 추가」로 진행한다. 비교 대상 기록은 mock이다. 실제 B2 응답으로 비교하는 것은 -207에서 맞춘다.

## 할 일 — 파일 단위

- `frontend/src/app/applications/new.tsx`(새 파일): 등록 라우트. `noticeId` 값이 있으면 공고 고정 진입이다.
- `frontend/src/app/_layout.tsx`: 로그인한 Stack에 `applications/new`를 등록한다.
- `frontend/src/app/(tabs)/applications/index.tsx`: 임시 등록 버튼(-206에서 교체).
- `frontend/src/features/applicationRecord/`(새 폴더)
  - `types.ts`: B8·B9 응답, 등록 입력값(칸별 `ANSWERED`·`UNKNOWN`·`NOT_PROVIDED`, 값의 출처 `basis`), 직접 입력값.
  - `labels.ts`: 신청자 유형·공급구분·상태·종료 사유 표기, 선정순위 표기(같은 순위가 여럿이면 `itemCode` 표기를 붙임).
  - `flow.ts`: 순수 함수. 보일 칸(`inputMode`), 앞 칸에 따른 뒤 칸 선택지, 선택지 1개 자동 선택, 단계 수(② 건너뛰면 1/3~3/3), `statusFlow`별 ③ 선택지, 「다음」 가능 여부, 공고 링크 형식 확인.
  - `api.ts`·`queryKeys.ts`: `searchApplicationNotices`(B8), `getApplicationForm`(B9), 등록 함수(B10·B11), 진행 중 기록 수 조회(B2).
  - `mocks.ts`: 검색 결과·0건·기록함·조회 실패, 칸 분기(선택지 여럿·추천 있음·모두 `HIDDEN`), `statusFlow` 3종.
  - `hooks/useApplicationRecordFlow.ts`: 단계 이동과 입력값. 뒤로 가기는 이전 단계로 가고 값은 유지한다.
  - `screens/ApplicationRecordScreen.tsx`: 상단 바 「신청 기록 · n/4」와 단계별 화면 전환.
  - `components/`: `NoticeSearchStep`(①, 선택됨·0건·기록함·실패), `RecordItemStep`(②, 드롭다운과 선택 시트, 마지막 줄 「기억나지 않아요」), `CurrentStatusStep`(③, 종료 묶음과 「잘 모르겠어요」), `RecordConfirmStep`(④, 「모름」·「미입력」 표시, 중복 안내), `ManualNoticeStep`·`ManualConfirmStep`(직접 입력 1/2·2/2), `NoticeSummaryCard`(②·④ 공고 카드).
- `frontend/src/api/mocks/index.ts`: 위 경로를 mock 경로표에 더한다.
- 재사용: `TopBar`, `Button`, `ChoiceRow`, `SearchField`, `SheetModal`, `ErrorState`. 공용 컴포넌트는 바꾸지 않는 것을 기본으로 한다.
- `flow.test.ts`, `labels.test.ts`, `mocks.test.ts`(필요한 만큼): 아래 검증의 순수 규칙.

## 검증 — 단계 → 확인 방법

- 칸 규칙 → `flow.test.ts`: `HIDDEN`, 추천 채움과 `basis`, 앞 칸을 바꾸면 뒤 칸이 비워짐, 선택지 1개 자동 선택, 세 칸 모두 `HIDDEN`이면 ② 건너뜀.
- 건너뛰기 → 「기억나지 않아요」는 `UNKNOWN`으로 「모름」, 답하지 않은 칸은 `NOT_PROVIDED`로 「미입력」이 되고 다른 값으로 채워지지 않는다(테스트).
- 재등록 확인 → 같은 공고·같은 신청 구분이면 안내가 보이고 다른 구분이면 안 보인다(테스트), 「그래도 추가」로 등록이 끝난다(웹 미리보기).
- ③ 선택지 → `statusFlow` 3종과 `null`·직접 입력의 선택지가 명세 고정 표와 같다(테스트).
- 화면 흐름 → 웹 미리보기(mock)에서 ①→②→③→④→등록, ②를 건너뛰는 공고, 공고 고정 진입, 직접 입력 1/2→2/2→등록, 검색 0건·기록함·조회 실패, 뒤로 가기 값 유지를 확인하고 Figma와 비교한다.
- 공통 검사 → `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm test`, `npm run format:check`.

실기기와 실서버 확인은 이번 범위가 아니다. 안 한 것은 결과 문서에 그대로 적는다.

## 하지 않을 것

- 실서버 연동과 등록 저장(-207, BE -310), 오류 코드별 처리(400·404·409).
- 신청 목록·빈 상태(-206), 07-6 신청 상세(-208), 입력 내용 수정 화면(「07-3 ② 입력 내용 수정」·「직접 입력 수정」, B12·B13).
- 07-4 전체 이력 없음·모름, 주택형·주택군 칸, 중간 저장.
- 저장 전 실제 중복신청 검토(-188과 함께 추가한다고 명세에 있음). ④는 고정 문구만 보인다.
- `docs/api` 수정. 다른 점은 결과 문서에 남기고 필요하면 따로 정한다.

## 열린 질문

없음
