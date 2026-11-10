# S15P31A303-608 — LH 찜 카드에 단지 생활환경·사진 붙이기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-608 (11/10 범위 조정: LH 공고부터. SH·GH는 S15P31A303-636, 백로그)
- 브랜치: `feat/S15P31A303-608-lh-house-like-environment` (develop 0bc4c01에서 분기, 커밋 뒤 31d52f0으로 rebase)
- 계획서: [S15P31A303-608-lh-house-like-environment.md](../../plan/backend/S15P31A303-608-lh-house-like-environment.md)
- 한 줄 요약: F1 찜 카드에 `complex` 칸을 더했다. 찜한 주택(모집단위)을 기관 단지(A28)에 이어 단지 이름·주소·좌표, 주변 시설 종류별 가장 가까운 곳(어필 한 마디 재료), 단지 사진 한 장을 싣는다. 평면도는 싣지 않고 A30(-628)을 FE가 `complex.name`·`houseType`으로 골라 쓴다.

## 2. 구조

| 계층 | 파일 | 무엇 |
| --- | --- | --- |
| notice domain | `ComplexMatchRule`(새) | 모집단위 이름 → 기관 단지 순번. 지명(FE `findComplexForUnit`과 같은 규칙) → 단지 하나뿐 → 블록 코드 순으로 하나만 고른다(D1·D5) |
| | `ComplexPhotoRule`(새) | 받은 이미지 중 단지 사진 순번. 공고의 단지가 하나일 때만, 전경사진 → 단지조감도(D3) |
| notice application·infrastructure | `NoticeComplexQueryRepository.findComplexImages`·`ComplexImage`, `JdbcNoticeComplexQueryRepository`(심재현 -505 코드에 메서드 추가) | 공고 버전의 받은 이미지 문서(분류 이름 있는 이미지 파일), 저장 순서. 고르기는 하지 않는다 |
| housingapplication application | `HouseLikeService`(고침) | F1 조립 때 공고의 기관 단지·이미지를 한 번 읽고, 두 규칙으로 모집단위마다 단지를 잇고 사진을 고른다. 사진은 `FileUrlSigner`로 서명한다 |
| | `HouseComplexAssembler`(새) | A28 단지 → F1 `complex` 칸. 주변 시설은 종류마다 가장 가까운 1곳만 남긴다(D2) |
| | `dto/response/HouseLikesResponse`(고침) | `Like` 끝에 `complex`, 새 `Complex`·`NearbySummary`·`Photo` |
| presentation | `api/HouseLikeApi`·`HouseLikeExamples`(고침) | F1 설명·예시에 `complex` |
| 테스트 | `ComplexMatchRuleTest`·`ComplexPhotoRuleTest`·`HouseComplexAssemblerTest`(새), `JdbcNoticeComplexQueryRepositoryTest`·`HouseLikeIntegrationTest`·`HouseLikeControllerTest`(고침) | 아래 4절 |
| 문서 | `docs/api/notice-analysis-api.md`, `notice/README.md`, `domain/README.md`, 계획서 | F1 「단지 칸 `complex` (-608)」 절(필드·잇기 규칙·사진 고르기), FE 연동 메모 04·04-1, 변경 이력 |
| FE 인계 | `docs/handoff/S15P31A303-608-fe-guide.md`(새), `S15P31A303-534-fe-guide.md`(고침) | FE(-560·-561)가 이 문서만 보고 붙일 수 있게: 화면별 쓰임, TS 타입, 어필 한 마디 비교 규칙·문장 예시, 사진 만료·A9, 평면도 대체(-628), 출퇴근(A29), `null` 경우 표, 확인할 개발 공고, 목 데이터, 체크리스트 |

DB 스키마 변경은 없다. A28·A15·A9 응답도 그대로다.

## 3. 코드

### 결정(계획서 D1~D5, 11/10 지영 확인)

- D1 잇기 규칙: FE 규칙 그대로 + 블록 코드로 가르기. D2 생활환경: 종류별 요약(가장 가까운 1곳). D3 사진: 단지가 하나인 공고만, 전경사진 → 단지조감도 첫 장, 서명 주소까지. D4 평면도: F1에 싣지 않는다(A30을 FE가 고름). -628이 머지된 뒤(11/10) 다시 물어 FE에 맡기기로 확인했다(지영). 고르는 규칙은 -628 FE `floorPlans.ts` 그대로이고, F1 `complex.name`으로 같은 지명 단지를 걸러 내는 단계만 FE 안내 5-1절에 더했다. D5 규칙 위치: notice 모듈 domain.
- -628 머지를 기다리지 않는다(11/10 지영). 고치는 파일·명세 절이 겹치지 않는다.

### 흐름(F1)

1. 지금까지처럼 보이는 찜·A15 모집단위·A17 행을 읽는다.
2. `getNoticeComplexes`: 공고 버전의 기관 단지(`findComplexes`)와 받은 이미지(`findComplexImages`)를 한 번 읽는다. `ComplexPhotoRule`이 고른 이미지를 서명해 그 단지 사진으로 둔다(단지가 하나인 공고만).
3. 찜마다 A15 모집단위 `name`으로 `ComplexMatchRule.findComplexIndex` → 단지가 있으면 `HouseComplexAssembler.toComplex`.
4. 기관 단지 목록이 없는 공고(SH·GH·매입·전세임대)는 1번 조회가 빈 목록이라 모든 찜이 `complex: null`이다.

### 계획과 달라진 것

- D1 3단계를 「지명이 여럿 맞으면」에서 「지명이 여럿 맞거나 지명으로 못 고르면」으로 넓혔다. 이름이 블록 코드뿐인 모집단위(화성동탄 「A53블록」)도 블록으로 단지 하나를 고를 수 있다. 블록이 같은 단지가 딱 하나일 때만 고르므로 「잘못된 단지보다 없는 편」 원칙은 같다.
- Swagger F1 설명·예시에 `complex`를 더했다(계획 할 일에 없던 것, 문서와 응답을 맞춤).

### 백엔드 규칙 검토 (11/10 커밋 전, 지영님 요청)

`backend/AGENTS.md`(DDD·패키지·의존·Null·설정·ADR), `function-naming.md`, `readability.md`, ADR 0015·0017과 바뀐 코드 전체를 대조했다. 이 브랜치를 만든 뒤 develop에서 규칙 문서·구조 테스트는 바뀌지 않았다(새 ADR 0023은 B14라 무관).

| 관점 | 규칙 | 처음 코드 | 조치 |
| --- | --- | --- | --- |
| DDD 규칙 위치 | 업무 규칙은 domain, JSON 변환·DB 매핑은 infrastructure | 사진 고르기가 흩어져 있었다: 「어떤 분류가 사진이고 전경사진이 먼저」는 SQL(`in (…)`, `order by case …`), 「단지가 하나일 때만」은 서비스 | **고침**: notice domain `ComplexPhotoRule`로 모았다. 저장소는 받은 이미지 문서를 저장 순서대로 읽기만 한다(`findComplexPhotos` → `findComplexImages`) |
| DDD 규칙 위치 | 〃 | 「모집단위 ↔ 기관 단지」 잇기는 처음부터 notice domain `ComplexMatchRule` | 맞음. 공고 데이터끼리의 관계라 -636·주택 상세도 쓸 수 있다 |
| `*Assembler` | static 변환, 생성자 막음, 같은 입력이면 같은 결과라 mock 없이 값으로 테스트 | `HouseComplexAssembler`에 테스트가 없었다 | **고침**: `HouseComplexAssemblerTest`(가장 가까운 1곳, 반경 대체, 좌표·주변 시설 없음, 사진 그대로) |
| 가독성 | 줄 수만 줄이는 보조 메서드를 늘리지 않는다 | `ComplexMatchRule.allIndexes`(0..n 목록 만드는 private 메서드) | **고침**: `IntStream.range(…).boxed().toList()` 한 줄로 바꾸고 메서드를 지웠다 |
| 의존 | 앞 순서 모듈만 | housingapplication → notice(application·domain)만 | 맞음(`DependencyRulesTest` 통과) |
| 하위 패키지 | 조회 계약은 application 루트, 결과 타입은 계약 안 | `findComplexImages`·`ComplexImage`를 기존 A28 계약 안에 둠 | 맞음(`PackagePlacementRulesTest` 통과) |
| 이름 | `find` Optional·목록, `get` 늘 값, 조회 필드는 `QueryRepository`로 끝, 화면 이름 금지 | `findComplexIndex`·`findPhotoIndex`(OptionalInt), `findComplex`(Optional), `findComplexImages`(목록), `getNoticeComplexes`(늘 값). 필드 `complexQueryRepository`·`fileUrlSigner`. 「월드컵」 없음 | 맞음 |
| Null | 실제 null 위치에 `@Nullable`, 지역 변수에는 달지 않음 | 응답 칸·인자만 표시. 스트림 `map(NoticeComplex::name)`은 JSpecify 제네릭 검사 때문에 `<@Nullable String>map`으로 타입을 적었다 | 맞음(NullAway 통과) |
| 시각 | 주입한 `Clock` | 서명 만료 시각은 기존 `FileUrlSigner`(Clock 주입)가 만든다 | 맞음 |
| ADR | 저장 방식·구조 선택은 ADR | 저장 변경 없음. 「BE가 모집단위와 단지를 잇는다」는 -505의 「서버는 잇지 않는다」(Jira 결정, ADR 아님)를 F1에 한해 바꾼 것이라 계획서·명세·Jira에 남겼다 | 새 ADR 없음 |

### 가독성 검토

- `findLikes`는 「찜 → 모집단위 → 단지 목록 → 카드」 순서가 그대로 읽힌다. 카드 만드는 람다만 블록으로 풀어 모집단위·행·단지를 이름 붙인 지역 변수로 받는다.
- 잇기 규칙의 세 단계를 클래스 Javadoc 번호 목록과 메서드 순서로 맞췄다. 블록 코드 정규식은 예시(B-4·Aab1·RH10-2)를 주석에 둔다.
- 사진 고르기는 「무엇을 읽나(저장소) / 무엇을 고르나(`ComplexPhotoRule`) / 어떻게 내리나(서명, 서비스)」로 나뉘어 각각 한 곳에서 읽힌다.
- 남은 한계: `Like` record 칸이 11개다(필드별 한 줄). `HouseLikeService`에 생성자 인자가 7개가 됐다. 단지 칸 변환은 `HouseComplexAssembler`로 빼서 서비스가 더 길어지지 않게 했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "*ComplexMatchRuleTest"` | 6개 통과 |
| 관련 테스트(`*HouseLike*`·`ComplexMatchRuleTest`·`JdbcNoticeComplexQueryRepositoryTest`·`NoticeComplexServiceTest`·`*SavedHouse*`·`PackagePlacementRulesTest`·`DependencyRulesTest`) | 통과(HouseLikeIntegrationTest 9·HouseLikeControllerTest 3·JdbcNoticeComplexQueryRepositoryTest 4 포함) |
| `./gradlew build` 1차 (develop 0bc4c01, Docker) | `BUILD SUCCESSFUL in 2m 58s`, 테스트 1457개 실패·오류 0 |
| `./gradlew build` 2차 (Swagger 예시·설명 고친 뒤, develop 0bc4c01 그대로) | 1차는 Checkstyle 줄 길이(예시 Javadoc 한 줄) 실패 → 줄을 나눈 뒤 `BUILD SUCCESSFUL in 3m 10s`, 테스트 1457개 실패·오류 0 |
| `./gradlew build` 3차 (커밋 전 규칙 검토 반영: `ComplexPhotoRule`·`findComplexImages`·`HouseComplexAssemblerTest`) | `BUILD SUCCESSFUL in 3m 18s`, 테스트 1464개 실패·오류 0(`ComplexPhotoRuleTest` 4·`HouseComplexAssemblerTest` 3 늘어남). 로컬 실제 호출은 검토 전 코드로 했다. 사진을 고르는 결과는 같고(전경사진 → 단지조감도, 단지 하나만) 같은 흐름을 통합 테스트가 다시 확인했다 |
| `./gradlew build` 4차 (커밋 4개 뒤 develop 31d52f0으로 rebase) | `BUILD SUCCESSFUL in 3m 35s`, 테스트 1521개 실패·오류 0. develop의 -628(A30 평면도)·-612·-637 테스트가 늘었다 |
| 개발 DB 실제 이름으로 규칙 대조(읽기만, 이 브랜치 `ComplexMatchRule`을 직접 돌림) | 찜할 수 있는 LH 공고 6건(QA 2건 포함)의 모집단위 14곳 중 13곳이 이어짐. 아래 표 |
| 로컬 실제 호출: `bootTestRun` + 샘플 SQL + 샘플 공고(N-SH428 버전 900002)에 기관 단지·이미지 행 + qx15, curl | 단지 둘: F2 두 번 → F1 두 찜이 각자 같은 이름 단지·좌표·주변 시설 요약, `photo: null`. 단지 하나 + 단지조감도·단지배치도 행: `photo`가 단지조감도(배치도 빠짐), 서명 설정이 없어 `url`·`expiresAt` `null`. A9로 같은 id를 열면 `SIGNING_UNAVAILABLE`로 일치 |

개발 DB 대조(11/10):

| 공고 | 모집단위 → 단지 |
| --- | --- |
| N-LH-0000061206 평택·안성 리츠(단지 5) | 소사벌 B-2 → 평택소사벌B-2 · 아양 B-4 → 안성아양B-4 · 아양 B-6 → 안성아양B-6 · 고덕 A-1 → 평택고덕국제화계획(A-1) · 고덕 A-10 → **없음**(기관 이름 AB-10) |
| N-LH-2015122300020897 여수미평1 | 미평주공1단지 → 여수미평1(단지 하나) |
| N-LH-2015122300020932 도청이전 RH10-2BL | (이름 없음) → 도청이전신도시 RH10-2BL(단지 하나) |
| N-LH-2015122300020960 과천 S12 | B04-1 → 과천지식정보타운 S12블록 행복주택(단지 하나, 단지조감도 있음) |
| N-LH-2015122300020995 정선사북 | 31A·44A → 정선사북 행복주택(단지 하나) |
| N-QA07·N-QA13 | 디에이치 아너힐즈·강동리엔파크 11단지 → 같은 이름 단지 |

- 통합 테스트가 보는 것: 단지 목록 없는 공고 `complex: null`, 이름으로 이은 두 단지와 주변 시설 요약(가장 가까운 곳·0곳·버스 반경 500), 주변 시설을 구하지 않은 단지 `nearby: []`, 단지가 여럿이면 사진 없음, 단지 하나면 전경사진이 단지조감도보다 먼저.
- 생략·실행 불가 항목과 이유: 실제 S3 서명 주소는 로컬에 서명 설정이 없어 보지 못했다. 서명은 A9와 같은 `FileUrlSigner`를 쓴다.
- 최신 기준 브랜치 반영 여부: develop 0bc4c01 기준으로 구현·검증하고, 커밋 4개 뒤 develop 31d52f0(-628 평면도 A30, -612 건설임대 예비입주자 안내, -637 장소 편집)으로 rebase했다. 충돌은 없었다. 겹친 파일은 API 명세(변경 이력이 -628 → -534 → -535 → -608 순, 「A30 공고 평면도」 절과 F1 절이 따로 있다)와 `notice/README.md`(-628은 일정 줄만 바꿈)이고 자동으로 합쳐졌다. 규칙 문서는 develop에서 ADR 0023(B14)만 늘었다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - SH 시연 단지(SH주택정보 맞추기·좌표·「출처: SH 서울주택정보」)와 GH → -636으로 옮김(11/10 지영).
  - 평면도를 F1에 싣는 것 → 싣지 않기로 정함(D4). A30(-628)을 FE가 고른다(FE 안내 5-1절).
  - 리뷰와 develop Merge.
- 남은 작업·위험:
  - 시연 공고 N-SH428(SH)은 -636 전까지 `complex: null`이라 월드컵 카드에 사진·말풍선이 없다. 시연을 LH 공고(평택·안성·과천 S12)나 N-QA13으로 할지는 시연 준비 때 정한다.
  - 공고의 기관 단지가 하나면 이름이 전혀 다른 모집단위도 그 단지로 잇는다(FE 주택 상세 규칙과 같음). 기관 목록이 그 공고의 단지를 다 담는다고 믿는 규칙이다.
  - 블록으로 갈리는 공고(평택·안성)에서는 찜 카드에는 단지가 나오는데 FE 주택 상세 지도·-628 평면도(같은 `getNameCore` 규칙)는 빌 수 있다. FE가 블록 코드 단계를 더하면 같아진다(FE 안내 8절).
  - 단지가 여럿인 공고는 사진이 없다(이미지가 어느 단지 것인지 저장돼 있지 않다). -628 MR 2가 평면도에 단지 이름 칸(`complex_name`)을 더하는데, 단지 이미지에도 같은 칸이 생기면 고를 수 있다.
  - `NoticeComplexQueryRepository`(심재현 -505)에 메서드를 더했다. MR에서 재현님 리뷰를 부탁한다.
  - 노션 「FE-BE API 명세서」에 F1 `complex`를 옮겨야 FE가 본다(지영님).
- 전달 상태: 커밋 5개(feat 찜 카드 단지 칸, test 규칙·단지 칸 테스트, docs 명세·FE 연동 안내, docs 계획서·결과 문서, docs rebase 뒤 검사 결과). develop 31d52f0 위. push·MR은 따로 허락을 받는다. FE 티켓(-560·-561)에 FE 안내 위치 댓글은 push 뒤 단다(지영님 요청).
