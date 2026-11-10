# S15P31A303-155 — 주요 흐름 시퀀스 다이어그램 4종

## 티켓·완료 기준

- 티켓: [S15P31A303-155](https://ssafy.atlassian.net/browse/S15P31A303-155)
- 브랜치: `docs/S15P31A303-155-sequence-diagrams`(커밋 없이 남아 있던 브랜치를 11/09 origin/develop 90a51fd로 옮기고, 11/10 ba44c8c로 rebase)
- 완료 기준:
  - [ ] 시퀀스 다이어그램 4장(ⓐ~ⓓ)
  - [ ] 각 단계의 호출 주체·저장 위치·입력 버전 변화 표시
  - [ ] 판정 상태 분기(ⓐ)와 예외 분기(ⓑ 직접 입력, ⓒ 저장 실패) 포함
  - [ ] 팀 공유 및 피드백 반영

크기: 보통(SP 2). 문서만 바꾼다.

## 왜 필요한가

1차 코어의 핵심 흐름 4개를 BE·AI·FE가 같은 그림으로 보게 한다. 10/30에 그린 초안은 커밋하지 못했고, 그사이 ⓐ~ⓓ 대부분이 develop에 구현됐다. 그래서 이번 문서는 설계 제안이 아니라 **지금 develop에서 실제로 도는 흐름의 기준 문서**로 고친다. 아직 없는 것만 "예정" 또는 "FE 미연결"로 표시한다.

## 10/30 초안 이후 바뀐 사실 (그림에 반영)

11/09 develop(90a51fd) 코드에서 확인하고, 11/10 rebase(ba44c8c) 뒤 다시 확인했다.

| 흐름 | 10/30 초안 | 지금 develop |
| --- | --- | --- |
| 공통 | 사용자 `X-User-Id` 헤더, 프로필 `DevProfileStore` | JWT `@AuthenticationPrincipal`, 주소 `/api/me/...`(-355). 프로필은 `member_profile_*` 표 4개(-281·-402·-517) |
| 공통 | 입력 버전은 요청마다 +1 | **값이 실제로 바뀔 때만** +1. 신청 기록 등록·수정·삭제는 **종료 기록일 때만** +1. 공고 전용 답은 +1 없음(요청 해시로 다시 판정) |
| ⓐ-1 | 스케줄러 19:00 + D-3 07:00, `/internal/batches` 예정, 수집기 예정 | 스케줄러 매일 05:00 KST, **기본 꺼짐**(-390). `POST /internal/batches`(-294): 202·200·**409 BUSY**·503. LH·SH·GH 수집 구현 |
| ⓐ-1 | Upstage 파싱 → GMS 추출 | HWP·HWPX → PDF 변환(`converted/`, -523·-531) → Upstage. 추출은 GMS 또는 Claude Message Batch(-515·-529), S3 `llm/` 기록 재사용 |
| ⓐ-1 | 저장 후 activate | `link_recruitment_unit_regions` 추가, 공개 가능 상태만 activate, 저장 뒤 `notice_complex`(-505). 실패 분기 추가(경로 붕괴 -510, 배치 크레딧 몫, 400·401) |
| ⓐ-2 | `GET /api/notices/{noticeVersionId}/judgment` 하나 | A1 `GET`·A2 `POST /api/me/notices/{noticeId}/assessment`, 세부 A3·A4·A7. 10/30의 "명세 vs 구현" 차이 표는 해소 |
| ⓐ-2 | FAILED에도 이전 기록 | 이전 결과(PREVIOUS)는 UPDATING·FAILED(ANALYSIS_FAILED)에만, 같은 공고·**지금 input_version** 기록만(-574). 요청 실패는 이전 기록 없음 |
| ⓑ | API 미정, ②·③ 두 호출, 멱등 키 | B8 검색 → **B9 한 번**(항목·`statusFlow`) → B10 검색 등록 / B11 직접 입력. 멱등 키 없음(같은 공고 다시 등록 허용) |
| ⓒ | 서류 목록에서 판정 API 호출, 단계 = 상태×제출×일정 | B20은 판정 API를 부르지 않고 필요 여부를 **추출의 서류 묶음 `requirement_group`**으로 정함(-638), 단계 = 신청 상태×공고 절차(backend `DocumentStageFinder`). 저장 B16에 "지금 단계만"(-378), 진행률은 B22로 분리(-382). 제출 B5·취소 B6 |
| ⓓ | 02 판정 응답에 붙음 | 별도 API: 02는 B14, 카드는 B15·홈 B1. 문형 `label`·`wording` 코드, 기록 간 대조(-312 예비 교체, -380 입주 시 제외, 표시 -555) 추가, FE 연결(-333). 상태 변경 B4 |
| ⓐ-2 (11/10) | — | 판정 요청에 프로필 시점별 값 `fact_history`(-578·-624). 보내기 설정은 기본 꺼짐 |

## 결정(제안)

1. **형식·위치는 그대로**: Mermaid `sequenceDiagram`, `docs/design/sequence-diagrams.md` 한 파일, `docs/README.md`에 "설계" 표. (10/30 결정)
2. **기준 시점 = develop ba44c8c**(11/10 rebase): 문서 머리말에 기준 커밋을 적는다. API 번호(A1~A9, B1~B22)는 [FE-BE API 명세](../../api/notice-analysis-api.md)의 번호를 쓰고 주소는 실제 코드(`/api` 접두사 포함)로 적는다.
3. **표시 규칙**: 메시지 끝 괄호에 API 번호·티켓. 아직 없는 것만 `예정`, BE는 있는데 앱에서 부르지 않으면 `FE 미연결`. 입력 버전 +1은 굵은 Note로, **조건부 +1이면 조건을 함께 적는다.**
4. **범위 — 티켓 흐름에 필요한 것만 그린다.** 근처에 생긴 기능은 그림 아래 한 줄로만 언급한다.
   - ⓑ: B8 → B9 → B10/B11. 수정·삭제(B12·B13·B7)는 표 아래 한 줄.
   - ⓒ: B20 → B16(실패 되돌림) → B22 → B5/B6.
   - ⓓ: B14(02) · B4 상태 변경 → B15/B1 다시 대조. 상태 확인(B18·B19, -313·-589)은 한 줄.
   - ⓐ-1: 배치 시작 때 끊긴 배치 정리(-391)는 Note 한 줄.
5. **열린 질문 정리**: 10/30의 질문 4개 중 1(판정 API 모양)·2(배치 트리거)·3(서류 단계 기준)·4(ⓑⓒⓓ API)는 모두 구현으로 결론이 나서 지운다. 새로 찾은 어긋남만 남긴다(아래 열린 질문).

## 할 일 — 파일 단위

- `docs/design/sequence-diagrams.md`: 머리말(기준 커밋·상태 칸), 읽는 법(참여자에 Anthropic·LH·SH·GH·주소 API, S3 `converted/`·`llm/`·`snapshot/`, 입력 버전 +1 지점 목록), ⓐ-1·ⓐ-2·ⓑ·ⓒ·ⓓ 그림과 표를 위 사실대로 고침, 차이 표 삭제, 열린 질문 교체.
- `docs/README.md`: "설계" 표 추가(10/30 작성분 그대로).
- 계획서(이 파일)·결과 문서: 결과 문서는 다시 쓴다.

## 근거 자료

- 저장소 develop ba44c8c: `backend/.../domain/{judgment,housingapplication,notice,member}`(서류는 -610에서 `housingapplication`으로 옮겨짐), `NoticeBatchScheduler`·`application.yml`, `ai/src/oinkoink_ai/{api/batches.py,store/,worker/,collect/}`, `infra/s3/README.md`, 마이그레이션, `judgment/README.md`, `ai/.../worker/README.md`.
- 문서: [FE-BE API 명세](../../api/notice-analysis-api.md)(A·B 번호), [-188 중복신청 계약](../../api/S15P31A303-188-duplicate-application-contract.md), -378·-382·-589 결과 문서.
- FE 연결 여부: `frontend/src`에서 호출 코드 검색.
- Notion ERD v0.1·API 명세 v0.3은 더 이상 근거로 쓰지 않는다(저장소 문서로 옮겨졌다).

## 검증 — 단계 → 확인 방법

- Mermaid 문법 → 10/30과 같이 `minlag/mermaid-cli:11.4.2` 컨테이너 `mmdc`로 모든 블록을 SVG로 렌더링(커밋하지 않음). ⓐ-2·ⓒ는 PNG로 눈으로 확인.
- 내용 → 그림의 API 주소·테이블·함수·코드 값을 `backend/src`·`ai/src`·마이그레이션에서 `grep`으로 대조.
- `git diff --check`.
- 문서만 바뀌어 애플리케이션 테스트는 생략(결과 문서에 이유).
- 팀 공유·피드백(완료 기준 4) → MR에 BE·AI·FE 리뷰어를 지정하고 의견을 반영한 뒤 사람이 머지.

## 하지 않을 것

- 코드·API·테이블 변경(어긋남은 열린 질문으로 담당 티켓에 넘긴다)
- 4개 흐름 밖의 시퀀스(로그인, 온보딩, 알림 등)
- 아직 develop에 없는 기능 그리기(공고 정정 -246 등)
- 그림 파일(PNG·SVG) 커밋

## 열린 질문 (문서에 남길 것)

1. **02 → 신청 기록 등록 진입이 FE에서 연결되지 않았다**: 등록 화면은 `noticeId`가 있으면 공고를 고정하지만, 02에서 그 주소로 여는 곳이 없다.
2. **-188 계약 문서가 코드보다 뒤처졌다**: "HTTP 엔드포인트가 아니다"라고 적혀 있고, 기록 간 대조(-312·-380)와 -555 문형이 없다.
3. **서류 재확인 표시**: `needs_reconfirmation` 칼럼은 있지만 공고 정정에 따른 재확인 처리는 아직 없다(-378 범위 밖).
