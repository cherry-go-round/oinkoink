# S15P31A303-727 결과 — 공고 상세 화면 컴포넌트 나누기

- 티켓: [S15P31A303-727](https://ssafy.atlassian.net/browse/S15P31A303-727)
- 브랜치: `refactor/S15P31A303-727-split-notice-detail-screen`
- 계획서: [S15P31A303-727-split-notice-detail-screen.md](../../plan/frontend/S15P31A303-727-split-notice-detail-screen.md)
- 요약: `AnnouncementDetailScreen.tsx`의 상태·핸들러를 일별 훅 5개로, 큰 JSX 덩어리를 하위 컴포넌트 3개로 나눴다. 화면은 843줄 → 503줄, 컴포넌트 안 hook 호출은 26회 → 17회다. 데이터 훅과 화면 동작은 바꾸지 않았다.

## 구조

`frontend/src/features/announcementDetail/` 아래:

| 파일 | 맡은 일 | 다른 기능 |
| --- | --- | --- |
| `hooks/useDetailToast.ts` | 토스트 문구 5종과 우선순위, `hideToast` | — |
| `hooks/useNoticeEvidenceSheet.tsx` | 근거 시트 상태, 원문 뷰어 갔다 오면 다시 보이기, 시트 JSX | `evidence` |
| `hooks/useNoticeMultipleApplication.tsx` | 중복신청 안내 조회와 안내 줄 JSX, 줄 근거 → 근거 시트 | `multipleApplication` |
| `hooks/useNoticeQuestions.tsx` | 남은 질문·보는 유형 질문, 줄의 [입력하기], 입구 카드·시트·mock 묶음 칩 JSX | `additionalQuestions` |
| `hooks/useSectionScroll.ts` | 탭·구역 이동, 고정 탭·고정 유형 바, 위치 상수 | — |
| `components/DetailTopBar.tsx` | 뒤로 가기·공유 버튼 | — |
| `components/DetailBottomBar.tsx` | 공고 원문 보기·신청하러 가기 | — |
| `components/MyAnalysisSection.tsx` | 「내 분석」 판정 상태별 분기(불러오는 중·실패·JUDGED·그 밖) | — |

화면(`screens/AnnouncementDetailScreen.tsx`)에 남은 것: 데이터 훅 호출(순서 그대로), 이동·외부 열기 핸들러, 주택·일정·공고 정보 구역의 3갈래 표시, mock 칩, 신청 유형 시트, 조건 없음 확인 창, 고정 탭, 조립.

## 코드

- **데이터 훅은 화면에서 그대로 부른다.** `useAnnouncementDetail`·`useConditions` 등은 하위 컴포넌트로 옮기지 않았다. 옮기면 공고 요약을 받은 뒤에야 요청이 시작되기 때문이다. 다시 부르기·주기적 다시 부르기·무효화는 이 훅들 안에 있고, 손대지 않았다.
- **다른 기능과 이어지는 부분은 훅 하나가 JSX까지 돌려준다.** `multipleApplication/evidence.tsx`의 `useMultipleApplicationEvidenceSheet`(시트를 `sheet`로 돌려줌)와 같은 모양이다. 그래서 `evidence`·`multipleApplication`·`additionalQuestions` import가 각각 한 파일에만 있다(화면에는 `evidence/api`의 `isFileNotFound` 하나가 첨부 열기 오류 문구용으로 남는다).
- **옮긴 코드는 그대로 옮겼다.** 함수 본문·주석·의존 배열(`hideToast`의 `[hideDetailToast]`, 근거 시트의 `useFocusEffect` 빈 배열)을 바꾸지 않았다. 새 `useMemo`/`useCallback`은 없다. 훅 호출 위치는 바뀌었지만 매 렌더 같은 순서로 불려 React 규칙상 같다. `useNoticeLines`는 원래처럼 `useNoticeInfo` 다음에 불린다.
- **`useSectionScroll` 결과는 화면에서 구조 분해로 받는다.** 객체째로 받으면 그 안의 `scrollRef` 때문에 React Compiler lint(`react-hooks/refs`)가 객체 전체를 ref로 보고 렌더 중 접근 오류를 낸다.
- 스타일은 쓰는 컴포넌트로 값 그대로 옮겼다. 구역 띠·탭 본문 여백 상수 3개는 스크롤 계산과 스타일이 함께 쓰므로 `useSectionScroll.ts`에서 내보낸다.
- 새 순수 함수는 없어 테스트를 더하지 않았다(위치 계산은 이미 `sectionScroll.ts`와 그 테스트에 있다).
- 계획서와 달라진 점: 추가 질문 입구 카드·시트·mock 묶음 칩도 `useNoticeQuestions`가 돌려주게 해 `additionalQuestions` import를 한 곳에 모았다(계획서에는 컴포넌트를 화면·`MyAnalysisSection`에 남긴다고 적었다).

## 검증 결과

`frontend/`에서 실행. 처음 6b7bf80b 기준으로 돌렸고, -720·-728·-675 머지 뒤 `origin/develop` 880b1ddc로 올려 다시 돌렸다.

| 명령 | 결과(880b1ddc) |
| --- | --- |
| `npm run lint -- --no-cache` | 통과(처음엔 `react-hooks/refs` 14건 → 구조 분해로 고친 뒤 0건) |
| `npm run typecheck` | 통과 |
| `npm run format:check` | 통과 |
| `npm test` | 통과(82 묶음, 920 테스트) |

로컬 웹(mock 모드, `npx expo start --web`, 폭 420×860)에서 확인했다. 아래 비교는 6b7bf80b 기준이고, 880b1ddc에서는 화면이 뜨고 판정 상태를 바꿀 수 있는지만 다시 봤다. 나누기 전 파일과 나눈 파일을 번갈아 띄워 같은 스크립트로 비교했고, 번들에 `useSectionScroll`이 있는지로 어느 쪽인지 확인했다.

확인한 것:

- **판정 상태 18개 전부**(mock 칩: 처음 방문·추가 질문 전체·내 유형 지정됨·소득 초과·순위 미확정·순위 없음·추첨만·순위 없이 가점·선착순·우선공급·기타 단계·감점·내 유형 없어짐·분석 중·정정 반영 중·요청 실패·공고 분석 실패·미지원·프로필 없음): 스크롤 영역의 글자 전체가 나누기 전과 18개 모두 같다(글자 수·해시 비교).
- **탭·구역 이동**: 판정 상태 4개(처음 방문·분석 중·미지원·추첨만)에서 탭 5번씩 누르고 휠로 움직였다. 스크롤 위치, 고정 탭 표시, 고정 유형 바 표시, 선택된 탭 색, 휠로 움직인 뒤 탭이 풀리는지가 24단계 중 21단계에서 나누기 전과 같다. 다른 3단계는 아래 「페이지를 연 직후 첫 탭 누름」이다.
- **신청 유형 변경**: 고정 유형 바의 「변경」 → 시트 → 「일반공급 · 청년」 고르기 → 카드·고정 바가 「예상 3순위」로 바뀐다.
- **추가 질문**: 입구 카드 → 질문 묶음 시트(1/10부터 이어 묻기). 순위 줄의 [입력하기] → 그 질문 하나만 열림 → 금액 저장 → 입구 카드 「정보 10개」→「9개」, 판정 「예상 3순위」→「2순위」로 바로 다시 받음.
- **근거 시트**: 중복신청 안내 「제한 내용 확인」 → 공고 근거(A8) 시트 → 「공고문에서 보기」로 원문 뷰어(`/documents/…?subjectType=DUPLICATE_RESTRICTION…`) 이동 → 뒤로 오면 시트가 다시 보임. 조건 줄(2순위 · 소득) 「공고문에서 보기」 → 판정 근거 시트.
- **중복신청 안내**: 안내 줄 2개 표시, 줄의 근거가 공고 상세의 근거 시트로 열림.
- **주택 상세 이동**: 주택 탭의 주택 카드 → `/announcements/…/houses/unit-guri-a1?trackId=track-general-youth&applicantType=YOUTH`(바꾼 유형이 실림).
- **공유 버튼**: 웹에서 「앱에서만 공유할 수 있어요.」 토스트.

확인하지 못한 것:

- **안드로이드 실기기**: 관성 스크롤 중 탭 누름(`handleTabPress`의 멈춘 뒤 다음 프레임 이동), 카카오톡 실제 공유. 코드는 그대로 옮겼다.
- **실서버 응답**: mock 모드만 봤다.
- 첨부 「내려받기」(A9 서명 주소로 새 탭 열기), 직접 확인 체크 저장 실패 토스트, 「공고 원문 보기」·「신청하러 가기」 버튼 누름(외부 링크). 핸들러는 화면에 그대로 있다.
- 웹 앱 복귀·주기적 다시 부르기: 데이터 훅을 고치지 않아 따로 보지 않았다.

참고 — **페이지를 연 직후 첫 탭 누름**: 페이지를 열고 몇 초 안에 탭을 누르면 스크롤하지 않는 경우가 나누기 전 파일에서 2번, 나눈 파일에서 1번 나왔다. 조금 뒤 다시 누르면 양쪽 다 이동한다. 이번 변경 전부터 있던 동작이다.

## 남은 것·위험

- 완료 기준 중 「실기기 또는 웹에서 확인」은 웹으로 확인했다. 안드로이드 관성 스크롤은 QA에서 실기기로 봐야 한다.
- 페이지를 연 직후 첫 탭 누름이 스크롤하지 않는 동작(위 참고)은 이 티켓 범위 밖이다. 필요하면 따로 본다.
- 전달 상태: 커밋·push·MR 전.
