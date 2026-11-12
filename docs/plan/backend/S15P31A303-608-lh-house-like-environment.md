# S15P31A303-608 — LH 찜 카드에 단지 생활환경·사진 붙이기

## 티켓·완료 기준

- 티켓: [S15P31A303-608](https://ssafy.atlassian.net/browse/S15P31A303-608) (11/10 범위 조정: LH 공고부터. SH·GH는 [S15P31A303-636](https://ssafy.atlassian.net/browse/S15P31A303-636), 백로그)
- 브랜치: `feat/S15P31A303-608-lh-house-like-environment` (develop 0bc4c01)
- 완료 기준(이 티켓에서 할 것):
  - [ ] F1 `likes[]`에 찜한 주택의 단지 생활환경(어필 한 마디 비교 재료)을 싣는다. 모집단위와 단지를 잇는 방법을 정한다
  - [ ] F1에 단지 사진을 싣는다(있는 공고만)
  - [ ] 평면도는 S15P31A303-628(심재현)과 겹치지 않게 정한다
  - [ ] 어필 한 마디 문장은 FE가 만든다. BE는 사실 값만 준다
  - [ ] FE-BE API 명세 「F1~F3 공고별 찜」과 FE 안내를 고친다
  - [ ] 테스트, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

이상형 월드컵 대결 카드(04-1)의 어필 한 마디(「제가 지하철역이 300m 더 가까워요!」)와 카드 사진 자리에 값이 없다. LH 공고는 AI 배치가 이미 단지 좌표·주변 시설(A28 `notice_complex`)과 단지 이미지(`notice_document`)를 모아 두었으니, 찜한 주택에 그 단지를 이어 F1 한 번으로 내린다.

### 개발 DB에서 확인한 것(11/10, 읽기만)

| 항목 | LH 현황 |
| --- | --- |
| 생활환경 | 단지가 있는 LH 공고의 단지 35곳 모두 좌표·주변 시설이 있다 |
| 찜할 수 있는 공고 | 단지도 있고 공급 배정이 있는 모집단위도 있는 공고는 6건(QA 2건 포함): 평택·안성 리츠(단지 5), 여수미평1, 도청이전 RH10-2BL, 과천 S12, 정선사북, N-QA07·N-QA13. 화성동탄·광주·인천논현·익산은 단지는 있지만 공급 배정이 없어 찜할 주택이 없다 |
| 사진 | LH 상세 API 단지 이미지가 저장돼 있다: 단지조감도 12장, 전경사진 6장(그 밖에 배치도·위치도 등). 단지 이름 칸은 없고 파일명에 블록이 들어 있다. 찜할 수 있는 공고 중 사진이 있는 곳은 과천 S12(단지조감도 1장)뿐이다 |
| 평면도 | LH 73장이 모였고(-623) 평면도 API·주택형 맞추기·주택 상세 화면은 -628(심재현, 진행 중)이 한다 |
| 이름 차이 | 「평택소사벌B-2(공임리츠) B2」 ↔ 「소사벌 B-2」, 「안성아양B-4(공임리츠) B-4」·「안성아양B-6(공임리츠) B-6」 ↔ 「아양 B-4」·「아양 B-6」, 「여수미평1」 ↔ 「미평주공1단지」 |

## 결정할 것 — 선택지와 추천

### D1. 찜한 주택(모집단위)과 기관 단지를 잇는 규칙

FE 주택 상세(A28 지도)는 이미 `findComplexForUnit`으로 잇는다. 괄호·한글 아닌 글자·「행복주택·블록·단지」 같은 말을 빼고 남은 지명이 서로 포함되는 단지가 **딱 하나**면 그 단지다. 하나도 안 맞는데 공고에 단지가 하나뿐이면 그 단지이고, 여럿이 맞으면 고르지 않는다(잘못된 위치보다 없는 편이 낫다).

| 선택지 | 내용 | 평택·안성 5곳 |
| --- | --- | --- |
| **FE 규칙 그대로 + 블록 코드로 가르기 (추천, 11/10 확정)** | 위 규칙을 BE domain으로 옮긴다. 지명이 여럿 맞거나 지명으로 못 고르면(구현 중 넓힘: 이름이 「A53블록」뿐인 모집단위) 블록 코드(`B-4`·`B4`·`A-1`을 하이픈 없이 대문자로)가 같은 단지가 하나일 때만 고른다 | 4곳(소사벌·고덕 A-1·아양 B-4·아양 B-6). 「고덕 A-10」은 기관 이름이 「AB-10」이라 안 맞아 비운다 |
| FE 규칙 그대로 | 주택 상세와 결과가 늘 같다 | 1곳(소사벌) |
| BE는 잇지 않는다 | FE가 A28을 따로 불러 같은 규칙으로 맞춘다. BE 변경이 거의 없다 | FE 규칙과 같음. 월드컵 카드마다 FE가 맞추기를 다시 한다 |

- 추천 이유: 단지가 여럿인 공고에서 같은 지명이 흔하다(고덕·아양). 블록 코드는 두 이름에 다 남아 있다.
- 대가: 블록으로 갈리는 공고에서는 주택 상세(FE 규칙)는 비고 찜 카드는 채워질 수 있다. -628 MR 2의 FE 평면도 고르기도 같은 `getNameCore` 규칙을 쓸 예정이라(-628 계획서) 같은 공고에서 평면도도 비어 보일 수 있다. FE가 나중에 블록 코드를 더하면 맞춰진다(결과 문서·FE 안내에 남김).

### D2. 생활환경을 어떤 모양으로 싣나

| 선택지 | 내용 |
| --- | --- |
| **종류별 요약 (추천)** | `complex.nearby[]`에 종류마다 `{code, label, radiusM, count, nearestName, nearestDistanceM}`. A28의 종류·순서를 그대로 쓰고 가까운 1곳만 남긴다 |
| A28 `nearby` 그대로 | 종류마다 가까운 5곳의 이름·거리·좌표까지. 카드 몇 장에 비해 응답이 크다 |
| 고정 칸 | `subwayDistanceM`·`convenienceStoreDistanceM`·`hospitalDistanceM` 같은 칸. 비교 항목을 바꿀 때마다 API를 고친다 |

- 단지 이름·주소·좌표(`latitude`·`longitude`)도 같이 싣는다. 좌표는 출퇴근 경로(A29) 출발점으로 쓸 수 있다(A29 명세 「이상형 월드컵 어필 한 마디도 같은 API를 쓸 수 있다」).
- 이어지는 단지가 없으면 `complex: null`. 단지가 있어도 주변 시설을 구하지 않았으면 `nearby: []`.

### D3. 단지 사진

| 선택지 | 내용 |
| --- | --- |
| **단지가 하나인 공고만, 한 장, 서명 주소까지 (추천)** | 단지가 하나인 공고에서 전경사진 > 단지조감도 순으로 첫 장을 그 단지 사진으로 본다. `complex.photo = {fileId, label, url, expiresAt}`. 주소는 A9와 같은 S3 서명 주소(5분)이고, 지나면 FE가 A9(`GET /files/{fileId}/access`)로 다시 받는다 |
| 파일 id만 | `photo.fileId`만 주고 FE가 A9를 카드마다 부른다 |
| 이번엔 사진 없음 | 사진은 -636에서 SH와 같이 한다 |

- 단지가 여럿인 공고는 파일명으로 단지를 고르는 규칙이 불안해서 이번엔 사진을 싣지 않는다(지금 찜할 수 있는 여러 단지 공고인 평택·안성에는 사진이 없다).
- 배치도·위치도·토지이용계획도는 사진이 아니라서 쓰지 않는다.

### D4. 평면도

| 선택지 | 내용 |
| --- | --- |
| **F1에 싣지 않는다 (추천)** | 평면도 목록 API와 「공급 주택형 ↔ 평면도 주택형」 맞추기는 -628(심재현)이 만든다. FE는 그 API를 F1 `houseType`으로 맞춰 쓴다. 같은 규칙을 두 군데 만들지 않는다 |
| F1에 평면도 파일 id를 싣는다 | -628 규칙을 기다리지 않아도 되지만 맞추기 규칙이 두 벌이 된다 |

- 추천안이면 -628 머지를 기다리지 않아도 된다. -628 MR 2는 `GET /api/notices/{noticeId}/floor-plans`를 만들고 단지·주택형 맞추기를 FE에서 한다(-628 계획서). 이 티켓과 고치는 파일이 다르다(-628: `NoticeEvidenceQueryRepository`·`NoticeFileService`·`NoticeEvidenceApi`, 이 티켓: `NoticeComplexQueryRepository`·새 domain 규칙·찜 코드). 명세도 다른 절이다(A30 평면도 / F1). → 11/10 -628 머지(A30). 평면도는 그대로 FE에 맡긴다(지영 확인). FE는 A30을 공고당 한 번 부르고 `listUnitFloorPlans` → F1 `complex.name` → `getHouseTypeKey` 순으로 고른다(FE 안내 5-1절).
- 대표 사진(주택 상세 맨 위 이미지 자리)은 -628 범위 밖이고 맡은 티켓이 없다. 이 티켓의 D3 사진은 F1 카드에만 쓴다.

### D5. 잇는 규칙을 둘 곳

| 선택지 | 내용 |
| --- | --- |
| **notice 모듈 domain (추천)** | 「공고의 모집단위 ↔ 기관 단지」는 공고 데이터끼리의 관계라 `notice/domain`에 규칙(`ComplexMatchRule`)을 둔다. 찜(housingapplication)이 쓰고, 나중에 A15·주택 상세나 -636도 같은 규칙을 쓸 수 있다. housingapplication → notice는 허용된 방향이다 |
| housingapplication domain | 찜 카드에만 쓰는 규칙으로 둔다. 다른 화면이 쓰려면 옮겨야 한다 |

## 할 일 — 파일 단위

notice 모듈(심재현 -505 코드에 메서드를 더하므로 MR에서 리뷰를 부탁한다):

- `notice/domain/ComplexMatchRule.java`(새): D1 규칙. 이름 핵심(지명) 뽑기, 블록 코드 뽑기, 모집단위 이름 → 단지 순번(없으면 비움)
- `notice/application/NoticeComplexQueryRepository.java`·`infrastructure/JdbcNoticeComplexQueryRepository.java`: 공고 버전의 받은 이미지 문서 읽기 메서드 추가. 사진 고르기(단지 하나·전경사진 → 단지조감도)는 `notice/domain/ComplexPhotoRule`(커밋 전 검토에서 SQL·서비스에서 옮김)

housingapplication 모듈:

- `application/HouseLikeService.java`: F1 카드를 만들 때 공고의 단지 목록을 한 번 읽고, 모집단위 이름(A15 `name`)으로 단지를 이어 `complex`를 채운다. 사진은 D3 규칙으로 고르고 `FileUrlSigner`로 서명한다
- `application/dto/response/HouseLikesResponse.java`: `Like`에 `@Nullable Complex complex` 추가. `Complex(name, address, latitude, longitude, nearby, photo)`, `NearbySummary(...)`, `Photo(fileId, label, url, expiresAt)`
- 필요하면 F1 조립을 서비스에서 떼어 읽기 쉽게 정리한다(같은 동작)

테스트:

- `notice/domain/ComplexMatchRuleTest`: 개발 DB 실제 이름(평택·안성 5곳, 여수미평1, 이름 없는 모집단위, 단지 하나, 여럿이 맞음)
- `HouseLikeIntegrationTest`(또는 새 통합 테스트): 샘플 공고에 단지·사진 행을 넣어 F1 `complex`·`photo`, 단지 없는 공고는 `null`
- `HouseLikeControllerTest`: 새 칸 JSON 모양
- 기존 F1~F6 테스트가 그대로 통과

문서:

- `docs/api/notice-analysis-api.md`: 「F1~F3 공고별 찜」 Response·필드 표·FE 연동 메모(04-1 어필 한 마디·카드 사진), 변경 이력
- `docs/handoff/S15P31A303-534-fe-guide.md`: 4절 표와 6절(어필 한 마디)·9절(아직 없는 것)을 새 칸으로 고친다
- `backend/.../domain/README.md`, Jira -608 본문, 결과 문서

## 검증 — 단계 → 확인 방법

- 잇기 규칙 → `ComplexMatchRuleTest`(실제 이름 사례)
- F1 → 통합 테스트: 단지 하나인 공고, 여럿인 공고(블록으로 가름), 단지 없는 공고, 사진 있음·없음
- 전체 → Docker를 켜고 `cd backend && ./gradlew build`
- 로컬 실제 호출 → `bootTestRun` + 샘플 SQL + 단지·사진 행 + qx15로 F2 → F1
- 개발 DB 값으로 규칙 대조(읽기만) → 찜할 수 있는 LH 공고 6건의 모집단위가 어느 단지로 이어지는지 표로 결과 문서에 남긴다

## 하지 않을 것

- SH·GH 단지(좌표·사진 수집, SH주택정보) → -636
- 평면도 API·주택형 맞추기·주택 상세 평면도 → -628
- 단지가 여럿인 공고의 사진 고르기(파일명 맞추기)
- FE 주택 상세(A28 지도)의 잇기 규칙 바꾸기. A15 응답 바꾸기
- 어필 한 마디 문장 만들기(FE)

## 열린 질문

- D1~D5를 추천안대로 해도 되는지
- 시연 공고 N-SH428(SH)은 -636 전까지 찜 카드에 사진·생활환경이 없다. LH 공고(과천 S12·평택·안성 리츠)나 QA 공고(N-QA13)로 월드컵을 보여 줄지는 시연 준비 때 정한다
