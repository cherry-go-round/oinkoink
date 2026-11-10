# S15P31A303-623 — LH·SH·GH 평면도 출처 확인과 주택형별 수집

## 1. 머리말

- 티켓: [S15P31A303-623](https://ssafy.atlassian.net/browse/S15P31A303-623)
- 브랜치: `feat/S15P31A303-623-floor-plan-collect`
- 계획서: [S15P31A303-623-floor-plan-collect.md](../../plan/ai/S15P31A303-623-floor-plan-collect.md)
- 한 줄 요약: 공고를 저장한 뒤 LH·GH 공고 화면, 마이홈포털(기존 LH 단지), SH주택정보(SH 단지)에서 주택형별 평면도를 찾아 S3에 받고 `notice_document` 이미지 행(`source_category_label="평면도"`, `house_type`)으로 더한다. 배치에 붙였고, 이미 저장한 공고는 `fill-floor-plans`로 채운다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/floor_plan/`(새) | `client.py`(네 사이트 공통 HTTP·robots·간격·재시도), `lh_web.py`, `gh_web.py`, `myhome.py`, `sh_houseinfo.py`(출처별 읽기), `names.py`(이름·주소 다듬기), `finder.py`(출처 순서), `models.py`, `README.md` |
| `ai/src/oinkoink_ai/worker/floor_plans.py`(새) | 공고 버전 하나: DB에서 대상 읽기 → 찾기 → 이미지 받기·S3 저장 → 문서 행 더하기. 건수만 돌려주고 외부 오류는 올리지 않는다 |
| `ai/src/oinkoink_ai/store/floor_plan_store.py`(새) | 대상 읽기(기관·공고 화면 주소·단지·모집단위 단지), 평면도 행 수 |
| `ai/src/oinkoink_ai/store/notice_store.py` | `add_notice_documents`: 저장한 버전에 문서 행 더하기(같은 id면 건너뜀) |
| `ai/src/oinkoink_ai/schema/models.py`·`ai/schema/extraction-result-1.5.schema.json` | `Document.house_type`(선택 칸, `payload_json`에만 들어감) |
| `ai/src/oinkoink_ai/worker/batch.py` | 공고 저장·단지 저장 뒤 평면도 채우기(`floor_plans`, 실패는 `floor_plan_failed`로만 셈) |
| `ai/src/oinkoink_ai/worker/__main__.py` | 배치에 평면도 채우기 연결, `fill-floor-plans [--agency] [--ids]` 명령 |
| `ai/src/oinkoink_ai/core/config.py`·`ai/.env.example` | `FLOOR_PLAN_ENABLED`, `LH_WEB_BASE_URL`, `MYHOME_BASE_URL`, 요청 간격·타임아웃·재시도 |
| `ai/tests/floor_plan/`, `tests/worker/test_floor_plans.py`, `tests/store/test_floor_plan_store_db.py` | 아래 검증 |

## 3. 코드

### 출처 순서

- LH: 공고 상세 화면(`wrtancFloorplan`) → 비어 있으면 단지마다 마이홈포털
- GH: 공고 상세 화면의 「평면도」 이미지 탭
- SH: 모집단위(단지)마다 SH주택정보 공급형별 평면도

출처마다 실제 응답 모양과 주소 만드는 법은 [floor_plan/README.md](../../../ai/src/oinkoink_ai/floor_plan/README.md)에 적었다.

### 왜 이렇게 썼나

- **저장 뒤 단계**: SH 단지 이름은 추출 결과(모집단위)에만 있다. 수집기에 넣으면 SH를 못 찾고, 이미 저장한 공고를 채울 길도 따로 만들어야 한다. 505 단지 위치 채우기처럼 저장 뒤에 두었다. 평면도 실패가 공고 저장·추출에 영향을 주지 않는다.
- **단지 맞추기는 보수적으로**: 마이홈포털은 도로명·건물번호, SH주택정보는 구 이름이 같은 단지가 하나일 때만 쓴다. 둘 이상이거나 없으면 비운다. 잘못된 단지의 평면도를 보여 주는 것보다 「평면도 없음」이 낫다.
- **이미지는 받아 둔다**: 앱(React Native)이 기관 서버를 직접 부르면 서버 상태·요청 모양에 따라 깨질 수 있다. 네 곳 모두 우리 User-Agent로 200 jpg가 받혀서 S3에 두고 BE 서명 URL로 내려주는 쪽을 골랐다(재현님 결정).
- **robots·User-Agent**: 호스트마다 robots.txt를 읽고 막힌 주소는 부르지 않는다. LH `lhFile.do`(막힘) 대신 화면과 같은 `getFilePath.do` + `/upload/…`를 쓴다. SH는 사이트 맨 앞 `/upload`가 막혀 있고, 화면이 쓰는 `/houseinfo/upload/…`만 쓴다. User-Agent는 수집기와 같은 `OinkoinkBot/0.1`이고 브라우저로 꾸미지 않는다.
- **같은 단지 여러 행**: 마이홈포털 목록은 단지가 공급유형마다 한 행씩 나오고 이미지 묶음은 그중 한 행에만 있기도 하다(광주 하남주공). 주소가 같은 행 중 이미지 묶음이 하나인 단지를 고른다.
- **문서 행**: 기존 문서 저장과 같은 행 모양(`build_object_row`)을 써서 BE가 읽는 칸이 같다. 공개한 버전에도 더할 수 있다(트리거는 원문 칸 UPDATE만 막는다). 평면도 행이 이미 있으면 다시 찾지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`(ai) | 통과 |
| `uv run pytest -q`(ai 전체) | 1894 passed, 54 skipped(DB) |
| 로컬 `pg-test`에서 `uv run pytest -m db -q` | 54 passed |
| 실제 사이트 읽기 전용 확인(받기 확인은 출처마다 한 장, DB·S3 쓰기 없음) | 아래 표 |

실제 사이트 확인(11/10, 서버 공고의 단지·모집단위로):

| 대상 | 결과 |
| --- | --- |
| LH 공고 9건 | 7건에 평면도. 정선사북은 공고 화면(31A·44A). 평택송화·광주오치1·광주하남(2건)·익산한스빌·인천논현2는 마이홈포털(1~4장) |
| LH 못 찾은 2건 | 10년 리츠 평택·안성(단지 5곳)과 공주(2곳)는 마이홈포털에 주소가 같은 단지는 있지만 이미지가 없다(`XXX`). 광주두암4는 이름으로 찾지 못했다 |
| GH 845 탑석센트럴자이 | 공고 화면에서 49A·49B·49C |
| SH428 2026년 2차 행복주택 | 단지 35곳 중 22곳 맞춤, 평면도 119장(공급형 코드별) |
| 받기 | 출처마다 한 장씩 받아 모두 jpg 확인(LH 1.3MB, 마이홈 132KB, GH 171KB, SH 22KB) |

- 11/09 LH 임대 공고 50건 표본에서 공고 화면에 평면도가 있는 공고는 단지가 있는 45건 중 14건이었다(계획서). 나머지는 위처럼 마이홈포털로 채워지는 단지가 많다.
- 첫 확인에서 광주 단지가 안 맞았다. 시도 이름이 「전남광주통합특별시」로 바뀌어 단지 이름 앞의 「광주」를 떼지 못했고, 하남주공은 같은 단지의 이미지 없는 행을 골랐다. 고친 뒤 두 단지가 맞았다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 서버 공고 1건 이상 저장 확인: 배포 뒤 재현님이 `fill-floor-plans`를 돌린다. BE A10 변경과 맞춰 돌리는 것을 추천한다.
    - 명령: `sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.worker fill-floor-plans`(기관만: `--agency LH`, 버전만: `--ids NV-SH428-1`)
  - BE API·FE 화면 티켓 만들기
  - 리뷰와 develop Merge
- 최신 기준 브랜치: 작업 중 develop에 533(찜 표 DB 마이그레이션)·412가 들어왔다. 커밋 뒤 `origin/develop`으로 rebase하고 `pytest -m db`를 다시 돈다.
- BE 영향: A10 원문 파일 목록(`NoticeFileService.getFiles`)이 공고 버전의 문서 행을 모두 보여 준다. 평면도 행도 섞이므로 BE 티켓에서 `payload_json.source_category_label = "평면도"` 행을 A10에서 빼고 평면도 API로 내려줘야 한다(이미 받는 LH 단지 이미지도 같은 목록에 섞여 있다).
- 화면 표시: 출처(「LH청약플러스」·「GH주택청약센터」·「마이홈포털」·「SH주택정보」)와 원문 링크(`source_url`)를 붙인다(재현님 결정). 출처는 `source_url` 호스트로 알 수 있다.
- 주택형 원값이 출처마다 다르다(「31A(청년)」·「49A」·「36L」·「20평형A」·SH 공급형 「29S」). 공급 주택형과 맞추는 일은 BE·FE에서 한다.
- 단지를 못 맞추는 경우: 이름 표기가 크게 다른 SH 단지(고덕온빛채 등), 마이홈포털에 이미지가 없는 단지(리츠·부도 임대·새 행복주택). 이런 공고는 평면도가 없다.
- 사이트 화면 요청이 바뀌면 그 출처만 비게 된다(건수·경고 로그로 보인다).
