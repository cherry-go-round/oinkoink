# S15P31A303-462 — 바텀시트 배경이 시트와 같이 올라오는 애니메이션 고치기

## 티켓·완료 기준

- 티켓: [S15P31A303-462](https://ssafy.atlassian.net/browse/S15P31A303-462)
- 브랜치: `fix/S15P31A303-462-bottom-sheet-backdrop`
- 완료 기준:
  - [ ] 배경은 서서히 어두워지고, 시트만 아래에서 올라온다(닫을 때는 반대)
  - [ ] 근거 시트, 관심 지역 선택, 온보딩 바텀시트에 같은 방식이 적용된다(+ 유형 선택 시트. 필터 시트는 아래 '하지 않을 것')
  - [ ] 배경을 누르거나 뒤로 가기를 누르면 지금처럼 닫힌다
  - [ ] 실기기(Android)에서 확인한다

## 왜 필요한가

바텀시트들이 `Modal animationType="slide"`를 써서, 모달 안의 회색 배경까지 시트와 함께 아래에서 밀려 올라온다(실기기 테스트에서 발견). 유형 선택 시트는 `fade`라 시트도 제자리에서 서서히 나타난다. 배경은 서서히 어두워지고 시트만 올라와야 한다.

## 할 일 — 파일 단위

- `frontend/src/components/SheetModal.tsx`(새 파일, 공용)
  - `Modal animationType="none"` 위에 배경과 시트를 따로 움직이는 틀. React Native 기본 `Animated`만 쓴다(새 의존성 없음).
    - 배경: 투명도 0 → 1 (fade)
    - 시트: 화면 아래 → 제자리 (slide)
  - 닫기 요청(배경 누르기, 뒤로 가기, 시트 안 닫기 버튼)은 반대로 움직인 뒤 `onClose`를 부른다. 시트 안 닫기 버튼은 `SheetModal`이 내려 주는 닫기 함수를 쓴다.
  - 시트 모양(둥근 모서리, 아래 여백 등)은 지금처럼 각 시트가 정한다. 틀은 배경·애니메이션·닫기만 맡는다.
- 적용할 시트(4개): 각 시트의 `Modal`과 배경 `Pressable`을 `SheetModal`로 바꾼다. 내용과 스타일은 그대로 둔다.
  - `frontend/src/features/evidence/components/EvidenceSheet.tsx` — 근거 시트
  - `frontend/src/components/InterestRegionSheet.tsx` — 관심 지역 선택(홈·공고 목록)
  - `frontend/src/features/onboarding/components/BottomSheet.tsx` — 온보딩 바텀시트(자녀 추가·거주지 선택)
  - `frontend/src/features/announcementDetail/components/TrackSelectSheet.tsx` — 유형 선택 시트(지금은 fade)
- `docs/result/frontend/S15P31A303-462-bottom-sheet-backdrop.md` — 결과

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 실기기(Android, Expo Go)와 에뮬레이터 → 네 시트를 각각 열고 닫는다.
  - 열 때 배경이 서서히 어두워지고 시트만 올라오는지
  - 배경을 누를 때, 뒤로 가기를 누를 때, 닫기(×) 버튼을 누를 때 시트가 내려가고 배경이 서서히 밝아진 뒤 닫히는지
  - 시트 안 동작(적용, 선택, 근거 넘기기)이 그대로인지
- 웹 mock → 시트가 열리고 닫히는지만 확인한다.

## 하지 않을 것

- 필터 시트(`FilterSheet`): 투명하지 않은 전체 화면 시트라 회색 배경이 없다. 화면 전체가 아래에서 올라오는 지금 동작이 맞아 그대로 둔다. 티켓 완료 기준의 '필터 시트'는 이 이유로 뺀다.
- 형광펜 색 메뉴·진행 단계 수정 메뉴·조건 불일치 확인 창: 바텀시트가 아니라 메뉴와 가운데 대화상자라 이번 범위에서 뺀다.
- 손으로 끌어내려 닫기(드래그) 같은 새 동작은 넣지 않는다.

## 열린 질문

1. 화면 쪽이 시트를 닫는 경우(관심 지역 '적용' 성공, 유형 '이 유형으로 분석하기', 자녀 '추가' 등)
   - 지금 구조는 화면이 시트를 바로 없애서, 이때는 닫힘 애니메이션 없이 사라진다.
   - → 추천: 이번에는 사용자가 닫는 세 경우(배경, 뒤로 가기, 닫기 버튼)만 애니메이션을 넣는다. 화면 쪽 닫기까지 맞추려면 네 시트를 쓰는 화면 6곳의 열기·닫기 방식을 다 바꿔야 해서 범위가 커진다.
2. 공용 컴포넌트 추가(`components/SheetModal.tsx`)
   - 저장소 규칙상 공용 코드 변경은 담당자 확인이 필요하다.
   - → MR에 적고 공용 코드 담당자 확인을 받는다(누구에게 받을지 알려 주세요).
