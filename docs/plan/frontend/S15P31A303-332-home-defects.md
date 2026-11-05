# S15P31A303-332 — 홈 결함 고치기(목록 탭 전환·달력 불러오는 중)

## 티켓·완료 기준

- 티켓: [S15P31A303-332](https://ssafy.atlassian.net/browse/S15P31A303-332)
- 브랜치: `fix/S15P31A303-332-home-defects`
- 이번에 채우는 완료 기준:
  - [ ] 홈 세 칸을 누르면 공고 목록이 **그 접수 상태 탭**으로 열린다. 목록이 이미 열려 있어도 같다.
  - [ ] 공고 일정은 정상·빈 결과·불러오는 중·실패를 구분한다. 처음 불러오는 동안 빈 달력을 보여 주지 않는다.

## 왜 필요한가

develop(`6938940`) 점검에서 나온 결함 두 가지다.

1. 목록 화면이 탭을 `useState(initialTab)`로 처음 한 번만 정한다(`AnnouncementListScreen.tsx:38`). 공고 탭이 이미 떠 있으면 홈에서 다른 칸을 눌러도 탭이 바뀌지 않는다.
   - 예: 홈 '접수 전' → 목록 → 홈 → '접수 마감'. 목록은 그대로 '접수 전'이다.
2. 달력이 `events ?? []`로 그린다(`HomeScreen.tsx:203`). 처음 불러오는 중에도 일정 없는 달력처럼 보인다.

## 할 일 — 파일 단위

- `frontend/src/app/(tabs)/announcements/index.tsx`
  - 라우트 파라미터 `status`를 탭의 원본으로 삼는다.
  - 탭을 바꾸면 `router.setParams({ status })`로 파라미터도 바꾼다. 그래야 홈에서 다시 들어올 때 새 값이 이긴다.
  - 주석의 "접수 전·접수 중 칸"을 세 칸으로 고친다.
- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`
  - `initialTab` + 내부 state를 `statusTab` + `onStatusTabChange` props로 바꾼다. 화면은 상태를 들지 않는다.
- `frontend/src/features/home/screens/HomeScreen.tsx`
  - 일정 쿼리에 데이터가 아직 없으면(`isPending`) 불러오는 중을 보여 준다. 건수·내 공고와 같은 `ActivityIndicator`를 쓴다.
  - 주를 넘겨 다시 부를 때는 `placeholderData: keepPreviousData`로 달력을 유지한다. 달력이 사라졌다 나타나며 보던 주가 처음으로 돌아가지 않게 한다.
- `docs/result/frontend/S15P31A303-332-home-defects.md`
  - 결과와 지금 기준 -332 남은 것을 적는다. 이전 결과 문서의 '남은 것'에서 이미 해결된 항목(탭 복귀 다시 부르기, 마감 칸)도 여기서 정리한다.

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 탭 전환 → 에뮬레이터(실서버)에서 다음 순서로 확인한다. 홈 '접수 전' → 목록 '접수 전' 탭 → 홈 '접수 마감' → 목록 '접수 마감' 탭 → 목록에서 '접수 중'으로 바꾸고 홈 '접수 전' → '접수 전' 탭
- 공고 탭 직접 진입 → 홈을 거치지 않고 탭바로 들어가면 마지막 탭(처음이면 '접수 중')
- 달력 → 처음 진입 때 불러오는 중이 보였다가 달력이 나온다. 4주 밖으로 넘겨도 달력이 유지된다.

## 하지 않을 것

- A20 404 「준비 중」 처리: A20은 이미 배포된 API라 「준비 중」이 필요 없다. 404는 일반 오류와 다시 시도로 둔다.
- 신청 상태 변경 후 다시 부르기(`invalidateQueries`): 상태 변경 API(-186)가 붙을 때 같이 한다.
- 「제한 내용 확인」 링크: 연결할 화면(-213)이 없다.
- `UNKNOWN`의 첫 칸 문구: 명세 3034행의 `검토 필요`가 화면 문구인지 미정 표시인지 BE에 확인한 뒤 정한다.
- 달력 처음 주를 서버 `asOf` 기준으로 맞추기: 기기 날짜와 서버 날짜가 다를 때만 생기는 일이라 이번엔 두지 않는다.

## 열린 질문

1. 관심 지역을 바꿔 다시 부르는 짧은 동안에는 이전 지역의 일정 점이 남아 있다(`keepPreviousData` 때문). → 추천: 그대로 둔다. 건수 칸과 달리 달력은 사라지면 보던 주를 잃는다. 대신 지역이 바뀔 때만 불러오는 중을 보이고 싶으면 알려 달라.
