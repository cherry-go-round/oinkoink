# S15P31A303-205 — 신청 기록 등록 화면

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-205
- 브랜치: `feat/S15P31A303-205-application-record`
- 계획서: [S15P31A303-205-application-record.md](../../plan/frontend/S15P31A303-205-application-record.md)
- 한 줄 요약: 07-3 ①~④와 직접 입력 1/2·2/2 화면을 mock으로 만들었다. 공고 고정 진입, ② 칸 분기, 모름·미입력 구분, ④ 중복 안내, 같은 내용 재등록 확인까지 동작한다. 실서버 연동은 -207이다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `frontend/src/app/applications/new.tsx` | 등록 라우트(새 파일). `noticeId`를 붙이면 공고 고정 진입 |
| `frontend/src/app/_layout.tsx` | 로그인한 Stack에 `applications/new` 등록 |
| `frontend/src/app/(tabs)/applications/index.tsx` | 임시 등록 버튼. -206에서 교체 |
| `frontend/src/features/applicationRecord/flow.ts` | 칸 표시·자동 선택·단계 수·③ 선택지·링크 형식·재등록 판단 규칙 |
| `.../applicationRecord/labels.ts` | 코드 → 화면 문구 |
| `.../applicationRecord/hooks/useApplicationRecordFlow.ts` | 단계 이동, 입력값, 등록 호출 |
| `.../applicationRecord/screens/ApplicationRecordScreen.tsx` | 상단 바와 단계별 화면 전환, Android 뒤로 가기 |
| `.../applicationRecord/components/` | `NoticeSearchStep`, `RecordItemStep`, `CurrentStatusStep`, `RecordConfirmStep`, `ManualNoticeSteps`, `ChoiceSheet`, `RecordCards`, `StepLayout` |
| `.../applicationRecord/api.ts`·`queryKeys.ts`·`types.ts` | B2·B8~B11 호출과 타입 |
| `.../applicationRecord/mocks.ts`, `frontend/src/api/mocks/index.ts` | mock 응답과 경로표 |
| `frontend/src/features/announcements/receipt.ts` | `getRegionLine`이 `region`만 있는 값도 받게 타입을 넓힘. 동작은 같음 |
| `.../applicationRecord/flow.test.ts` | 규칙 테스트 21건 |

mock은 검색어로 화면을 고른다.

| 검색어 | 보이는 것 |
| --- | --- |
| 제주 | 신청자 유형 추천, 공급구분 숨김, 같은 순위 여럿 |
| 서울 | 세 칸 모두 선택, 기록함, 「청년 · 일반공급」이면 재등록 확인 |
| 경기 | ② 건너뜀(1/3~3/3), 물색형 |
| 대구 | 공고 취소, 지역·공고일 없음, `statusFlow: null` |
| 실패 | 조회 실패 |
| 그 밖 | 결과 0건 |

## 3. 코드

- **단계는 라우트 하나 안의 상태다.** 명세상 중간 저장이 없고 값을 「등록하기」 때 한 번에 보내서, 값을 훅 한 곳에 둔다. 검색어도 여기에 둬서 ①로 돌아와도 결과가 남는다.
- **② 첫 값은 파생값이다.** 회원이 바꾸기 전에는 B9 응답으로 계산하고, 바꾸면 그 값을 쓴다. ②를 건너뛰는 공고도 ② 자리에 ③을 보이는 계산으로 처리해서 효과(effect)로 상태를 맞추지 않는다.
- **모름과 미입력을 나눴다.** 「기억나지 않아요」는 `UNKNOWN`이고, 앞 칸을 몰라서 고를 수 없는 선정순위는 `NOT_PROVIDED`로 남는다. 어느 쪽도 값으로 채우지 않는다.
- **③ 종료는 `RecordStatusChoice`로 들고 있다.** `CLOSED` 타입을 만들지 않았다. 문서(`CLOSED`)와 -375 구현(`is_completed`)이 달라서, B10·B11 요청 변환은 -310 계약이 정해진 뒤 -207에서 한다. 그때까지 등록 함수의 본문은 화면 내부 값이다(`api.ts`의 TODO).
- **재등록 확인은 B2 응답 모양으로 비교한다.** 같은 `noticeId`·`applicantType`·`supplyClass`면 카드를 보이고, 「추가」를 눌러야 「등록하기」가 켜진다. 막지는 않는다.
- **`SelectField`는 `disabled`를 쓰지 않는다.** 웹 미리보기에서 `disabled`였던 칸이 풀린 뒤에도 눌리지 않아서, 누름 처리를 빼는 방식으로 바꿨다. 원인은 끝까지 밝히지 못했다.

Figma·명세와 다르게 둔 것:

| 항목 | Figma·명세 | 구현 | 이유 |
| --- | --- | --- | --- |
| ③ 첫 화면 | 「신청 완료」가 선택됨 | 아무것도 고르지 않음 | 티켓의 「임의 기본값 금지」 |
| 칸 이름 | 신청유형 | 신청자 유형 | 사용자 확인(용어사전) |
| 공고 카드 지역 | 제주시 | 제주 제주시 | 공고 카드의 `getRegionLine` 재사용 |
| 공고 카드 순서 | 명세는 기관·공고일·지역 | 기관·지역·공고일 | Figma ①·②·④ 기준 |
| 재등록 카드 | 「기존 기록 보기 / 추가」 글자 | 버튼 두 개 | 눌러서 확인할 수 있게 |
| 「10.25 등록」 | 등록일 | `statusRecordedAt` | B2에 등록일이 없음. 실제 값은 -207에서 확인 필요 |
| 빈 결과 문구 | 「결과 없음」 자리 | 「검색 결과가 없어요.」 | 명세에 `검토 필요: 화면 없음` |

## 4. 검증 결과

`frontend/`에서 실행했다.

| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm test` | 23개 묶음, 347건 통과 |
| `npm run format:check` | 통과 |

웹 미리보기(mock, 375×812)에서 확인했다.

- ①→②→③→④→등록(서울): 앞 칸에 따라 뒤 칸이 풀리고, 재등록 카드에서 「추가」 전에는 「등록하기」가 꺼져 있고, 등록 뒤 `/applications`로 갔다.
- ②를 건너뛰는 공고(경기): 2/3·3/3, 물색형 선택지.
- 공고 고정 진입(`?noticeId=mock-record-jeju`): 1/3에서 시작.
- 모름 표시(제주): 선정순위 「모름」, 현재 상태 「현재 상태 모름」.
- 검색 결과 0건·조회 실패·기록함·공고 취소.
- 직접 입력: 잘못된 링크 안내, 1/2→2/2→등록, 링크 「미입력」.
- 뒤로 가기: 단계가 돌아가고 검색어와 결과가 남는다.

일부 분기는 화면을 직접 누르지 않고 DOM 클릭으로 돌렸다. 콘솔 오류는 없었고, 경고는 웹의 `useNativeDriver` 대체 안내뿐이었다.

실행하지 않은 것:

- 실기기(Android) 확인. 하드웨어 뒤로 가기와 키보드 동작은 코드만 넣었고 돌려 보지 않았다.
- 실서버 호출. mock 모드만 확인했다.

## 5. 남은 것·위험

- 완료 기준은 화면 범위에서 모두 충족했다. 실제 저장은 -207·-310 몫이다.
- 실 API 모드(`EXPO_PUBLIC_USE_MOCK=false`)에서 B8·B9는 서버를 부르지만 확인하지 않았고, 등록은 서버에 API가 없어 실패한다.
- -207에서 할 일: B10·B11 요청 변환, 오류 코드별 처리(400·404·409), 없는 공고(404)일 때 ①로 돌아가기, 검색 20건 넘는 결과 이어 불러오기, 재등록 비교를 실제 B2로 맞추기(지금은 진행 중 기록만 본다).
- 「기존 기록 보기」와 등록 뒤 이동은 07-6(-208)이 없어 `/applications`로 간다.
- 공고 상세 「+ 신청 기록」 버튼은 없다. 임시 버튼은 -206에서 교체한다.
- 머지 전 상태다.
