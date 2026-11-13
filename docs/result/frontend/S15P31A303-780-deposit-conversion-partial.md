# S15P31A303-780 — [FE][NTC] 보증금 전환 부분 결과 반영하고 금액 상자 단서 줄 빼기

## 1. 머리말

- 티켓: [S15P31A303-780](https://ssafy.atlassian.net/browse/S15P31A303-780)
- 브랜치: `feat/S15P31A303-780-deposit-conversion-partial` (`origin/develop` f78e4c4f에서 분리)
- 계획서: [S15P31A303-780-deposit-conversion-partial.md](../../plan/frontend/S15P31A303-780-deposit-conversion-partial.md)
- 한 줄 요약: 금액 상자의 문구를 줄였어요. 보증금 전환 칸은 계산할 수 있는 주택형에만 두고, 금액 아래 문장(값 상태 문장·공고 원문 단서)은 뺐어요. BE -755의 부분 결과는 「감액 전환은 공고문에서 확인해 주세요.」 한 줄로, 기본 보증금이 막대 끝이면 끝 라벨을 「기본」으로 보여요.

## 2. 구조

- `frontend/src/features/noticeDetail/types.ts`: `DepositConversionResponse.incompleteDirections`, `RentConditionRow.minConversion`
- `frontend/src/features/noticeDetail/mocks.ts`: 행에 `minConversion`(26A는 감액 끝 값), `MockConversionRule.incomplete`, 다산 36A를 「증액 확정·감액 미확정」으로, `findMockDepositConversion`이 `incompleteDirections`를 냄
- `frontend/src/features/noticeDetail/labels.ts`: `listRentRowNotes`가 시세 비율 단서만 냄(값 상태 문장·`amountBasisNote` 제거), `getIncompleteDirectionText` 추가, `getConversionStateText` 삭제
- `frontend/src/features/noticeDetail/components/housing/RentAmountBox.tsx`: 보증금 전환 칸을 계산 가능할 때만, 막대 아래는 미확정 방향 안내만. `isConversionLoading` prop 삭제
- `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx`: `isConversionLoading`·`hasConvertibleRow` 계산과 전달 삭제
- `frontend/src/features/noticeDetail/components/housing/DepositSlider.tsx`: 기본이 첫·끝 단계면 그쪽 끝 라벨을 「기본(굵게) / 금액」으로, 떠 있는 「기본」·눈금 생략
- 테스트: `labels.test.ts`, `RentAmountBox.test.tsx`, `likeEntry.test.ts`·`housingTypes.test.ts`(`minConversion: null`)
- Figma 06 주택 상세 확정 섹션: 「임대 조건 상자 · 증액만 확정 (시안)」 `2305:485` 추가, 화성 동탄 16A 시안의 빈 막대 칸(「보증금 전환 (기준 없음 · 막대 비활성)」)과 그 위 구분선 숨김

## 3. 코드

- **문구를 줄인 기준(11/13 사용자 결정).** 같은 상태를 금액 칸 상태어, 금액 아래 문장, 막대 아래 문장으로 세 번 말하고 있었어요. 상태는 금액 칸의 상태어(공고 미기재·추후 개별 안내·확인 중)로만 말하고, 전환할 수 없으면 칸째 빼요.
  - 금액 아래: 「공고문에 금액이 없어요…」「공급기관이 금액을 따로 알려 줘요.」「금액을 확인하지 못했어요…」와 공고 원문 단서(「청년 소득없음」 등)를 뺐어요. 시세 비율(「시중 시세 40~50%」)은 값이라 금액 칸에 안 보였을 때만 남겨요.
  - 보증금 전환 칸: A18 `AVAILABLE`이고 단계가 2개 이상일 때만 둬요. 규정 없음·기준 미확인·기본 금액 없음·불러오는 중·실패는 빈 막대와 문장 없이 칸과 구분선을 같이 빼요. 그래서 「44B는 공고문에 전환 조건이 없어요」「전환 기준을 확인하지 못했어요…」「공고 미기재 · 공급기관에 확인해 주세요.」 문구와 `getConversionStateText`가 없어졌어요.
- **부분 결과 안내.** `getIncompleteDirectionText`가 `AVAILABLE`이면서 `incompleteDirections`가 있을 때만 「감액(증액) 전환은 공고문에서 확인해 주세요.」를 만들어요. 막대 아래 남은 문장은 이것 하나예요.
- **슬라이더 끝 라벨.** `baseIndex`가 0이면 왼쪽 라벨 첫 줄이 「최소」 대신 「기본」(Caption/12 Bold), 마지막이면 오른쪽이 그렇게 돼요. 그때는 떠 있는 「기본」과 눈금을 그리지 않아 겹침이 없어요.
- **타입은 명세대로 늘리기만.** `incompleteDirections`는 방향 코드 배열, `minConversion`은 `maxConversion`과 같은 모양이고 화면에는 안 써요.
- **mock.** 다산 36A가 부분 결과 예시예요(증액 끝 6,380만, 감액 미확정). 26A는 명세 A17 예시대로 `maxConversion`·`minConversion` 값을 넣었어요.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `frontend`에서 `npx prettier --write`(바꾼 파일) → `npm run format:check` | 통과 |
| `npx eslint --no-cache src/features/noticeDetail src/features/houseLike` | 통과(exit 0) |
| `npm run lint`(`expo lint`) | 실패 4건. 전부 이 변경과 무관한 파일의 새 패키지 `import/no-unresolved`(keyboard-controller·haptics·clipboard). -764 때와 같은 로컬 resolver 문제로 CI에서는 통과했음 |
| `npm run typecheck` | 통과 |
| `npm test` | 95 suites 중 94 통과, 1032 tests 중 1031 통과. 실패 1건은 이 변경과 무관한 `schedule/ScheduleScreen.test.tsx`가 전체 실행 때만 시간 초과(124초). 단독 실행 2/2 통과 |
| 웹 mock(8087, 375×812) 다산역 행복주택 26A | 양방향: 최소 2,080만 · 기본(가운데) · 최대 4,680만, 안내 줄 없음. Figma `2167:5231`과 같음 |
| 같은 화면 36A | 증액만: 왼쪽 라벨 「**기본** / 4,280만」, 오른쪽 「최대 / 6,380만」, 아래 「감액 전환은 공고문에서 확인해 주세요.」. Figma `2305:485`와 같음 |
| 구리갈매 A-1블록 51A(RULE_INCOMPLETE) | 금액 2,480만 원 / 27만 원 아래 바로 「공고문에서 보기」. 보증금 전환 칸·문장 없음 |
| 같은 화면 55A(추후 개별 안내) | 금액 칸 「추후 개별 안내」 아래 바로 「공고문에서 보기」. 값 상태 문장·단서 줄·보증금 전환 칸 없음 |

- 생략·실행 불가 항목과 이유: 감액만 확정(기본이 오른쪽 끝)은 mock에 없어 화면으로 보지 않았어요(같은 코드 경로 `isBaseAtMax`). Android 실기기 확인은 범위 밖.
- 최신 기준 브랜치 반영 여부: `origin/develop` f78e4c4f에서 분리, 커밋 뒤 e532a662(-778 공고 북마크 머지)로 rebase했다. `HousingDetailScreen.tsx`가 겹쳤지만 충돌은 없었고, rebase 뒤 format:check·eslint(--no-cache)·typecheck 통과, `noticeDetail`·`houseLike` 테스트 24 suites · 315 tests 통과.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 보증금 전환 칸이 응답을 받은 뒤에 생겨서, 계산 가능한 주택형은 처음 열 때 칸이 늦게 나타나며 아래 내용이 한 번 밀려요.
  - 실제 공고(화성동탄 16A 등)는 서버 재추출(-754 후속) 전까지 증액만 보일 수 있어요. 이 화면이 그 상태를 안내해요.
  - `DepositSlider`의 빈 막대 모양(단계 1개 이하)은 이제 이 상자에서 쓰지 않지만 컴포넌트 동작으로 남겨 뒀어요.
  - `npm run lint`가 로컬에서만 실패해요(위 표).
- 전달 상태: 커밋 완료(코드·문서 2개), develop 최신으로 rebase. push·MR은 허락 후 진행, 머지는 사람이.
