# S15P31A303-627 — 생활정보 출퇴근 칩과 내 장소 입력·경로 카드

## 1. 머리말

- 티켓: [S15P31A303-627](https://ssafy.atlassian.net/browse/S15P31A303-627)
- 브랜치: `feat/S15P31A303-627-commute-chip`(S15P31A303-508 브랜치 위에서 땄고, 508 머지 뒤 develop으로 옮겼다)
- 계획서: [S15P31A303-627-commute-chip.md](../../plan/frontend/S15P31A303-627-commute-chip.md)
- 한 줄 요약: 공고 상세·주택 상세 생활정보 칩 맨 앞에 「출퇴근」을 더했다.
  - 장소가 없으면 장소를 찾아 저장하고(처음이면 개인정보 고지), 있으면 장소 칩과 경로 카드를 보인다.
  - 앱에 장소 검색이 없어 BE에 카카오 로컬 검색 API(U10)를 더했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/.../member/infrastructure/client/KakaoLocalClient`·`KakaoLocalException`(새) | 카카오 로컬 키워드 검색 호출과 응답 변환 |
| `backend/.../member/infrastructure/config/KakaoLocalProperties`·`KakaoLocalClientConfig`(새) | `oinkoink.kakao-local.*`(주소·키·시간 제한) |
| `backend/.../member/application/PlaceSearchService`·`dto/response/PlaceSearchResponse`·`exception/PlaceSearchUnavailableException`(새) | 검색 흐름과 503 예외 |
| `backend/.../member/domain/place/MemberPlace` | 국내 좌표 범위 `isDomestic`(검색 결과 거르기에 씀) |
| `backend/.../member/presentation/PlaceApi`·`PlaceController`·`PlaceExceptionHandler` | `GET /api/me/places/search`(U10), 503 `PLACE_SEARCH_UNAVAILABLE` |
| `backend/src/main/resources/application.yml`, `application-test.yml` | `oinkoink.kakao-local.*`. 키는 `KAKAO_LOCAL_REST_API_KEY`, 없으면 `KAKAO_CLIENT_ID` |
| `frontend/src/features/commute/`(새) | 타입·API·쿼리 키·훅(`useMyPlaces`·`useCommuteRoute`·`usePlaceSearch`)·mock·화면 문장(`commuteDisplay`)·컴포넌트(`CommutePanel`·`CommuteRouteCard`·`PlaceAddSheet`) |
| `frontend/.../housing/NearbyCategoryChips.tsx` | 종류 칩 앞 칩(`leadingChip`) |
| `frontend/.../housing/ComplexExplorer.tsx` | 좌표 있는 단지에 「출퇴근」 칩, 고르면 `CommutePanel` |
| `frontend/src/api/mocks/index.ts` | U6·U7·U9·U10·A29 mock 경로 |
| `frontend/src/features/auth/termContents.ts`·테스트 | 처리 위탁에 「주식회사 카카오 — 출퇴근 장소 검색(검색어만)」 |
| 테스트 | BE `KakaoLocalClientTest`(3개), `PlaceIntegrationTest`(1개 더함), `OpenApiDocumentationTest` 경로 수 +1(develop 70 → 71). FE `commuteDisplay.test.ts`(7개), 약관 테스트 1줄 |
| 문서 | API 명세 U10 절·엔드포인트 표·변경 이력·고지 문구, `domain/README.md`, `infra/deploy/README.md`(선택 env) |

## 3. 코드

- **장소 검색은 BE를 거친다**
  - 카카오 REST 키를 앱 번들에 넣지 않으려고 BE가 대신 부른다.
  - 11/10에 카카오 로컬 키워드 검색 1건(「역삼역」)을 실제로 불러 응답 모양을 확인했다.
  - 키는 따로 줄 수 있고(`KAKAO_LOCAL_REST_API_KEY`), 없으면 로그인용 REST 키를 쓴다. 그 키로 로컬 API가 막혀 있으면 카카오 콘솔에서 「카카오맵」을 켜야 한다.
  - 실패는 빈 목록으로 바꾸지 않고 503으로 알린다. 「결과 없음」과 「검색 못 함」을 FE가 다르게 보여 주기 위해서다.
  - 검색어는 회사 이름일 수 있어 로그에 남기지 않는다.
  - 국내 좌표 밖의 결과는 저장(U7)할 수 없어서 미리 뺀다. 범위는 `MemberPlace.isDomestic` 한 곳에 둔다.
- **진행 중인 백엔드 리팩터링에 맞춘 것**(11/10 재현님 요청)
  - 패키지 배치(436)와 모듈 순서(443·ADR 0017)를 따랐고, `member` 밖을 참조하지 않는다.
  - 429(null 계약) 대상인 `KakaoAuthClient`·`KakaoProperties`는 고치지 않고, 검색 설정과 클라이언트를 따로 두었다.
  - 441(예외 base 클래스와 핸들러 축소)이 옮길 대상이 한곳에 모이도록, 새 예외 하나를 508의 `PlaceExceptionHandler`에서 변환한다.
  - 공용 파일 수정은 OpenAPI 경로 수, `domain/README.md` 한 줄, yml로 줄였다.
- **FE 화면**
  - `ComplexExplorer`는 공고 상세와 주택 상세가 같이 써서 두 곳에 함께 생긴다.
  - 「출퇴근」 칩은 좌표가 있는 단지에만 붙고, 고르면 지도는 두고 아래 카드만 바꾼다.
  - 칩은 종류 칩 맨 앞에 둔다(11/10 재현님 요청으로 끝에서 옮김).
  - 경로 카드는 재현님 참고 화면을 따른다.
    - 「최소 시간 | 요금」, 「직장까지 n분 걸려요」, 「환승 n회 · 도보 n분」
    - 구간 막대: 도보는 회색, 탈것은 노선 색. 0분 구간도 보이게 1분으로 센다.
    - 구간 목록: 수단, 노선 배지, 시작 이름
  - 노선 배지는 「간선:472」 → 「472」, 「수도권9호선(급행)」 → 「9호선(급행)」으로 줄인다.
  - 장소 추가 시트
    - 이름: 「직장」·「학교」·직접 입력. 이미 쓴 이름은 「(저장됨)」으로 막는다.
    - 검색 결과에서 하나를 고른다.
    - 처음 저장이면 고지 문구를 보이고 버튼을 「확인하고 저장」으로 바꾼다.
    - 409(이름 겹침·5개 초과)는 서버 문구를 그대로 보인다.
  - 장소 칩을 길게 누르면 지우기 확인(`DeleteConfirmDialog`) 뒤 U9를 부른다.
  - 경로는 같은 입력이면 같은 결과라 POST지만 조회처럼 10분 캐시한다(BE 캐시와 같은 시간).
- **고지 문구를 고쳤다**: 「내 정보에서 언제든 지울 수 있어요」를 「장소 칩을 길게 누르면 언제든 지울 수 있어요」로 바꿨다. 이번 범위에 내 정보 화면의 장소 관리가 없어서다(명세·계획서도 같이 고침).
- **가독성**
  - 화면 문장과 계산은 `commuteDisplay.ts`에 모아 단위 테스트했다. 컴포넌트는 그리기만 한다.
  - 남은 한계: `PlaceAddSheet`가 이름 고르기·검색·고지·저장을 한 컴포넌트에 둔다. 단계가 늘면 나누는 편이 읽기 쉽다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 카카오 로컬 키워드 검색 실제 1건(「역삼역」, AI 쪽 REST 키) | 200, 장소 3개(이름·도로명주소·좌표·분류) |
| 로컬 백엔드(8080, 이 브랜치, 카카오 키 넣음)에서 U10 실제 3건(「삼성전자 서초사옥」·「건국대학교」·「역삼역」) | 모두 200. 장소 이름·분류·도로명주소·좌표가 오고, 1순위가 찾던 곳(삼성전자빌딩, 건국대학교 서울캠퍼스, 역삼역 2호선) |
| `backend/`에서 `./gradlew test --tests` 검색·통합·OpenAPI·패키지·의존 규칙 | 통과 |
| `./gradlew build` | 성공. 테스트 1386개 통과(Checkstyle·NullAway·ArchUnit 포함) |
| `frontend/`에서 `npx jest` | 51개 파일, 658개 통과 |
| `npx tsc --noEmit`, `npx expo lint`, `npx prettier --check src` | 통과 |
| 8081(mock, 모바일 크기)에서 경기행복주택 공고 → 주택 탭 → 단지 위치 「출퇴근」 | 장소 없음 안내 → 장소 추가(「강남」 검색, 처음 저장 고지, 「확인하고 저장」) → 「직장까지 45분 걸려요」 경로 카드(요금·구간 막대·구간 목록). 두 번째 장소는 고지 없이 「저장」, 「직장(저장됨)」 막힘, 경로 없음 문구. 「출퇴근」 칩이 종류 칩 맨 앞 |
| 508 머지 뒤 develop(`1d0a1907`)으로 옮긴 다음 `./gradlew build`, `frontend/`에서 `npm ci`, `npx jest`, `npx tsc --noEmit`, `npx expo lint`, `npx prettier --check src` | BE 성공(테스트 1412개 통과, OpenAPI 경로 수 71). FE 52개 파일 661개 통과, 나머지 통과 |

- 생략·실행 불가 항목과 이유
  - 장소 칩 길게 눌러 지우기: 브라우저 도구로 길게 누르기를 흉내 낼 수 없어 화면에서 확인하지 못했다(mock 삭제 함수는 경로 표에 있다).
  - 실 API 화면(로컬 백엔드 + 에뮬레이터/Expo Go): 웹은 서버 CORS가 없어 실 API를 부를 수 없다. 508 로컬 확인에서 A29·U6~U9는 실제로 불렀다.
  - 서버의 카카오 키(`KAKAO_CLIENT_ID`)로 로컬 검색이 되는지는 배포 뒤 확인한다.
- 최신 기준 브랜치 반영 여부: 508 머지 뒤 이 브랜치의 커밋 7개만 `origin/develop`(`1d0a1907`) 위로 옮겼다(`git rebase --onto`).
  - `OpenApiDocumentationTest` 경로 수가 충돌했다. develop(598·599·534·508) 확인을 다 살리고 경로 수를 71로 맞췄다.
  - 옮긴 뒤 BE·FE 검사를 다시 돌렸다(위 표 마지막 줄).

## 5. 남은 것·위험

- **미충족 완료 기준**
  - 실 API로 화면 확인(에뮬레이터·Expo Go)
  - 리뷰와 develop Merge
- **508 머지 의존**: 이 브랜치는 508 위에 있다. 508이 먼저 머지돼야 MR을 develop으로 열 수 있다.
- **서버 설정(재현님)**: `TMAP_APP_KEY`(508)에 더해, 카카오 로그인 키로 로컬 검색이 막히면 `KAKAO_LOCAL_REST_API_KEY`를 넣거나 콘솔에서 「카카오맵」을 켠다.
- **로그인 전**: 출퇴근 칸은 `/me` API를 불러서, 로그인하지 않은 상태로 보면 「내 장소를 불러오지 못했어요」가 나온다. 지금 공고 상세는 로그인 뒤에만 들어온다.
