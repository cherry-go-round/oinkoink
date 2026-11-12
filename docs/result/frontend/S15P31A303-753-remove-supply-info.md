# S15P31A303-753 — [FE][NTC] 주택 상세에서 공급 정보 칸 빼기

## 1. 머리말

- 티켓: [S15P31A303-753](https://ssafy.atlassian.net/browse/S15P31A303-753)
- 브랜치: `feat/S15P31A303-753-remove-supply-info`
- 계획서: 없음. 칸 하나와 그 칸만 쓰던 코드를 지우는 작은 작업이라 생략(사용자와 대화로 결정, 11/13).
- 한 줄 요약: 주택 상세에서 공급 정보 칸을 빼 「임대 조건 → 위치·주변 시설(출퇴근 시간)」만 남긴다.

## 2. 구조

- `screens/HousingDetailScreen.tsx`: 공급 정보 칸과 줄 계산(`getSupplyInfoRows`) 삭제.
- `components/housing/SupplyInfoCard.tsx`: 삭제(이 화면만 썼다).
- `labels.ts`: `getLeaseTermText` 삭제(공급 정보만 썼다).
- `api.ts`·`types.ts`: 주택 상세가 입주 예정만 보려고 부르던 A16 일정 호출과 `HousingUnitDetail.moveInEvent` 삭제. 주택 상세를 열 때 요청이 하나 줄어든다.
- `mocks.ts`: 화면 확인용 단지 위치(A28) 「다산역 행복주택」(대략 좌표, 지하철역·버스 정류장 한 곳씩)을 더했다. 다산역 주택 상세에 위치·주변 시설 칸이 생긴다. 공고 상세 「주택」 탭 지도의 mock 단지도 2곳에서 3곳이 된다.
- Figma 06 주택 상세 확정 섹션(`2164:5189`): A·B에서 공급 정보 칸 삭제, A 옆 동작 주석 ⑤~⑧ 위치 조정, 확정 메모와 B 설명 글 갱신.

## 3. 코드

- 뺀 이유: 공급유형·전체 모집호수는 같은 화면 머리 알약, 입주 예정은 공고 상세 「일정·서류」와 겹친다. 최대 거주기간은 실서버에서 자주 비고(동탄 A4-1은 `maxYears` 없음) 중요도가 낮다고 정했다.
- 위치·주변 시설 칸은 기존 위 여백(32)을 그대로 써서 평면도 바로 아래에 온다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 깨끗한 worktree(HEAD + 이 변경)에서 `npm ci` | 성공 |
| `npm run lint` | 성공(exit 0) |
| `npm run format:check` (frontend 전체) | 성공 |
| `npm run typecheck` | 성공(exit 0) |
| `npx expo export --platform android` | 성공 |
| `npm test -- --ci` | 91개 묶음 · 996개 테스트 통과 |
| 웹 mock 375×812 다산역 | 금액 상자 → 평면도 → 위치·주변 시설 → 출퇴근 시간, 공급 정보 칸 없음(Figma 06 확정 A·B와 같은 순서) |

- 생략·실행 불가 항목과 이유: 폰 확인은 다음 빌드에서. 실서버는 배포 뒤 동탄 A4-1에서 같은 순서를 본다.
- 최신 기준 브랜치 반영 여부: `origin/develop` aadfcc7f(-752 머지)에서 분리.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험: 없음.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 확인받는다.
