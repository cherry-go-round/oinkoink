# S15P31A303-636 — SH·GH 단지 사진·생활환경을 찜 카드에 연결

## 1. 머리말

- 티켓: [S15P31A303-636](https://ssafy.atlassian.net/browse/S15P31A303-636)
- 브랜치: `feat/S15P31A303-636-sh-gh-house-like-environment` (develop b5fec55에서 따고 4e486c13으로 최신화)
- 계획서: [S15P31A303-636-sh-gh-house-like-environment.md](../../plan/backend/S15P31A303-636-sh-gh-house-like-environment.md) (11/11 D1~D3 추천안 확정)
- 한 줄 요약: -507이 SH·GH 단지를 단지 위치 표에 넣어 F1 `complex`가 SH·GH에서도 채워진다. 숫자·영문만 다른 단지를 못 잇던 경우를 「전체 이름이 같으면 그 단지」 단계로 보완해, 개발 DB에서 N-SH428 19 → 22곳(나머지 6곳은 단지 정보 없음), GH 경기행복주택 19 → 22곳(전부)이 이어진다. SH·GH 사진은 없다.

## 2. 구조

| 파일 | 무엇 |
| --- | --- |
| `backend/src/main/java/com/oinkoink/domain/notice/domain/ComplexMatchRule.java` | 「전체 이름 같음」 단계를 맨 앞에(`findBySameFullName`·`toFullName`) |
| `backend/src/test/java/com/oinkoink/domain/notice/domain/ComplexMatchRuleTest.java` | SH·GH 실제 이름 사례 3개 |
| `backend/src/test/java/com/oinkoink/domain/housingapplication/application/HouseLikeIntegrationTest.java` | 강동리엔파크 11·14단지가 같이 있을 때 11단지 찜이 11단지에 이어지는지 |
| `backend/src/main/java/com/oinkoink/domain/housingapplication/application/dto/response/HouseLikesResponse.java`, `presentation/api/HouseLikeApi.java` | 「SH·GH는 null」 설명을 고침(문서만) |
| `backend/src/main/java/com/oinkoink/domain/notice/README.md` | `ComplexMatchRule` 설명에 전체 이름 단계 |
| `docs/api/notice-analysis-api.md` | F1 `complex` 설명, 잇기 1단계, 사진(SH·GH 없음), 개발 DB 이어짐 수, 변경 기록 |
| `docs/handoff/S15P31A303-608-fe-guide.md` | SH·GH 행, 잇기 단계, 개발 서버 SH·GH 공고 표, 체크리스트 |
| `docs/plan/backend/S15P31A303-636-sh-gh-house-like-environment.md` | 계획서 |

응답 칸·상태 코드는 그대로다. DB·설정 변경 없음.

## 3. 코드

### 3.1 왜 코드 변경이 작은가

-608의 F1은 기관을 가리지 않고 공고 버전의 `notice_complex`를 읽는다. -507(11/10 머지)이 SH·GH 단지를 그 표에 넣고 개발 서버에서 `fill-complexes`로 채웠으므로, 이 티켓 전에도 SH·GH 카드에 단지가 일부 붙고 있었다(N-SH428 19/28, GH 경기행복주택 19/22). 이 티켓은 못 잇는 이름을 줄이고 문서의 「LH만」을 고친다.

### 3.2 못 잇던 이유와 보완(D1)

지명 비교(-608 1단계, FE와 같은 규칙)는 한글만 남긴다. 그래서 숫자·영문만 다른 단지는 구별되지 않는다.

| 모집단위 | 지명만 보면 | 전체 이름으로 보면 |
| --- | --- | --- |
| 강동리엔파크 11단지 | 「강동리엔파크」 → 11·14단지 둘 다 | 「강동리엔파크11」 → 11단지 |
| 화성 진안1 | 「화성진안」 → 진안1·진안2 둘 다 | 「화성진안1」 |
| 평택BIX | 「평택」 → 평택BIX·평택고덕 | 「평택bix」 |
| DMC SK뷰(수색9)_ 서울리츠2호 | 단지 쪽 지명이 「뷰」 한 글자라 비교에서 빠짐 | 「dmcsk뷰수색9」 |

- 전체 이름 = 영문 소문자, 「서울리츠N호」를 빼고, 한글·영문·숫자 아닌 글자(공백·괄호·밑줄·기호)를 빼고, 상품 표기(「경기행복주택」을 먼저, 그다음 -608의 「행복주택·단지」 등)를 뺀 것. 괄호 안 글자(「(수색9)」)는 남긴다.
- 같은 전체 이름이 **딱 하나**일 때만 고른다. 둘 이상이면 기존 단계로 넘어간다(`duplicatedFullNameFallsBackToTheOtherSteps`).
- 맨 앞에 둔 이유: 전체 이름이 같다는 것은 지명 포함보다 강한 근거다. 개발 DB LH·SH·GH 이름으로 미리 돌려 보니, 지금 이어지던 주택이 다른 단지로 바뀌는 경우는 없었다(3.4).
- FE 주택 상세 지도(`findComplexForUnit`)에는 이 단계가 없다. 이 경우들은 찜 카드엔 단지가 붙고 주택 상세 지도엔 안 붙을 수 있다(FE 안내 8절).

### 3.3 사진(D2)

SH·GH는 LH 상세 API 같은 단지 이미지를 받지 않아 `photo: null`이다. SH주택정보 단지 사진은 공개 API가 아니고 이용 조건을 확인하지 못해 쓰지 않는다. N-SH428·GH 경기행복주택은 단지가 여럿이라 지금 사진 규칙(단지가 하나인 공고만)으로는 어차피 고르지 않는다. 코드 변경 없음.

### 3.4 개발 DB 이름으로 미리 돌린 결과(11/11, 읽기만)

개발 DB의 기관 단지 이름과 찜할 수 있는 모집단위 이름을 뽑아 `ComplexMatchRule`에 넣어 돌렸다.

| 공고 | 찜할 모집단위 | -608 규칙 | -636 규칙 | 못 잇는 곳 |
| --- | --- | --- | --- | --- |
| SH N-SH428 2026년 2차 행복주택 | 28 | 19 | 22 | 고덕온빛채, 방화스카이포레, 두산위브더 프레스티지(개봉동 199-4), 창경궁롯데캐슬 시그니처(삼선5), 용산데시앙포레(효창6), 백련산SK VIEW IPARK(응암10). SH주택정보에 단지가 없어 기관 단지 목록에 없다(-507 남은 것) |
| GH N-GH-839 경기행복주택 | 22 | 19 | 22 | 없음 |
| GH N-GH-843 안성공도 참아름 2단지 | 1 | 1 | 1 | 없음 |

- 새로 이어진 6곳: 강동리엔파크 11단지·14단지, DMC SK뷰(수색9), 평택BIX, 화성 진안1·진안2.
- 기존에 이어지던 곳(예: 롯데캐슬베네루체 → 고덕롯데캐슬 베네루체, 푸르내 → 강일푸르내, 성남 판교 → 성남판교테크노밸리)은 그대로다.
- 고친 규칙으로 다시 돌린 결과도 위 표와 같다. LH(기관 단지가 있는 공고 8건)는 고치기 전후 결과가 한 줄도 다르지 않았다(평택·안성 리츠 4/5 등 -608과 같음).

### 3.5 가독성 검토

- 단계 하나를 `findBySameFullName`으로 분리해 `findComplexIndex`는 「전체 이름 → 지명 → 단지 하나 → 블록 코드」 순서만 보이게 했다.
- `toFullName`과 기존 `toNameCore`는 이름과 Javadoc 예시로 차이(영문·숫자·괄호 안을 남기는지)를 드러냈다.
- 「경기행복주택」은 기존 상품 표기 목록(FE와 같은 목록)에 넣지 않고 전체 이름용 목록에만 더했다. 기존 지명 비교 결과를 바꾸지 않기 위해서다.
- 남은 한계: 「서울리츠N호」처럼 기관별 접미사가 새로 나오면 목록에 더해야 한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "*ComplexMatchRuleTest" --tests "*HouseLikeIntegrationTest" --tests "*HouseLikeControllerTest"` (첫 실행) | 통합 테스트 실패: Docker Desktop이 꺼져 있어 테스트 DB 컨테이너를 못 띄움. 규칙 단위 테스트는 통과 |
| Docker Desktop 켠 뒤 같은 명령 | 통과 |
| `./gradlew build` (develop b5fec55 위) | 성공(3분 45초). checkstyle·assemble·test, 테스트 1594개 실패 0 |
| `./gradlew build` (develop 4e486c13으로 최신화 뒤) | 성공(3분 28초). 테스트 1604개 실패 0 |
| LH 공고 이름으로 고치기 전·후 규칙 비교(읽기만) | 8개 공고 결과 같음 |
| 개발 DB 이름으로 규칙 돌리기(읽기만, 3.4) | SH 22/28, GH 22/22·1/1 |

- 생략·실행 불가 항목과 이유: 시연 공고 확인(D3)은 머지·배포 뒤 개발 서버에서 한다.
- 최신 기준 브랜치 반영 여부: develop b5fec55에서 브랜치를 땄고, 커밋 전에 develop 4e486c13(ai-worker 메모리 -651, 푸시 알림 -558)으로 최신화했다. 겹치는 파일 없음. 최신화 뒤 빌드 성공.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 시연 공고 N-SH428 찜 후보 단지로 확인(D3, 머지·배포 뒤 개발 서버 F1)
  - 리뷰와 develop Merge
- 남은 작업·위험:
  - SH주택정보에 없는 N-SH428 6개 단지는 `complex: null`이다. 시연에서 이 단지를 고르면 어필 한 마디가 없다.
  - FE 주택 상세 지도·평면도 고르기에는 전체 이름 단계가 없어 같은 주택이 찜 카드와 주택 상세에서 다르게 보일 수 있다(FE 안내).
  - SH 매입임대(수요자맞춤형)는 단지 정보가 없어 `complex: null`이다(-507 범위 밖).
- 전달 상태: 미커밋.
