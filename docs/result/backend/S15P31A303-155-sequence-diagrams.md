# S15P31A303-155 — 주요 흐름 시퀀스 다이어그램 4종

## 1. 머리말

- 티켓: [S15P31A303-155](https://ssafy.atlassian.net/browse/S15P31A303-155)
- 브랜치: `docs/S15P31A303-155-sequence-diagrams`
- 계획서: [S15P31A303-155-sequence-diagrams.md](../../plan/backend/S15P31A303-155-sequence-diagrams.md)
- 한 줄 요약: `docs/design/sequence-diagrams.md`에 develop `90a51fd` 기준 Mermaid 시퀀스 다이어그램 5장을 그렸다. 내용은 ⓐ-1 배치, ⓐ-2 02 판정, ⓑ 신청 기록 등록, ⓒ 서류 체크, ⓓ 중복신청 대조다. 단계마다 호출 주체, API 번호, 읽기/쓰기 테이블, 입력 버전 +1 조건, 티켓을 표시했다.

## 2. 구조

- `docs/design/sequence-diagrams.md`(새 파일)
  - 머리말: 기준 커밋, 그림별 구현 상태
  - 읽는 법: 참여자, 표시 규칙, 입력 버전 +1 지점 목록
  - ⓐ-1·ⓐ-2·ⓑ·ⓒ·ⓓ: 그림마다 단계 표와 짧은 설명
  - 열린 질문 4개
- `docs/README.md`: "설계" 표를 추가했다.

## 3. 코드

- **10/30 초안을 develop 기준으로 다시 그림**
  - 초안은 커밋하지 못한 채 남아 있었고, 그사이 ⓐ~ⓓ 대부분이 구현됐다.
  - 이 문서는 설계 제안이 아니라 지금 도는 흐름의 기준 문서다. 그래서 머리말에 기준 커밋을 적고, 흐름을 바꾸는 MR이 그림도 함께 고치도록 했다.
  - 바뀐 점 전체는 계획서의 "10/30 초안 이후 바뀐 사실" 표에 있다.
- **ⓐ를 두 장으로 나눔**: 배치(ai-worker)와 02 판정(backend)은 시점과 참여자가 다르다.
- **API는 명세 번호와 실제 주소를 함께 적음**: 명세 표는 `/me/...`로 적지만 코드는 `/api/me/...`다. 그림에는 코드 주소를 적고 A·B 번호로 명세와 이었다.
- **입력 버전 +1을 조건과 함께 표시**: 초안은 등록·상태 변경·제출을 무조건 +1로 그렸지만, 코드는 값이 실제로 바뀔 때만 올린다. 신청 기록 등록·수정은 종료 기록일 때만 올린다. 그림에서는 `opt`로 조건을 드러냈다.
- **범위**
  - 티켓에 적힌 흐름만 그림으로 그렸다.
  - 근처 기능은 표 아래 한 줄로만 적었다: 신청 기록 수정·삭제(B12·B13·B7), 상태 확인(B18·B19), 끊긴 배치 정리(-391).
- **열린 질문 교체**
  - 초안의 질문 4개(판정 API 모양, 배치 트리거, 서류 단계 기준, ⓑⓒⓓ API)는 모두 구현으로 결론이 나서 지웠다.
  - 대신 그리면서 찾은 어긋남 4개를 남겼다: FE 미연결 2건, -188 계약 문서 갱신, 서류 재확인 처리.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| Mermaid 블록 5개를 꺼내 `minlag/mermaid-cli:11.4.2` 컨테이너의 `mmdc`로 SVG 렌더링 | 5개 모두 성공 |
| ⓐ-2·ⓒ를 PNG(폭 1600)로 렌더링해 눈으로 확인 | 중첩 `alt`·`opt`, Note, 번호가 겹치지 않고 읽힘 |
| 그림 속 함수·테이블·코드 값 38개를 `backend/src`·`ai/src`·`frontend/src`에서 `grep` | 모두 있음. 예: `create_batch_job_if_idle`, `link_recruitment_unit_regions`, `ReuseKeyCalculator`, `uses_apply_date`, `DocumentStageFinder`, `DOCUMENT_STAGE_NOT_CURRENT`, `RESULT_CHECK`, `MemberInputVersionService` |
| API 주소를 컨트롤러 계약의 `@GetMapping`·`@PostMapping`·`@PutMapping`·`@DeleteMapping`과 대조 | A1·A2·B4~B16·B20·B22 주소 일치 |
| 그림의 티켓 번호 42개를 `git log origin/develop --grep`으로 확인 | 모두 develop에 있음. `link_recruitment_unit_regions`의 도입 티켓 -353을 표에 보충 |
| `git diff --check` | 문제 없음 |

- 렌더링 산출물(SVG·PNG)은 임시 폴더에만 만들고 커밋하지 않았다.
- 생략한 항목과 이유
  - 문서 전용이라 애플리케이션 테스트는 생략했다.
  - GitLab MR 화면에서 Mermaid가 그림으로 보이는지는 push 후 확인한다.
  - 서버에 실제로 켜진 설정(스케줄러 켜짐 여부, `LLM_PROVIDER`)은 배포 환경 값이라 확인하지 못했다. 그림에는 코드의 기본값과 선택지를 적었다.
- 최신 기준 브랜치 반영: `origin/develop` `90a51fd`에서 브랜치를 새로 시작했다.

## 5. 남은 것·위험

- 미충족 완료 기준: "팀 공유 및 피드백 반영". MR에 BE·AI·FE 리뷰어를 지정해 의견을 받고 반영한 뒤 사람이 머지한다.
- 남은 작업과 위험
  - 흐름이 계속 바뀌는 중이라 그림이 낡을 수 있다. 우선 -578 `fact_history`(판정 요청)와 공고 정정(-246)이 머지되면 ⓐ-2·ⓒ를 고쳐야 한다.
  - 열린 질문 4개는 담당 티켓으로 넘겨야 한다. FE 진입·중복 안내 연결은 FE, -188 계약 문서와 서류 재확인은 BE 담당이다.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 승인 후 진행하고, 머지는 사람이 한다.
