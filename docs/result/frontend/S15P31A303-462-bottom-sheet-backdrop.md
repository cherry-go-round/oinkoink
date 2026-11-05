# S15P31A303-462 — 바텀시트 배경이 시트와 같이 올라오는 애니메이션 고치기

## 1. 머리말

- 티켓: [S15P31A303-462](https://ssafy.atlassian.net/browse/S15P31A303-462)
- 브랜치: `fix/S15P31A303-462-bottom-sheet-backdrop`
- 계획서: [S15P31A303-462-bottom-sheet-backdrop.md](../../plan/frontend/S15P31A303-462-bottom-sheet-backdrop.md)
- 한 줄 요약: 바텀시트를 열면 뒤 막은 서서히 어두워지고 시트만 아래에서 올라오며, 사용자가 닫으면 반대로 움직인 뒤 닫힌다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/components/SheetModal.tsx` | 새 공용 바텀시트 틀. 막(fade)과 시트(slide)를 따로 움직이고 닫기 요청을 받는다 |
| `frontend/src/components/InterestRegionSheet.tsx` | `Modal`·막 → `SheetModal`. × 버튼은 `close` |
| `frontend/src/features/evidence/components/EvidenceSheet.tsx` | `Modal`·막 → `SheetModal`. 시트를 바닥에 붙이도록 `position: absolute` 추가 |
| `frontend/src/features/announcementDetail/components/TrackSelectSheet.tsx` | `Modal(fade)`·막 → `SheetModal`. × 버튼은 `close` |
| `frontend/src/features/onboarding/components/BottomSheet.tsx` | `Modal`·막 → `SheetModal` |
| `frontend/src/components/README.md` | 바텀시트 만드는 법을 `SheetModal` 기준으로 고침 |

들여쓰기가 한 단계 바뀌어 diff 줄 수가 많지만, 시트 안 내용과 스타일은 그대로다.

## 3. 코드

- **막과 시트를 나눈 이유**: `Modal animationType="slide"`는 모달 안 전체를 밀어 올려서 막도 같이 올라온다. `animationType="none"`으로 두고, 값 하나(0 → 1)로 막의 투명도와 시트의 위치(화면 높이만큼 아래 → 제자리)를 함께 움직인다. React Native 기본 `Animated`(`useNativeDriver`)만 썼다.
  - 열 때 250ms, 닫을 때 200ms
- **닫기**
  - 막 누르기, 뒤로 가기(`onRequestClose`), 시트 안 × 버튼은 닫힘 애니메이션이 끝난 뒤 `onClose`를 부른다.
  - × 버튼은 `children`을 함수로 넘겨 받은 `close`를 쓴다.
  - 닫히는 중에 또 누르면 한 번만 닫는다.
- **애니메이션 값을 `useState`로 둔 이유**: `useRef(...).current`를 렌더 중에 읽으면 lint(`react-hooks/refs`)에 걸린다. 닫힘 중복 방지도 같은 이유로 ref 대신 state로 두었다.
- **화면 쪽이 닫는 경우**(관심 지역 '적용', 유형 확정, 자녀 '추가' 등): 화면이 시트를 바로 없애서 닫힘 애니메이션 없이 사라진다(계획서 열린 질문 1의 추천대로 범위 밖).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | 성공. 112개 통과 |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| 실기기(Galaxy S20+, Expo Go 57.0.9, 개발 서버) | 사용자가 직접 확인: 바텀시트 애니메이션 정상 |
| 에뮬레이터(개발 서버) · 홈 관심 지역 시트 | 열림, 뒤로 가기로 닫힘 |
| 웹 mock · 유형 선택 시트 | × 누른 직후 화면에서 막이 밝아지며 닫히는 중간 상태 확인, 닫힘 |
| 웹 mock · 근거 시트(주택 상세 '공고문에서 보기') | 막 열리는 순간 막이 아직 투명, 열린 뒤 막 표시, 막 눌러 닫힘 |

- 생략·실행 불가 항목과 이유
  - 온보딩 바텀시트는 온보딩 중에만 열려 화면으로 보지 않았다. 다른 시트와 같은 틀을 쓴다.
  - 유형 선택 시트는 실서버 계정으로 열 수 없어(판정 미개방) 웹 mock으로만 봤다.
  - 빌드(EAS)는 하지 않았다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`(`dea5a38`, -377·-392 포함)으로 rebase했다. 충돌은 없었고, rebase 뒤 테스트(112개)·타입·린트·형식 검사를 다시 돌려 모두 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「필터 시트에 같은 방식 적용」: 회색 막이 없는 전체 화면 시트라 지금 동작이 맞아 범위에서 뺐다(계획서 '하지 않을 것').
  - 그 밖에는 없음.
- 남은 작업·위험
  - 화면 쪽이 시트를 닫을 때는 닫힘 애니메이션이 없다.
  - 공용 컴포넌트(`components/SheetModal.tsx`)를 새로 둬서, 저장소 규칙상 공용 코드 담당자 확인이 필요하다.
- 전달 상태: 커밋 2개(fix·docs)를 `dea5a38` 위로 rebase했다. push·MR은 승인이 필요하다.
