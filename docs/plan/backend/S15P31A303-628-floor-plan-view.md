# S15P31A303-628 — 주택형별 평면도 API와 주택 상세 표시

## 티켓·완료 기준

- 티켓: [S15P31A303-628](https://ssafy.atlassian.net/browse/S15P31A303-628)
- 브랜치: `feat/S15P31A303-628-floor-plan-view`
- 크기: 큼(BE API 하나, FE 화면 한 칸, AI 문서 칸 하나, API 명세)
- 영향 범위: backend(주), frontend, ai(문서 행 칸 하나)
- 완료 기준:
  - [ ] A10 원문 파일 목록에서 평면도 행을 뺀다
  - [ ] 공고(현재 버전)의 평면도 목록 API: 주택형 원값, 이미지 서명 URL, 원문 링크, 출처 이름
  - [ ] 공급 주택형과 평면도 주택형을 맞추는 규칙을 정한다. 못 맞추면 단지 평면도로 보여 준다
  - [ ] FE 주택 상세에 평면도를 보여 준다. 출처 표기와 원문 링크를 붙이고, 없으면 「평면도 없음」으로 둔다
  - [ ] FE-BE API 명세를 고친다. 평면도 1차 제외(-198) 표기도 바꾼다
  - [ ] 623 배포 뒤 서버에서 fill-floor-plans를 돌리고 앱에서 정선·탑석·SH 2차 행복 평면도를 확인한다
  - [ ] 테스트, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

623이 평면도를 `notice_document` 행(`payload_json.source_category_label = "평면도"`, `house_type`)으로 저장한다. 지금 서버에는 LH 공고 10건에 24장이 있다. A10은 문서 행을 모두 내려서 평면도가 원문 파일 목록에 「기타」로 섞여 보인다. 화면에 평면도를 따로 보여 줄 API와 칸이 없다.

## 진행 순서 — MR 두 개

1. **MR 1(바로)**: A10에서 평면도 행만 뺀다. 작은 BE 변경이라 먼저 배포한다. 배포 뒤 서버에서 `fill-floor-plans --agency SH,GH`를 이어서 돌릴 수 있다.
2. **MR 2**: 평면도 API(A30), FE 표시, AI 단지 이름 칸, API 명세

## 할 일 — 파일 단위

### MR 1 — A10에서 평면도 빼기

- `backend/.../notice/infrastructure/JdbcNoticeEvidenceQueryRepository.java`: `findFiles`(A10·B21 `formFile`이 쓴다)에 `coalesce(d.payload_json->>'source_category_label', '') <> '평면도'` 조건을 더한다. `findFile`(A9, 문서 id 하나)은 그대로 둔다(평면도 이미지 서명에 쓴다).
- 테스트: 평면도 행이 있는 공고 버전에서 A10에 평면도가 나오지 않고, 같은 id로 A9는 열리는지 본다. 기존 `findFiles` 테스트 방식(샘플 SQL·저장소 테스트)을 따른다.
- `docs/api/notice-analysis-api.md` A10: 「평면도(623)는 목록에서 뺀다. A30로 내려준다」 한 줄

### MR 2 — 평면도 API와 화면

**AI(문서 칸 하나)**

- `ai/src/oinkoink_ai/schema/models.py`·JSON 스키마: `Document.complex_name`(평면도가 속한 단지 이름 원값, 선택 칸)
- `ai/src/oinkoink_ai/floor_plan/`: `FloorPlanRef.complex_name`을 채운다.
  - SH: 모집단위 이름(`recruitment_unit.name` 그대로)
  - 마이홈포털: 우리 단지 이름(`notice_complex.name`)
  - LH 공고 화면: `wrtancFloorplan` 탭 순서가 단지 순서와 같고 탭 수와 단지 수가 같을 때만 `notice_complex.name`. 아니면 비움
  - GH: 비움(공고 하나에 단지 하나)
- `worker/floor_plans.py`: 문서 행에 `complex_name`을 넘긴다. 테스트를 고친다.
- 11/10 서버 채우기 결과로 더 고칠 것
  - **GH 여러 단지 공고(839, 평면도 101장)**: 단지마다 이미지 탭 묶음이 따로 있다(`bizCd`가 단지마다 다름). 탭 묶음의 단지 이름을 `complex_name`으로 넣는다.
  - **GH 주택형 표기**: 「평면도[16A 대학/청년]」, 「세대평면도[16A1 기숙사]」처럼 대괄호를 쓰고, 「17타입 평면도」, 「36ABC평면도」도 있다. 지금은 소괄호만 읽어 모두 비어 있다. 대괄호 안 첫 낱말, 「N타입」의 N, 「…평면도」 앞부분을 읽는다.
  - **GIF**: GH 839의 6장이 GIF라 「이미지가 아님」으로 받지 못했다. 이미지 판별(`collect/attachments.py`)과 S3 확장자에 gif를 더한다.
  - **다시 채우기**: `fill-floor-plans --refresh`를 더한다. 이미 평면도 행이 있는 버전도 다시 찾아, 같은 원문 주소(`source_url`) 행의 `payload_json`(`complex_name`·`house_type`)을 고치고, 받지 못했던 장(`s3_key` 없음)은 받아 채운다(트리거는 비어 있던 해시·키를 처음 채우는 것을 허용한다). 없던 행은 더한다.
- 이미 넣은 행: LH 24장은 단지 하나 공고라 그대로 둬도 된다. SH 2차 행복 78장, GH 839 101장은 MR 2 배포 뒤 `--refresh`로 단지 이름·주택형을 채운다.

**BE(A30)**

- `GET /api/notices/{noticeId}/floor-plans`: 현재 공고 버전의 평면도 행
  - 응답 `floorPlans[]`: `fileId`, `houseType`(원값, 없으면 `null`), `complexName`(없으면 `null`), `sourceName`, `sourceUrl`, `imageUrl`·`expiresAt`(A9와 같은 서명, 5분. 받지 못했거나 서명 설정이 없으면 `null`)
  - `sourceName`: `source_url` 호스트로 정한다. `apply.lh.or.kr` → LH청약플러스, `apply.gh.or.kr`·`apply-cdn.gh.or.kr` → GH주택청약센터, `www.myhome.go.kr` → 마이홈포털, `www.i-sh.co.kr` → SH주택정보, 그 밖은 호스트 그대로
  - 순서: 단지 이름 → 주택형 → 문서 id
  - 없는 공고는 `404`(A10과 같은 예외). 평면도가 없으면 빈 목록
- 파일: `NoticeEvidenceQueryRepository`(평면도 행 조회), `NoticeFileService`(서명·출처 이름) 또는 새 `NoticeFloorPlanService`, `NoticeEvidenceApi`·컨트롤러, 응답 DTO. 패키지 배치·의존 규칙 테스트를 지킨다.
- 테스트: 서비스(서명 있음·없음·출처 이름), 컨트롤러(응답 모양), 저장소(평면도 행만 고름)

**FE(주택 상세)**

- `frontend/src/features/announcementDetail/`: `api.ts`(`listFloorPlans`), `types.ts`, 훅 `useFloorPlans`, 목(`mocks.ts`)
- 모집단위 평면도 고르기(`floorPlans.ts`, 테스트 포함)
  - `complexName`이 있는 평면도: 모집단위 이름과 단지 이름 핵심어가 맞는 것(`findComplexForUnit`과 같은 `getNameCore` 규칙)
  - 공고의 평면도에 `complexName`이 하나도 없으면 그 공고 평면도 전부(단지 하나 공고)
  - 맞는 것이 없으면 「평면도 없음」
- 주택형 맞추기: 괄호 안·공백·「형」·「㎡」를 뺀 대문자 값이 임대조건 행 `houseType`과 같으면 같은 주택형으로 본다(「31A(청년)」=「31A」, SH 「29S」=「29S」). 맞는 평면도는 그 주택형 카드 순서대로 앞에 두고, 못 맞춘 평면도는 뒤에 「단지 평면도」로 둔다.
- `screens/HousingDetailScreen.tsx`: 「주택형별 임대 조건」 아래에 「평면도」 칸
  - 가로로 넘기는 이미지 목록(주택형 이름표). 누르면 크게 보기(전체 화면 모달)
  - 이미지 아래 「출처: LH청약플러스 · 원문 보기」(원문 링크는 `sourceUrl`)
  - `imageUrl`이 없으면 그 장은 「원문에서 보기」 링크만
  - 평면도가 없으면 「평면도가 없어요」
  - 화면 머리말의 「평면도는 데이터가 없어 두지 않는다」 주석을 고친다.
- 서명 주소는 5분이라 화면에 다시 들어올 때(`useFocusEffect`) 다시 받는다.

**문서**

- `docs/api/notice-analysis-api.md`: A30 절(엔드포인트·응답·출처 이름·주택형 맞추기·FE 규칙), 목록 표, -198 「평면도 데이터 없음, 넣지 않음」 표기를 A30로 바꾼다.
- 결과 문서 `docs/result/backend/S15P31A303-628-floor-plan-view.md`

## 검증 — 단계 → 확인 방법

- backend: `./gradlew test`(저장소 문서의 실제 명령을 확인해 쓴다) → 통과
- frontend: 저장소의 lint·타입 검사·테스트 명령 → 통과
- ai: `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest`, `-m db` → 통과
- MR 1 배포 뒤 서버 A10에서 정선 공고 파일 목록에 평면도가 없는지 본다(재현님 앱 또는 API).
- MR 2 배포 뒤 재현님이 `fill-floor-plans --agency SH,GH`를 돌리고, 앱에서 정선(31A·44A)·탑석(49A·49B·49C)·SH 2차 행복 한 단지의 평면도·출처·원문 링크·크게 보기를 확인한다.
- 웹 미리보기로 FE 화면을 띄워 목 데이터로 평면도 칸을 확인한다.

## 하지 않을 것

- 대표 사진(S15P31A303-345)
- 평형 표기(「20평형A」)와 ㎡ 표기의 정밀 맞추기. 못 맞춘 평면도는 「단지 평면도」로 보여 준다
- 주택 탭 목록 카드의 평면도

## 진행 중 바뀐 것(11/10)

- **API 번호**: A29는 출퇴근 경로(-508)가 먼저 써서 평면도는 **A30**으로 한다.
- **AI 보완 추가**: 11/10 서버 채우기 결과로 GH 여러 단지 공고(839)의 단지 이름, GH 대괄호·「N타입」 주택형, GIF 이미지, `fill-floor-plans --refresh`(이미 넣은 행의 단지 이름·주택형 고치기와 못 받은 이미지 채우기)를 MR 2에 넣었다(위 「11/10 서버 채우기 결과로 더 고칠 것」).
- **GH 단지 하나 공고 보완(MR 3)**: 서버 `--refresh` 뒤 앱에서 탑석센트럴자이(GH 845) 평면도 칸이 「평면도가 없어요」였다. 지구가 하나뿐인 GH 공고도 「지구명」(「재건축 매입임대(의정부 송산) 49형」)을 단지 이름으로 넣어, FE가 모집단위 이름 「탑석센트럴자이」와 맞지 않는다고 걸렀다. 지구가 둘 이상일 때만 지구명을 넣고, 하나면 비운다. 같이 「평면도[26A2, B, 청년]」의 주택형이 「26A2,」로 읽히던 쉼표를 뗀다. 배포 뒤 `fill-floor-plans --refresh --agency GH`로 이미 넣은 행을 고친다.
- **GH 소괄호 주택형(MR 4)**: MR 3 refresh 뒤 GH 839 경기광주역 평면도 5장의 주택형이 「고령자」·「신혼부부,한부모가족」 같은 대상 이름이었다(「세대평면도(22B 고령자)」를 소괄호 끝 낱말로 읽음). 괄호 안에서 숫자로 시작하는 첫 낱말을 고르고, 없으면 비운다. 배포 뒤 `fill-floor-plans --refresh --agency GH`로 고친다.
- **FE 확인**: 저장소 FE 검사(`typecheck`·`lint`·`prettier --check`·`jest`)를 돌리려고 워크트리에서 `npm ci`로 의존성을 설치했다. 웹 미리보기(목 데이터)로 평면도 칸을 확인했다.

## 결정(11/10 재현님)

- MR 두 개로 나누고 A10 제외(MR 1)를 먼저 배포한다.
- 평면도는 주택 상세 「주택형별 임대 조건」 아래 「평면도」 칸에 둔다. 맨 위 대표 이미지 자리(지금 집 아이콘, S15P31A303-345 TODO)는 이번에 바꾸지 않는다. 이미 받는 LH 단지 조감도를 대표 이미지로 쓰는 일은 345에서 한다.

## 열린 질문

- 없음
