# S15P31A303-751 — [FE][NTC] 주택형 찜 시트를 「완료」 때 저장하게 다듬고 찜한 주택형을 탭에 보이기

## 1. 머리말

- 티켓: [S15P31A303-751](https://ssafy.atlassian.net/browse/S15P31A303-751)
- 브랜치: `feat/S15P31A303-751-house-like-by-type`
- 계획서: [S15P31A303-751-house-like-by-type.md](../../plan/frontend/S15P31A303-751-house-like-by-type.md)
- 한 줄 요약: 주택형 찜 시트를 제목 없는 목록 + 「완료」로 바꾸고, 「완료」를 눌러야 저장·반영한다(단지 카드·주택 상세 하트 모두). 주택 상세는 찜한 주택형 탭 옆에 작은 하트를 단다. 장소 시트 제목을 18로, -746의 지도 단지 핀 집 아이콘 깨짐을 고쳤다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/housingTypes.ts`·`housingTypes.test.ts` | `findLikeHouseType`: 탭 키 ↔ 찜할 A15 주택형. 정확히 하나일 때만, 못 찾거나 여럿이면 null |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx` | 찜 목록(F1)과 탭 ↔ 찜 주택형으로 탭마다 찜 여부를 만든다. 하트는 단지 단위 그대로(시트) |
| `frontend/src/features/announcementDetail/components/housing/HouseTypeTabs.tsx` | 찜한 탭 이름 옆 남색 하트 12(나타남 0.15초 작게 → 제 크기, 사라짐 0.1초, 동작 줄이기면 페이드만) |
| `frontend/src/features/houseLike/components/HouseLikeButton.tsx` | 시트는 「완료」 때 바뀐 것만 F3 → F2 차례로. 찜하면 하트 1 → 1.2 → 1(0.15초) + 가벼운 진동. 실패 문구(한 건·일부·전부) |
| `frontend/src/features/houseLike/components/HouseTypeLikeSheet.tsx` | 제목·설명·X·아래 안내 삭제, 끄는 손잡이(`isDraggable`) · 목록 · 「완료」(56). 시트 안 임시 찜, 줄 바탕 0.15초 페이드, 찜할 수 없는 줄은 흐리게 + 「내 조건으로는 신청할 수 없어요」, 저장한 주택은 누를 때 「저장도 풀려요」 확인 |
| `frontend/src/features/houseLike/likeEntry.ts`·`likeEntry.test.ts` | 시트 줄 이름에서 「· 전용 ○㎡」 삭제(`title` 필드 삭제), `isAvailable`(그 주택형 행이 모두 내게 해당 없음이면 false), `listLikeChanges`(완료 때 더할 것·뺄 것) |
| `frontend/src/features/commute/components/PlaceAddSheet.tsx` | 제목 Title/22 → Title/18 Bold(고르는 시트 규칙) |
| `frontend/src/features/announcementDetail/complexMap.ts` | 단지 핀 물방울 CSS를 `complex-shape`에만(집 아이콘이 36×46·남색 채움이 되던 -746 버그) |
| `frontend/src/theme/spacing.ts` | `likeRowHeartBox` 40, `likeTabHeart` 12 |

## 3. 코드

- **주택 상세 하트(11/12 변경):** 처음엔 「고른 탭의 주택형만 바로 찜」으로 만들었다가, 사용자 결정으로 단지 카드와 같은 단지 단위 하트 + 주택형 찜 시트로 바꿨다. 그래서 탭에 맞는 주택형을 못 찾아 하트를 숨기는 경우는 없다.
- **탭 옆 작은 하트:** 찜(F2)은 A15 `houseTypes` 문자열, 탭은 A17 주택형 묶음 키다. 묶음 키(`getHouseTypeGroupKey`)가 같은 A15 주택형이 정확히 하나일 때만 그 탭에 하트를 단다(여럿이 맞거나 못 찾으면 작은 하트만 뺀다). 근본 원인은 서버가 A15·A17·A30·찜 주택형을 원문으로만 저장·전달해 공통 키가 없는 것이다. 백엔드 코드로 확인했다: `supply_allocation.house_type`, 임대 조건·평면도 `payload_json.house_type`, `notice_house_like.house_type`이 모두 원문이고, 찜(F2)은 `CurrentHouses.findLikedHouse`가 배정 원문과 글자가 같은지로만 본다. 정규화는 AI 판정 규칙(-667 `validate/house_types.py`)에만 있다. 실제 사례: 강동리엔파크 11단지 A17 `29` ↔ 배정 `29S`. 현상과 FE 대응을 백엔드에 공유하고 후속 구조를 논의한다.
- **「완료」 때 저장:** 시트는 열 때의 찜을 복사해 임시로만 바꾸고, 「완료」로 닫히면(닫힘 애니메이션 뒤) 바뀐 주택형만 F3 → F2 순서로 부른다. 쓸어 닫기·뒤 화면 누르기는 null을 넘겨 버린다. 새로 찜한 게 있으면 하트를 키우고 찜 직후 팝업.
- **저장한 주택(열린 질문 2 → 누를 때):** 시트에서 저장한 주택의 하트를 누르면 그 자리에서 「찜을 풀까요? 저장한 주택이에요…」를 묻고, 「찜 풀기」면 임시 목록에서 뺀다. 실제로는 「완료」 때 풀린다.
- **하트 커짐은 사용자가 찜했을 때만:** 처음 불러온 찜에 하트가 움직이지 않도록 `pulseKey`(찜에 성공할 때마다 1 늘림)가 바뀔 때만 커지고 진동한다. 진동은 -744의 `expo-haptics`이고 실패는 삼킨다.
- **찜할 수 없는 주택형:** 처음부터 A17로 안다(그 주택형 행이 모두 `appliesToMe: FALSE`). 전에는 눌러서 F2가 404일 때만 알았다. 404면 지금처럼 그 주택형을 찜할 수 없음으로 바꾼다.
- **시트 위 여백:** 끄는 손잡이 띠는 시트 위에 겹쳐 그려지므로 목록 위 여백 32(손잡이 위 8 + 4 + 20)를 시트가 둔다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 깨끗한 worktree(HEAD + 이 변경) `npm ci` → `npm run lint` → `npm run format:check` → `npm run typecheck` → `npx expo export --platform android` → `npm test -- --ci` | 모두 성공. 88개 묶음, 977개 통과(탭 ↔ 찜 주택형 3·찜할 수 없음 1·완료 때 바뀐 것 1 추가) |
| 웹 mock 주택 상세(다산역, Figma I·J·K) | 하트 「다산역 행복주택 찜하기」 → 누르면 주택형 찜 시트. 26A를 눌러도 하트는 빈 채 → 「완료」 뒤 「찜함」 + 찜 직후 팝업 + 탭 「26A ♥」. 36A 탭으로 바꿔도 하트는 채워진 채, 26A 옆 하트 남음 |
| 웹 mock 공고 상세 「주택」 탭 카드(구리갈매, Figma L) | 하트 → 제목 없는 시트(46A~59B, 금액). 51A를 눌러도 카드는 「찜하기」 그대로. 뒤 화면을 누르면 51A가 다시 빈 하트(버림). 다시 51A → 「완료」 → 카드 「찜함」 + 「찜했어요!」 |
| 웹 mock 지도 단지 핀 | 집 아이콘 18×18, 물방울 안 (9, 9), 채움 없음 · 물방울 36×46 |
| 웹 mock 콘솔 | 새로 불러온 뒤 오류 없음 |

- 생략·실행 불가 항목과 이유:
  - 안드로이드 폰(하트 커짐·진동·탭 하트 나타남): 새 빌드 뒤 -744~-746과 함께 확인한다. 웹에서는 끝난 상태만 봤다.
  - 찜할 수 없는 주택형 줄(Figma M)·저장한 주택 풀기 확인: mock에 해당 데이터가 없어 화면으로 보지 못했고, 판정은 단위 테스트로만 확인했다.
  - 장소 시트 제목 18은 정적 검사만 했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(4fe85f4f, -746 머지)에서 땄다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 동작(⑨⑫) 폰 확인: 새 빌드 뒤.
- 남은 작업·위험
  - 주택형 공통 키가 없어 탭에 맞는 찜 주택형을 못 찾는 공고는 탭 옆 작은 하트가 안 보인다(찜은 시트로 할 수 있다). 백엔드에서 A15·A17·A30·F1~F3이 같은 주택형 키를 쓰게 하는 별도 과제가 필요하다.
  - 시트 「완료」 때 여러 주택형을 차례로 부르므로, 중간에 실패하면 앞의 것만 반영된다(문구 「일부를 저장하지 못했어요」).
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
