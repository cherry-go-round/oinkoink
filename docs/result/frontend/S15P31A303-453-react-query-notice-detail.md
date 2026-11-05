# S15P31A303-453 — 공고 상세·근거 요청을 react-query로 옮기기(4·5단계)

## 1. 머리말

- 티켓: [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453) (진행 중)
- 브랜치: `refactor/S15P31A303-453-react-query-notice-detail` (develop `e2b6c2b`에서 분리, `dca37ff`로 rebase)
- 계획서: [S15P31A303-453 4·5단계 계획](../../plan/frontend/S15P31A303-453-react-query-notice-detail.md)
- 한 줄 요약
  - 공고 상세·주택 상세·근거의 요청과 신청 유형 저장 A6을 react-query로 옮겼고, `useKeyedRequest`를 지웠다.
  - 서버 데이터 요청은 이제 모두 react-query다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/api/queryState.ts` | 새 파일. `getRequestState`: 조회 결과 → 화면용 `{ data, error, reload }`(`RequestState`) |
| `frontend/src/api/queryState.test.ts` | 새 테스트. 받기 전·다시 받는 중·실패·실패 뒤 다시 부르는 중·다시 부르기 |
| `frontend/src/features/announcementDetail/queryKeys.ts` | 새 파일. `noticeDetailKeys`(요약·판정·조건·순위·선정 방식·공고 정보·일정·주택 목록·주택 상세·보증금 전환) |
| `frontend/src/features/evidence/queryKeys.ts` | 새 파일. `evidenceKeys`(근거 목록·원문 파일 접근) |
| `features/announcementDetail/hooks/` 7개 | `useKeyedRequest` → `useQuery` + `getRequestState`. 경로가 없으면 `enabled: false` |
| `features/announcementDetail/hooks/useDepositConversions.ts` | 새 파일. 주택 상세 화면 안의 보증금 전환 요청(A18)을 훅으로 뺌 |
| `features/announcementDetail/screens/HousingDetailScreen.tsx` | 위 훅을 씀. 표시 코드는 그대로 |
| `features/announcementDetail/hooks/useAnnouncementDetail.ts` | 요약·판정 `useQuery`, A6 `useMutation`(성공 시 `noticeKeys.all` 무효화). 돌려주는 값의 이름·뜻은 그대로 |
| `features/evidence/hooks/useEvidences.ts` | `useQuery` |
| `features/evidence/hooks/useFileAccess.ts` | `useQuery`. 앱 복귀 때 다시 받지 않고(`refetchOnWindowFocus: false`) 캐시를 남기지 않음(`gcTime: 0`) |
| `frontend/src/hooks/useKeyedRequest.ts` | 삭제 |
| `frontend/src/stores/README.md` | 「옮기는 중」 문구 정리. 화면별 다시 부르는 때, `getRequestState`, A6 무효화 예 |

## 3. 코드

- **화면용 상태(`getRequestState`)**
  - `data`: 실패하면 null이다. 앱 복귀 등으로 다시 받다 실패해도 이전 판정을 보이지 않는다(COM-04).
  - `error`: 다시 부르는 중이면 null이다. 「다시 시도」를 누르면 불러오는 중으로 보인다(지금과 같음).
  - 다시 받는 동안에는 받아 둔 값을 그대로 보인다.
- **보는 유형과 처음 1회 팝업(`useAnnouncementDetail`)**
  - 판정을 처음 받았을 때, 시나리오(mock)가 바뀌었을 때, `reloadAnalysis` 뒤에만 `defaultTrack`으로 정하고 팝업 여부를 정한다.
  - 앱 복귀로 뒤에서 다시 받으면 보던 유형을 그대로 둔다. 그 유형이 새 판정에 없을 때만 기본 유형으로 돌린다.
  - `reloadAnalysis`는 판정 캐시를 비우고(`resetQueries`) 다시 부른다. 지금처럼 받는 동안 판정이 비어 보인다. 비우기 전에 받아 둔 판정으로 유형을 정하지 않도록 「다시 부른 시각 이후에 받은 판정」만 쓴다(409 다시 고르기의 없어진 유형 이름이 엉뚱한 판정에 붙지 않게).
- **A6 저장 뒤 목록**: 명세 A6에 따르면 유형을 바꾸면 다시 판정해야 한다. 그래서 목록 카드의 판정 배지가 바뀔 수 있어 `noticeKeys.all`을 무효화한다(사용자 확인). 상세는 지금처럼 저장 뒤 판정을 다시 부르지 않는다.
- **원문 파일 접근 A9 예외**
  - 새 서명 URL을 받으면 보던 PDF를 처음부터 다시 그려서, 앱 복귀 때 다시 받지 않는다.
  - 뷰어를 닫으면 캐시를 바로 지워서, 다시 열 때 만료된 URL을 먼저 쓰지 않는다.
  - 만료 시 `reload`는 그대로다.
- **근거 목록 공유**: 근거 시트와 원문 뷰어가 같은 키(`evidenceKeys.list`)를 쓴다. 제목 등 화면용 값은 키에서 뺐다. 뷰어는 시트에서 받은 목록을 바로 보이고, 뷰어가 열릴 때 한 번 새로 받는다(`staleTime` 0).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 112개 통과(새 테스트 5개) |
| `grep -rn useKeyedRequest frontend/src` | 결과 없음 |
| mock 웹 · 공고 상세 「내 분석」 | 조건·순위·선정 과정 표시, 처음 1회 팝업 표시 |
| mock 웹 · 유형 바꾸기 | 일반공급 · 청년으로 바꾸면 조건(모든 조건 충족)·순위(예상 3순위)·가점이 그 유형으로 바뀜 |
| mock 웹 · 「내 유형 없어짐」 시나리오 | 「신청 유형을 다시 골라 주세요」 시트, 없어진 유형 이름 표시. 같은 공고에 A6을 저장한 뒤에는 mock이 없어진 유형을 주지 않아 뜨지 않음(기존 mock 동작) |
| mock 웹 · 시나리오를 「처음 방문」으로 바꿈 | 처음 1회 팝업이 다시 뜸 |
| mock 웹 · 「요청 실패」 시나리오 | 「이 공고를 분석하지 못했어요」·「마지막으로 분석한 결과예요」와 다시 시도 버튼 표시 |
| mock 웹 · 일정·서류, 공고 정보, 주택 탭 | 일정 5개, 공고 정보·원문·첨부, 주택 3곳 표시 |
| mock 웹 · 주택 상세(다산역 행복주택) | 주택형별 임대 조건 3개, 보증금 전환 계산기, 공급 정보 표시. 「공고문에서 보기」로 근거 시트 열림 |
| mock 웹 · 근거 시트 → 원문 뷰어 | 뷰어가 근거(「근거 1 / 1」)를 바로 보이고 PDF가 3/29쪽으로 열림 |
| mock 웹 · 원문 뷰어에서 앱 복귀(`visibilitychange` 흉내, 쿼리 캐시 관찰) | 주택 상세·보증금 전환·근거 목록은 다시 받음. 원문 파일 접근 A9는 다시 받지 않음. PDF 3/29쪽 그대로 |
| mock 웹 · 원문 뷰어 닫기 | A9 캐시가 지워짐. 근거 목록은 남음(시트가 다시 씀) |
| mock 웹 · 목록에서 공고를 열어 A6 저장 | 공고 목록 쿼리가 무효화되어 다시 받음(`dataUpdatedAt` 바뀜) |
| 에뮬레이터 실서버 · 상세 열기(요청 기록용 로컬 프록시) | 오류 없이 열림. 요약·판정(`/me/notices/{id}/assessment`)·선정 방식·공고 정보(`/files`)·일정·주택 목록 요청. 프로필이 없는 계정이라 판정이 없어 조건 A3·순위 A4는 부르지 않음 |
| 에뮬레이터 실서버 · 「공고 원문 보기」 → 원문 뷰어 | A9(`/files/{id}/access`) 1회, PDF 표시 |
| 에뮬레이터 실서버 · 원문 뷰어(5/11쪽)에서 앱 복귀 | A9 요청 없음, 5/11쪽 그대로. 아래에 깔린 상세·공고 목록·홈 요청은 다시 나감 |
| 에뮬레이터 실서버 · 원문 뷰어 닫고 상세로, 주택 탭 | 요청 없음 |
| 에뮬레이터 실서버 · 주택 상세 | 임대 조건·요약·주택 목록·일정 요청. 전환 가능한 행이 없는 주택이라 A18은 부르지 않음 |
| 에뮬레이터 실서버 · 임대 조건 근거 시트 → 원문 뷰어 → 앱 복귀 | 시트: `/evidences` 1회. 뷰어: `/evidences` 1회(받아 둔 목록을 보이며 새로 받음)·A9 1회. 앱 복귀: A9 요청 없음, 형광펜·근거 패널·5/11쪽 그대로. `/evidences`와 아래 화면들은 다시 나감 |

- 확인용 설정
  - 실서버 확인은 3단계와 같은 방법이다. 로컬 기록용 프록시(8787 → oinkoink.kr)를 띄우고 `adb reverse`로 연결했다. `EXPO_PUBLIC_API_URL`은 잠시 프록시 주소로 바꿨다가 백업으로 되돌렸다. 로그인은 사용자가 했다. 확인 뒤 프록시와 연결은 모두 껐다.
  - 로컬 `frontend/.env`(커밋 안 함)의 `EXPO_PUBLIC_USE_MOCK`를 잠시 `true`로 바꿨다가 `false`로 되돌렸다.
  - 8081은 다른 worktree의 Metro가 써서 웹을 8082로 띄웠다. 임시 실행 설정(`.claude/launch.json`, 커밋 안 함)은 지웠다.
  - 쿼리 캐시를 보려고 `queryClient`를 전역에 노출하는 줄을 잠시 넣었다가 지웠다(커밋에 없음).
- 웹 react-query는 `window`의 `visibilitychange`로 포커스를 본다. 앱 복귀 흉내는 그 이벤트로 했다. 네이티브는 3단계에서 확인한 `useAppStateFocus` 경로다.
- 같은 공고를 닫았다 다시 열 때 받아 둔 값을 먼저 보이는지는 화면에서 따로 보지 않았다. react-query 기본 동작(캐시 + 마운트 시 다시 받기)이다.
- 최신 기준 브랜치 반영 여부: develop `dca37ff`로 rebase(충돌 없음). 들어온 변경 중 근거 시트·원문 뷰어의 오류 표시 교체(`ErrorState`)는 이번 훅의 `error`·`reload`를 그대로 쓴다. rebase 뒤 타입 검사를 다시 했고, 실서버 확인은 rebase한 코드로 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 이 MR이 머지되면 티켓 완료 기준 5개를 모두 채운다. 2단계(신청 관리)는 기준 4대로 문서만 이 티켓 범위이고, 적용은 -206·-208에서 한다.
- 남은 작업·위험
  - 실서버 계정에 프로필이 없어 판정이 있는 상세(조건 A3·순위 A4, 유형 바꾸기·A6 저장)는 mock으로만 확인했다.
  - 앱 복귀 때 숨겨진 화면(아래에 깔린 상세, 공고 목록, 홈)도 다시 받는다. 3단계에서 받아들인 동작과 같다.
  - 화면·훅 렌더 테스트 도구가 없어 보는 유형 유지·팝업 조건은 자동 테스트가 없다(순수 함수만 단위 테스트).
  - A6 저장 뒤 홈 등 다른 화면은 무효화하지 않는다. 판정이 바뀌는 다른 저장(프로필 저장 등)의 무효화는 해당 저장 화면 티켓에서 한다.
- 전달 상태: 커밋 2개(refactor·docs) 완료, 실서버 확인 반영은 커밋 승인 대기. 미push.
