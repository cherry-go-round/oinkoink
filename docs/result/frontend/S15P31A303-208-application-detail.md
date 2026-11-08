# S15P31A303-208 — [FE][APP·PRE·CHG] APP-02 신청 상세·상태 변경 (07-6·07-1)

## 1. 머리말

- 티켓: [S15P31A303-208](https://ssafy.atlassian.net/browse/S15P31A303-208)
- 브랜치: `feat/S15P31A303-208-application-detail`
- 계획서: [S15P31A303-208-application-detail.md](../../plan/frontend/S15P31A303-208-application-detail.md)
- 한 줄 요약: 신청 상세(07-6)를 만들고, 진행 단계 수정·「제출했어요」·「제출 취소」를 B4·B5·B6 API로 저장하게 했다. mock 모드에서도 같은 흐름으로 동작한다.

## 2. 구조

- 라우트: `frontend/src/app/applications/[applicationId].tsx` → `ApplicationDetailScreen`
- `frontend/src/features/application/`
  - `types.ts`: B3·B4·B17 타입 추가
  - `api.ts`: B3·B17 조회, B4 상태 변경, B5·B6 제출 기록·취소
  - `nextTaskGuide.ts`: B17 `guide` 코드 → 카드 제목·안내, 기한 줄
  - `queryKeys.ts`: `detail`, `nextTasks` 추가
  - `hooks/useApplicationDetail.ts`: B3·B17·A14 조회, 제출 기록·취소
  - `hooks/useHousingApplications.ts`: `useApplicationStatusEditor`를 B4 저장으로 바꿈(-206의 캐시·mock 직접 수정 삭제)
  - `mocks.ts`: B3·B17 mock, B4·B5·B6 처리. 목록과 같은 mock 저장소를 쓴다
  - `components/`: `DetailHeader`, `CurrentStatusCard`, `NextTaskCard`, `ContractCelebrationSheet`, `StatusSteps`(목록 카드와 같이 쓰는 진행 막대)
  - `screens/ApplicationDetailScreen.tsx`
  - 목록: `ActiveApplicationCard`(누르면 상세), `ApplicationListScreen`(축하 시트·종료 탭 돌아오기·저장 실패 줄)
- 공용: `components/ProgressEditMenu.tsx`에 선택지 아래 한 줄 안내(`footnote`)를 더했다. 홈은 넘기지 않아 그대로다
- `api/mocks/index.ts`: B3·B17·B4·B5·B6 경로 연결. A14(`/notices/:noticeId`) mock은 신청 기록이 연결한 공고면 이름·유형을 그 기록에 맞춘다
- `theme/spacing.ts`: `celebrationSheetMascot` 크기 추가
- 테스트: `nextTaskGuide.test.ts`, `statusEdit.test.ts`, `mocks.test.ts`

## 3. 코드

- **호출 구성:** 명세 「신청 관리 호출 구성」대로 기록 정보(B3)·다음 할 일(B17)·공고 정보(A14)를 따로 부른다.
  - A14는 공고에 연결한 기록만 부른다.
  - A14나 B17만 실패하면 그 칸에만 「다시 시도」 줄을 둔다.
  - 저장(B4·B5·B6)에 성공하면 `application` 키 전체(목록 두 탭·상세·다음 할 일)를 다시 받는다.
- **다음 할 일 카드:** 문장은 FE가 만든다(명세 B17).
  - 서류 제출: 마감·D-n·방법, 「서류 준비 n / m」, 「제출했어요」와 안내 문구
  - 제출 뒤: 「서류 제출 완료 · 결과 발표 대기」, 「제출 취소」, 명세 B6 고정 문구
  - 당첨·물색형: 지금 할 일 목록과 「지금 할 일」 칩
  - 예비입주자: 순번 안내
  - 상태 모름: 안내와 「상태 등록하기」. 같은 진행 단계 수정 팝오버를 연다
  - 나머지 할 일은 「할 일 n개 더 보기」에 둔다. 출처는 색 점과 「공고 안내」·「직접 추가」 문구를 함께 보인다(색만으로 구분하지 않음).
  - 공고에 연결하지 않은 기록은 안내 카드 없이 직접 추가 할 일만 보인다(Figma `1052:3218`).
- **계약 완료:** 명세 B4는 `CONTRACTED`로 저장해도 종료하지 않는다. 그래서 `CONTRACTED` → `CLOSED`+`CONTRACT_COMPLETED`로 B4를 두 번 부른다. 그다음 축하 시트를 보이고, 확인하면 목록 종료 탭으로 간다. 목록에서 골라도 같다.
- **미선정·취소·포기:** `CLOSED`+사유로 저장한다. 상세에서 고르면 목록 종료 탭으로 돌아간다.
- **상태 변경 UI:** 열린 질문 1에 따라 시트 대신 홈과 같은 팝오버를 쓴다. 아래에 「잘못 고른 상태는 그냥 바꾸면 돼요.」를 붙였다.
- **목록 카드 탭:** 카드 안에 「수정」 버튼이 있다. 카드 전체를 버튼으로 묶으면 웹에서는 button 안에 button이 되고, 앱에서는 화면 낭독기가 안쪽 버튼을 찾지 못한다. 그래서 카드는 접근성 요소로 묶지 않고(누르면 상세로 이동) 공고명을 링크로 두었다. 웹 확인 중 나온 콘솔 오류로 찾았다.
- **mock:** 목록과 같은 저장소에서 상태·제출 기록을 바꾼다. B17은 명세 「상태별 안내」 표대로 계산한다. 서류 준비 n/m은 B17에 없는 mock 전용 필드(`documentProgress`, TODO -382)다.

### 계획과 달라진 것

- 종료 카드는 누르면 과거 신청 상세(-209)로 가야 해서 이번에는 연결하지 않았다(TODO -209 유지).
- 상단 「수정」 버튼은 동작 없는 버튼이 되어 넣지 않았다. 입력 내용 수정(B12·B13) 티켓에서 붙인다.
- 공고 할 일 완료 체크(Figma 물색형 체크칸)는 저장 API가 없어(명세 B17 「공고 할 일 완료 체크 저장 담당 미정」) 체크칸 없이 목록으로만 보인다.
- 「공고 원문 보기 ›」 링크 대신 「기한·방법은 공고 원문에서 확인해 주세요.」 문구만 두었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공 |
| `npm run typecheck` (`frontend/`) | 이번 변경 파일은 오류 없음. 오류는 추적하지 않는 기존 중복 파일(`* 2.ts`·`* 3.ts`)에서만 난다 |
| `npm run format:check` (`frontend/`) | 이번 변경 파일은 통과. 추적하지 않는 기존 파일 `announcementDetail/types 3.ts`만 경고 |
| `npm test` (`frontend/`) | 43개 스위트, 585개 테스트 통과(새 3개 파일 포함) |
| 웹 mock(375×812) 완료 기준 1 | 상태 모름 기록 → 「상태 등록하기」 → 서류제출 대상 → 「제출했어요」 → 「서류 제출 완료 · 결과 발표 대기」 카드 확인 |
| 웹 mock 완료 기준 3 | 「제출 취소」 → 「다음 할 일 · 서류 제출」 카드로 돌아옴 |
| 웹 mock 완료 기준 2 | 서류제출 대상 → 당첨으로 바꾸면 「주택 선택·계약 안내」와 할 일 목록으로 바뀜 |
| 웹 mock 계약 완료 | 축하 시트 → 확인 → 목록 종료 탭 맨 앞에 「계약 완료」 |
| 웹 mock 그 밖 | 목록 카드 → 상세 이동, 물색형 상세, 직접 입력 상세(안내 카드 없음), 펼쳐 보기 출처 표시, 팝오버 안내 줄 |
| 웹 중첩 버튼 | 수정 후 `button button`·`[role=button] [role=button]` 0개 |

- 생략·실행 불가 항목과 이유:
  - 실제 BE 연동: mock 모드만 확인했다. 실제 서버는 로그인이 필요하고 로컬 BE를 띄우지 않았다.
  - iOS·Android 확인은 하지 않았다.
  - 상세 불러오기 실패·A14·B17 부분 실패는 코드로만 확인했다.
  - 홈 진행 단계 팝오버는 이번에 다시 열어 보지 않았다. `footnote`를 넘기지 않으면 기존 계산·화면과 같다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`에 앞선 커밋이 없다(0개).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(mock 모드 기준).
- 남은 작업·위험:
  - 실제 BE(B3·B4·B5·B6·B17) 연동 확인
  - 서류 준비 n/m과 항목별 줄은 -382 API가 생기면 붙인다. 「체크리스트 열기 ›」도 그때 붙인다.
  - A16 전체 일정 펼치기, 중복신청 안내 B15(-213), 과거 신청 상세(-209), 입력 내용 수정(B12·B13)
  - BE에 알릴 것: B2 명세는 계약 완료 기록을 진행 중에 둔다(「종료 목록으로 옮기기」 버튼). 화면은 B4 두 번 호출로 바로 종료로 옮긴다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
