# S15P31A303-785 — 단지·사진·평면도 연결을 저장된 키로 바꾸기

## 1. 머리말

- 티켓: [S15P31A303-785](https://ssafy.atlassian.net/browse/S15P31A303-785)
- 브랜치: `feat/S15P31A303-785-complex-links-api`
- 계획서: [S15P31A303-785-complex-links-api.md](../../plan/backend/S15P31A303-785-complex-links-api.md)
- 한 줄 요약: A15 모집단위·A28 단지·A30 평면도에 기관 단지 순번(`complexIndex`)을 내리고, FE·찜이 이름 대신 이 순번으로 단지를 잇는다.
  - 단지가 여럿인 LH 공고도 단지마다 사진이 나온다.
  - 주택형 키는 [S15P31A303-799](https://ssafy.atlassian.net/browse/S15P31A303-799)로 나눴다(11/14 재현님 확인).

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| BE `notice/detail/application/NoticeQueryRepository.java`, `infrastructure/JdbcNoticeQueryRepository.java` | `RecruitUnit.complexIndex`: `recruitment_unit_complex_link` → `notice_complex.complex_order` |
| BE `notice/detail/application/NoticeComplexQueryRepository.java`, `infrastructure/JdbcNoticeComplexQueryRepository.java` | `NoticeComplex.complexIndex`, `ComplexImage.complexName` |
| BE `notice/detail/domain/ComplexPhotoRule.java` | 단지 하나의 사진을 고르는 `findPhotoIndex(단지 수, 단지명, 이미지 단지명, 분류)`. 옛 2인자 메서드는 그대로 둠 |
| BE `notice/detail/application/NoticeComplexService.java`, `NoticeDetailService.java` | A28 단지마다 사진·`complexIndex`, A15 `complexIndex` |
| BE `notice/document/…` `NoticeEvidenceQueryRepository`·`JdbcNoticeEvidenceQueryRepository`·`NoticeFileService` | A30 평면도 `complexIndex`(단지명이 글자까지 같고 그 이름 단지가 하나일 때) |
| BE 응답 `RecruitUnitsResponse`·`NoticeComplexesResponse`·`NoticeFloorPlansResponse` | `complexIndex` 칸 |
| BE `housingapplication/wishlist/application/HouseLikeService.java` | F1 `complex`: A15 `complexIndex`가 있으면 그 단지, 없으면 `ComplexMatchRule`. 사진도 단지마다 |
| FE `noticeDetail/types.ts` | `RecruitUnit`·`NoticeComplex`·`FloorPlanItem`의 `complexIndex`(선택 칸) |
| FE `complexMap.ts` `findComplexForUnit`, 부르는 곳 `housingTabList.ts`·`HousingTab.tsx`·`HousingDetailScreen.tsx` | 서버 순번이 있으면 그 단지 |
| FE `photoSlides.ts` `listUnitPlansWithComplex` | 단지 순번이 같은 평면도를 먼저 쓴다 |
| `docs/api/notice-analysis-api.md` | A15·A28·A30·F1 칸, 11/14 이력 |
| 테스트 | BE `ComplexPhotoRuleTest`·`NoticeComplexServiceTest`·`JdbcNoticeComplexQueryRepositoryTest` 등, FE `complexMap.test.ts`·`photoSlides.test.ts` |

## 3. 코드

- **단지를 가리키는 값**: 새 id 꼴을 만들지 않고 A28 목록 순번(`notice_complex.complex_order`)을 썼다.
  - AI가 단지를 0부터 이어지는 순서로 저장한다(`save_notice_complexes`의 `enumerate`).
  - FE 지도도 이미 이 순번으로 단지를 고른다.
- **A15**: 모집단위 조회에 연결 표를 LEFT JOIN 했다. 연결이 없으면 `null`이다.
- **A28 사진**
  - 단지가 하나면 지금처럼 공고 이미지 전부에서 고른다.
  - 여럿이면 이미지 문서의 단지명(783 `payload_json.complex_name`)이 그 단지 이름과 같은 이미지에서 고른다.
  - 그래서 사진을 고르려고 단지가 여럿일 때도 이미지 목록을 읽는다(지금까지는 읽지 않았다).
- **A30**
  - 평면도 단지명과 글자까지 같은 기관 단지가 하나일 때만 순번을 준다. 이름을 추측하지 않는다.
  - 같은 이름 단지가 둘이면(제천장락1) 주지 않는다.
- **찜(F1)**: A15에서 받은 모집단위의 `complexIndex`로 단지를 찾고, 없으면 지금 `ComplexMatchRule`로 잇는다.
- **FE**
  - `findComplexForUnit(complexes, unitName, complexIndex)`: 순번이 있으면 그 단지이고, 없거나 목록에 없으면 지금 이름 규칙이다.
  - 옛 응답처럼 단지에 `complexIndex` 칸이 없으면 목록 자리로 본다.
- **이름 규칙**: 지우지 않았다. SH·GH·매입과 연결하지 못한 모집단위가 쓴다. 티켓 제목의 「이름 비교 규칙 없애기」는 LH 연결이 있는 경우에만 해당한다.
- **가독성**
  - 단지 찾기를 `NoticeComplexes.findComplex`로 모았다. 「연결 → 이름」 순서를 한 메서드에서 읽을 수 있다.
  - 사진 고르기는 domain 규칙(`ComplexPhotoRule`)에 두고, 서비스는 이미지 목록만 넘긴다.
  - `ComplexPhotoRule`에 메서드가 둘이 됐다. 옛 메서드는 새 메서드를 부르는 얇은 겉면이다. 지금 부르는 곳은 테스트뿐이라, 다음에 정리할 수 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/`에서 `./gradlew test` | 1694 tests, 실패 0 |
| `./gradlew checkstyleMain checkstyleTest` | 통과(긴 줄 넷을 고친 뒤) |
| 고친 뒤 관련 테스트 다시(`*NoticeComplex*`·`*NoticeFileFloorPlan*`·`*HouseLike*`·`*ComplexPhotoRule*`·`*NoticeEvidence*`) | 85 tests, 실패 0 |
| `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check` | 통과 |
| `npx jest` | 100 suites, 1075 tests 통과 |
| 서버 읽기 전용 SQL(아래) | 아래 |

서버 데이터로 새 조회를 미리 맞춰 봤다(11/14, DB 읽기만).

| 공고 | A15 `complexIndex` | A28 단지별 사진 후보 | A30 평면도 순번 |
| --- | --- | --- | --- |
| 동탄(958) | 8/8 모집단위 | 8개 블록 모두 1~2장(지금은 단지가 여럿이라 사진 없음) | 49장 모두 단지명이 없어 `null` |
| 평택안성 리츠(61206) | 10/10(같은 블록 두 표기 모두) | 이미지 없음 | 평면도 없음 |
| 과천(20960) | 1/1 | 1장 | 7장 모두 단지명 없음 |

- LH 현재 공고 평면도 167장 중 단지명이 있는 것은 43장이고, 그중 42장이 기관 단지명과 글자까지 같다.

전체 공고 비교(11/14, 읽기 전용). 기관 단지가 있는 현재 공고 74건(LH 69, GH 4, SH 1)에서, 지금 규칙과 이번 변경이 고르는 단지·사진을 모집단위마다 비교했다.

| 대상 | 같음 | 새로 이어짐 | 다른 단지로 바뀜 | 서버 연결 없음(지금 그대로) |
| --- | ---: | ---: | ---: | ---: |
| 화면(FE `findComplexForUnit`) | 108 | 20 | **0** | 87 |
| 찜 카드(BE `ComplexMatchRule`) | 122 | 6 | **0** | — |

- 지금 규칙이 이은 단지를 서버 연결이 다른 단지로 바꾸는 경우는 없다. 바뀌는 것은 지금 못 잇던 모집단위가 이어지는 쪽뿐이다.
- 화면에서 새로 이어지는 20개
  - 평택안성 리츠(61206) 16개: 「고덕 A-10」·「평택고덕7 (A-10BL)」 → 「평택고덕AB-10」 등
  - 원주(21011) 2개: 「원주태장8」 → 「원주태장8 영구임대」
  - 대구신서·경산(21018) 2개: 「경산삼주봉황1·2」 → 「…1차·2차」
- 단지 사진: 23개 단지가 새로 생긴다. 지금 사진이 있는 14개 단지는 그대로다.
  - 새로 생기는 공고 8건: 동탄 8/8, 창원 3/3, 경주·영천 3/4, 광주우산·영광단주 2/2, 양산 2/2, 원주 2/3, 춘천·철원 2/3, 대구신서·경산 1/4
- 생략·실행 불가 항목과 이유
  - 배포 화면은 머지 뒤에 본다.
  - 로컬 웹은 서버에 CORS가 없어 실 API를 부를 수 없다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `6190bdba`에서 땄다. push 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「동탄처럼 다단지 공고에서 다른 단지 사진·평면도가 섞이지 않는 것을 확인한다」
    - 사진은 단지마다 고르게 됐다.
    - **평면도는 아직이다.** 동탄 평면도는 단지명 없이 저장돼 있어(49장) 어느 블록 것인지 알 수 없다. 화면은 지금처럼 주택형으로만 거른다. 평면도 문서에 단지명을 붙이는 것은 수집 쪽 일(787)이다.
  - 「A17 … 주택형 키」·「단지별 일정」: 799로 나눴다.
  - 배포 화면 확인, 리뷰와 develop Merge
- 위험
  - 동탄처럼 단지가 여럿인 LH 공고(25개)는 주택 상세·찜 카드에 단지 사진이 새로 나온다. 시연 화면이 바뀐다.
  - 연결이 없는 모집단위는 지금 이름 규칙 그대로라 화면이 나빠지지는 않는다.
  - 784의 블록 숫자 제외 규칙 때문에, 지금 FE 이름 규칙이 잇던 단지 중 서버가 잇지 않은 것(지명만 같은 다른 블록)은 이름 규칙으로 다시 이어질 수 있다. 서버 연결이 없으면 이름 규칙을 쓰기 때문이다.
