# S15P31A303-737 — [BE][NTC] 단지 위치 API에 단지 사진 더하기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-737
- 브랜치: `feat/S15P31A303-737-complex-photo` (`origin/develop` e9b38f9c 기준)
- 크기: 보통(API 응답 칸 하나 추가, 하위 호환)
- 완료 기준:
  - [ ] A28 단지에 `photo`(fileId·label·url·expiresAt, 없으면 null)가 오고, F1 `complex.photo`와 같은 사진이다
  - [ ] 명세 A28 절·변경 기록과 OpenAPI 예시가 바뀌었다
  - [ ] BE 테스트가 통과한다

## 왜 필요한가

QA 피드백(11/12)은 「매물 사진 묶음에 평면도도 함께」다. FE 짝 티켓 -739는 주택 상세 위쪽의 집 아이콘 자리를 [단지 사진, 평면도…] 넘겨보기로 바꾼다. 평면도는 A30(-628)에 이미 있지만, 단지 사진은 찜 F1 `complex.photo`(-608)에만 있다. 그래서 주택 상세가 이미 부르는 A28에 같은 사진을 싣는다. 외부 API·LLM 호출은 없고, 이미 받은 LH 단지 이미지 행만 읽는다.

## 할 일 — 파일 단위

- `backend/.../notice/detail/application/dto/response/NoticeComplexesResponse.java`
  - `Complex` 끝에 `@Nullable Photo photo`를 더한다.
  - `Photo(fileId, label, url, expiresAt)` record를 새로 만든다. 모양은 F1 `HouseLikesResponse.Photo`와 같다.
  - wishlist의 DTO를 notice가 가져다 쓰지 않도록 notice 쪽에 따로 둔다.
- `backend/.../notice/detail/application/NoticeComplexService.java`
  - `findComplexImages`를 읽고 `ComplexPhotoRule.findPhotoIndex`로 사진을 고른다. 단지가 하나인 공고만 해당하며, 전경사진을 먼저 보고 없으면 단지조감도를 쓴다.
  - 고른 사진은 `FileUrlSigner`로 서명해 그 단지에 싣는다. 서명 설정이 없으면 url·expiresAt이 null이다.
  - 다른 단지와 사진이 없는 공고는 `photo: null`이다.
- `HouseLikeService`는 고치지 않는다. 같은 규칙을 쓰고, 서명하는 네 줄만 두 곳에 있게 된다.
  - 다른 세션의 -736이 `HouseLikeService`를 고치고 있어 충돌을 피하려는 것이다.
- `backend/src/test/.../notice/detail/application/NoticeComplexServiceTest.java`
  - 단지 하나 + 전경사진이면 photo가 오는지 확인한다.
  - 단지가 여럿이면 null인지 확인한다.
  - 사진 분류가 없으면 null인지 확인한다.
  - 서명이 비면 url null인지 확인한다.
- 컨트롤러 테스트·OpenAPI 예시(`NoticeDetailControllerTest`, A28 예시가 있는 곳): 예시 JSON에 `photo`를 넣는다.
- `docs/api/notice-analysis-api.md`
  - A28 절에 `photo` 칸 설명과 예시를 넣는다.
  - 변경 기록에 한 줄을 남긴다. 칸 추가라 하위 호환이다.
- `backend/.../notice/README.md`: A28 줄에 단지 사진을 덧붙인다.

## 검증 — 단계 → 확인 방법

- 단위·통합 테스트 → `cd backend && ./gradlew checkstyleMain checkstyleTest test`
- OpenAPI 경로·예시 → `OpenApiDocumentationTest` 통과
- 배포 뒤 실서버 A28 확인 → 재현님이 한다. 단지 하나인 LH 공고(예: 과천 S12)에서 `photo.url`이 열리는지 본다.

## 하지 않을 것

- SH·GH 단지 사진 수집(출처·이용 조건 미확인, -636과 같음)
- 단지가 여럿인 공고에서 이미지를 단지별로 나누기(이미지 행에 단지 표시가 없음)
- 단지 사진을 여러 장 내리기. 규칙 그대로 한 장만 내린다.
- F1·`HouseLikeService` 변경

## 열린 질문

- 없음. 사진 고르기는 -608 규칙을 그대로 쓴다.
