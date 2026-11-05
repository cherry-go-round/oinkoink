# S15P31A303-327 — 목록 필터를 공고 상세에 이어 주기

## 1. 머리말

- 티켓: [S15P31A303-327](https://ssafy.atlassian.net/browse/S15P31A303-327) (진행 중)
- 브랜치: `feat/S15P31A303-327-filter-context` (develop `84a81c8`에서 분리)
- 계획서: [S15P31A303-327 필터 이어 주기 계획](../../plan/frontend/S15P31A303-327-filter-context.md)
- 한 줄 요약: 공고 목록에서 고른 신청대상·지역을 상세로 넘긴다. 신청대상은 「내 분석」의 첫 유형(팝업 없이)에, 지역은 주택 탭 순서에 반영한다(티켓 완료 기준 4).

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | 카드를 누르면 지금 필터를 `applicantTypes`·`regions`(쉼표로 이음, 전국 제외) 파라미터로 넘김 |
| `frontend/src/app/announcements/[id].tsx` | 두 파라미터를 읽어 상세 화면에 넘김(모르는 값은 버림) |
| `frontend/src/features/announcementDetail/filterContext.ts` | 새 파일. 파라미터 만들기·읽기, 먼저 보여 줄 유형 고르기, 주택 지역 순서 |
| `frontend/src/features/announcementDetail/filterContext.test.ts` | 새 테스트 11개 |
| `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts` | 선택 인자 `preferredApplicantTypes`. 판정을 처음 받을 때 맞는 유형으로 시작하고 처음 1회 팝업을 띄우지 않음 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 선택 속성 `filterContext`. 신청대상은 훅에, 지역은 주택 탭 목록 정렬에 씀 |
| `frontend/src/utils/region/regionData.ts` | `getRegionAliases(code)`: 지역 사전의 여러 표기(「경기도 구리시」·「경기 구리시」) |

## 3. 코드

- **유형 우선순위**: 목록에서 고른 신청대상 → 내가 지정해 둔 유형(`MY_TRACK`) → 서버 기본 유형(`defaultTrack`).
  - 보기만 바꾸고 A6 저장값은 건드리지 않는다.
  - 맞는 유형이 여럿이면 결과(신청 가능 → 정보 입력 필요 → 확인 필요 → 신청 불가), 예상 순위, 서버 순서로 고른다.
- **팝업**: 고른 신청대상에 맞는 유형으로 시작하면 「어떤 유형으로 분석해 볼까요?」를 띄우지 않는다.
  - 정정으로 내 유형이 없어진 「다시 고르기」는 그대로 띄운다.
  - 맞는 유형이 없으면 지금과 같다.
- **앱 복귀**: 판정을 뒤에서 다시 받을 때는 지금처럼 보던 유형을 지킨다. 처음 받을 때만 신청대상을 본다.
- **지역 맞추기**:
  - A15 모집단위에는 지역 코드가 없고 `regionLabel`만 있다.
  - BE는 이 값을 시·도 전체 이름으로 만든다(`NoticeDetailService.regionLabel`, 명세 2402행 「서울특별시 강동구」).
  - 줄인 이름(「서울」)으로만 맞추면 실서버에서 안 맞아서, 지역 사전의 별칭으로 앞부분을 맞춘다.
  - 고른 지역을 앞으로 올릴 뿐 숨기지 않는다.
  - 모집 구분(신규 공급·재공급) 묶음 순서는 앞으로 올라온 단위를 따른다.
- **명세와 다른 점**: 처음 보여 줄 유형은 명세상 BE(`defaultTrack`)가 정한다. 목록 필터를 따라 FE가 바꾼다는 점을 BE에 알려야 한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 143개 통과(새 테스트 11개) |
| mock 웹 · 신청대상 「신혼부부」 → 공고(경기행복주택) | 주소 `?applicantTypes=NEWLYWED`, 「우선공급 · 신혼부부(정보 입력 필요)」로 시작, 팝업 없음 |
| mock 웹 · 「청년+신혼부부」 → 같은 공고 | 주소 `?applicantTypes=NEWLYWED,YOUTH`, 결과가 가장 좋은 「우선공급 · 청년(신청 가능 · 예상 1순위)」으로 시작, 팝업 없음 |
| mock 웹 · 관심 지역 「경기 남양주시」 → 공고 주택 탭 | 주소 `regions=41360`, 다산역 행복주택(경기 남양주시)이 구리갈매보다 앞, 나머지 순서 그대로 |
| mock 웹 · 검색에서 같은 공고 열기(필터 없음) | 주소 파라미터 없음, 서버 기본 유형 「우선공급 · 청년」과 처음 1회 팝업이 예전처럼 뜸 |
| 에뮬레이터 실서버 · 관심 지역 「전북 익산시」 → 접수 전 목록 → 익산한스빌 공고 | 목록 1건, 상세가 열리고 A15 응답 2곳(`regionLabel` null 1곳, 「전북특별자치도 익산시」 1곳) |
| 에뮬레이터 실서버 · 같은 공고 주택 탭 | 신청 유형이 「일반공급 · 일반」 하나뿐이고 그 유형에 배정된 주택이 0곳(`trackId` 조회 응답 `units=[]`)이라 순서 바뀜은 볼 수 없었음 |
| 실서버 A15 `regionLabel` 표기 | 받은 값: 「전북특별자치도 익산시」, 「제주특별자치도 제주시」, null(공주·정선·전체). 시·도 전체 이름이라 지역 사전 별칭(52140: 「전북특별자치도 익산시」·「전북 익산시」·「전라북도 익산시」)으로 맞는다 |

- 확인용 설정: 로컬 `frontend/.env`(커밋 안 함)를 mock 확인 때 `EXPO_PUBLIC_USE_MOCK=true`로, 실서버 확인 때 API 주소를 기록용 프록시(응답 요약만 기록)로 잠시 바꿨다가 되돌렸다. 임시 실행 설정, Metro(8082), `adb reverse`(이 세션 것만)도 지웠다. 확인 중 바꾼 관심 지역은 원래 값(전국)으로 되돌렸다.
- 실서버에서 순서 바뀜을 못 본 이유:
  - 실서버 공고가 6건뿐이고, 여러 지역의 주택을 가진 공고가 없다.
  - 익산한스빌은 주택 2곳 모두 익산이고, 지금 유형에 배정된 주택이 0곳이다.
  - 그래서 순서 로직은 mock 화면과 테스트로 확인했고, 실서버로는 `regionLabel` 표기가 사전 별칭과 맞는지까지 확인했다.
- mock 공고는 지역 이름을 줄인 형태(「경기 구리시 갈매동」)로 써서, 처음 구현(줄인 이름만 비교)으로도 통과했었다. 실서버의 전체 이름 형식은 테스트와 실제 응답 표기로 확인했다.
- 최신 기준 브랜치 반영 여부: develop `84a81c8`에서 분리. push 전에 최신 develop을 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준(-327 전체): 판정 배지·결과 필터·판정 실패 안내(Figma 보류). 다음 작업으로 이 티켓에서 이어 간다.
- 남은 작업·위험:
  - 실서버에서 주택 탭 순서가 바뀌는 장면은 아직 보지 못했다(여러 지역의 주택을 가진 공고가 들어오면 다시 본다).
  - 유형 고르기는 mock으로만 확인했다. 실서버 공고(익산한스빌)는 유형이 「일반공급 · 일반」 하나뿐이라 고를 유형이 없다.
  - BE가 `regionLabel`에 사전에 없는 표기(예: 옛 시·도 이름)를 쓰면 맞지 않는다. 그때는 앞으로 올라오지 않을 뿐 목록은 그대로 보인다.
  - 공통 코드 변경: `utils/region/regionData.ts`(함수 하나 추가). FE 파트장 확인이 필요하다.
  - 처음 보여 줄 유형을 FE가 바꾸는 것은 명세와 달라서 BE에 알려야 한다.
- 전달 상태: 커밋함·미push. push·MR 승인 대기.
