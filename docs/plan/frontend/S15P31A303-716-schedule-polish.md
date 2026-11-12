# S15P31A303-716 — 일정 탭 범례 위치·그날 카드 제목·핑크 다듬기

> 사용자가 Figma 확정안 확인 뒤 바로 적용하라고 해서(11/12 「Create ticket and apply」) 구현과 함께 정리한 계획서다. 진행 중 사용자 결정으로 모션·실기기 수정이 범위에 더해졌다.

## 티켓·완료 기준

- 티켓: [S15P31A303-716](https://ssafy.atlassian.net/browse/S15P31A303-716)
- 브랜치: `feat/S15P31A303-716-schedule-polish`
- 완료 기준:
  - [ ] 범례가 달력 바로 아래(4) 오른쪽에 있다.
  - [ ] 그날 카드 줄이 홈 줄과 같은 크기이고 긴 제목이 두 줄까지 보인다.
  - [ ] 일정 탭 막대·범례의 내 신청 색이 연한 핑크다(실기기 확인 뒤 #FFDEE6 → #FFE6EC로 다시 결정).
  - [ ] (추가) 막대 글자가 연한 바탕 위에서 번져 보이지 않는다(10px 그대로, 색만 진하게 K1).
  - [ ] (추가) 「일정」 제목이 공고 목록 「공고」와 같은 크기·자리이고, 달 이동 줄이 공고 목록 상태 탭과 같은 자리에서 시작한다.
  - [ ] (추가) Figma 07 「메모 · 일정 모션」 ①~⑦대로 그날 카드·달력이 움직인다.
  - [ ] (추가) 실기기에서 고친 것: 넘긴 뒤 카드 글자가 늦게 바뀌지 않는다, 달력을 옆으로 밀어 달을 넘긴다, 달 이름을 누르면 이번 달로 간다, 어느 날 카드의 줄이든 누르면 다음 화면으로 간다.

## 왜 필요한가

- 실기기로 일정 탭(-670)을 보니 범례 위치가 어색하고, 그날 카드 제목(17)이 커서 잘리고, 핑크가 진했다.
- 사용자 결정(11/12): 범례 L4-1(달력 아래 4, 오른쪽), 줄은 홈 공고 일정 줄 크기·제목 두 줄, 핑크 #FFE6EC, 막대 글자 K1(#421B26·#002D44), 모션은 Figma 07에 주석을 단 뒤 이 티켓에서 코드까지.

## 할 일 — 파일 단위

- `frontend/src/theme/colors.ts` — `scheduleMine` #FFE6EC, `scheduleMineText` #421B26, `scheduleInterestText` #002D44.
- `frontend/src/features/schedule/components/ScheduleLegend.tsx` — 오른쪽 정렬, 위 여백 없앰.
- `frontend/src/features/schedule/components/ScheduleDayRow.tsx` — 큰 크기(`size`)를 없애 홈 줄과 같게, 제목 줄 수(`titleLines`)를 받는다.
- `frontend/src/features/schedule/components/MonthCalendar.tsx` — 막대 글자 자간 0.
- `frontend/src/features/schedule/components/DayScheduleCard.tsx` — 모션 ①~⑥, 제목 두 줄, 줄 누름 수정.
- `frontend/src/features/schedule/screens/ScheduleScreen.tsx` — 모션 ⑦(달 이동), 달력 옆으로 밀기, 달 이름 누르면 이번 달, 범례를 달력 묶음 안으로, 상단바·달 이동 줄을 공고 목록 상단바·상태 탭과 같은 자리로.
- Figma 07 일정 — 「PRE-04 일정 탭 · 확정 (11/12 새 버전)」 섹션, 「메모 · 일정 모션」, 요소별 주석 ①~⑦. 이전 버전은 아래 섹션으로.
- 결과 문서: `docs/result/frontend/S15P31A303-716-schedule-polish.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 폰(로컬 릴리스 APK) → 범례·줄·색, 모션, 달 넘기기, 다른 날 카드의 줄 누름(adb로 재현)

## 하지 않을 것

- 막대 글자 크기 변경(10px 그대로).
- 홈 점 색·홈 달력.

## 열린 질문

- 없음
