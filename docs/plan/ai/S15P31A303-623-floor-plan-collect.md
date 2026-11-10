# S15P31A303-623 — LH·SH·GH 평면도 출처 확인과 주택형별 수집

## 티켓·완료 기준

- 티켓: [S15P31A303-623](https://ssafy.atlassian.net/browse/S15P31A303-623)
- 브랜치: `feat/S15P31A303-623-floor-plan-collect`
- 크기: 큼(출처 네 곳, 저장 뒤 채우기 단계와 명령, 스키마 문서 칸 하나)
- 완료 기준:
  - [ ] 기관별 평면도 출처와 주택형을 맞추는 방법을 확인해 계획서에 적는다
  - [ ] 출처를 써도 되는지(이용 약관·저작권) 확인한다. 쓸 수 없는 출처는 원본 링크만 남긴다
  - [ ] 평면도 이미지를 주택형과 함께 S3·DB에 저장한다. 저장 모양은 BE와 정한다
  - [ ] 수집 테스트를 더하고, 서버 공고 1건 이상에서 저장을 확인한다
  - [ ] 기획의 1차 제외 해제를 확인한 뒤 BE API·FE 화면 티켓을 따로 만든다
  - [ ] pytest·ruff, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

화면에서 주택형별 평면도를 보여 주려고 한다. 새로 짓는 단지뿐 아니라 기존 단지 예비입주자 모집 공고에도 평면도가 있어야 한다. 지금 수집기는 어느 기관에서도 평면도를 받지 않는다.

## 출처(11/09~10 확인)

| 대상 | 출처 | 단지 찾기 | 주택형 |
| --- | --- | --- | --- |
| LH 공고 | 청약플러스 공고 상세 HTML(`notice.source_url`, `selectWrtancInfo.do`)의 `var wrtancFloorplan = JSON.parse('…')`. 코드 `lsSplInfUplFlDsCd` `09`가 평면도다. 이미지는 화면과 같이 `POST /lhapply/getFilePath.do`(`cmnAhflSn`)로 경로를 받아 `/upload` + `cmnAhflPth` + `cmnPhyAhflNm`(jpg)을 받는다 | 공고에 붙어 있다 | `htyNna`(예: `31A(청년)`) |
| GH 공고 | 청약센터 공고 상세 HTML(`selectPbancDetailView.do`)의 단지 이미지 탭 중 이름에 「평면도」가 든 것. `data-show` id로 짝지은 `<img src>`가 `apply-cdn.gh.or.kr/…/selectAtchImage.do?…`(jpg)다 | 공고에 붙어 있다 | 탭 이름 괄호 안(`49A`) |
| LH 기존 단지 | 마이홈포털(국토교통부·LH) 「전국 임대주택」. `POST /hws/portal/sch/selectRentalHouseInfoList.do`(`hsmpNm`)로 단지(`hsmpSn`·`atchFileId`·도로명주소 `rnAdres`)를 찾는다. `POST /hws/portal/sch/selectImageList.do`(`atchFileId`·`hsmpSn`)의 `imgList` 중 `fileSe` `04`가 평면도다. 이미지는 `GET /jfile/preview.do?fileId=…&fileSeq=…` | 우리 단지(`notice_complex`)의 이름 낱말로 찾고 도로명주소가 같은 것 하나 | 설명(`fileCn`) 끝 「36L평면도」·「20평형평면도」의 앞부분. 「형별평면도」면 비움 |
| SH 단지 | SH주택정보(`i-sh.co.kr/houseinfo`). `POST /houseinfo/main/selectSearchList.do`(`keyword`)의 `result5`가 단지(`biznsCd`·`nm`·`etc1` 구·`addr`)다. `POST /houseinfo/map/selectSplyTyInfo.do`(`biznsCd`)로 공급형 목록, `POST /houseinfo/map/selectSplyTyImgInfo.do`(`biznsCd`·`splyTy`)로 공급형별 평면도(`imgNm`·`imgPath`·`imgNewFileNm`)를 받는다. 이미지는 `GET /houseinfo/upload/lease/…`(jpg)다. SH 공고문도 「재공급: SH주택정보 → 단지명 검색 → 세대별 평면도」로 안내한다 | 추출한 모집단위(`recruitment_unit`, COMPLEX)의 이름(괄호·`_서울리츠…` 뗀 것)과 구가 같은 단지 하나 | `splyTy`(예: `36`, `29S`). 공고문 공급형 코드와 같다 |

얼마나 채워지는지:

- **LH 공고 화면**: 청약플러스 임대 공고 50건의 상세를 읽었다. 매입임대 5건은 단지가 없다. 단지가 있는 45건 중 14건(31%)에 평면도가 있다(동탄 행복 51장, 경주·영천 국민임대 13장, 과천 행복 12장, 원주 영구 4장 등). 나머지 31건은 대부분 기존 단지 예비입주자 모집이고 비어 있다(광주 영구 5단지, 인천논현2, 평택송화, 10년 리츠 등).
- **마이홈포털**: LH 화면에 평면도가 없던 단지를 표본으로 봤다. 인천논현2(범마을 논현 휴먼시아2단지) 5장(39A·39T·46A·46T·51T), 남원노암주공 4장, 강릉교동 주공2차 3장, 제천장락 주공1단지 1장(형별 한 장)이 있다. 이미지가 없는 단지(`atchFileId` `XXX`, 주로 새 행복주택·SH)도 있다.
- **GH 공고 화면**: 장기전세 탑석센트럴자이(845)에 49A·49B·49C가 있다.
- **SH주택정보**: SH 2차 행복주택(SH428) 단지 16곳 표본에서 13곳이 이름·구로 하나씩 맞았고, 그중 9곳에 공급형별 평면도가 있다(강동리엔파크 11단지 4장, 꿈의숲 롯데캐슬 7장, DMC에코자이 6장 등). 이름이 달라 못 찾은 곳은 고덕온빛채·방화스카이포레·두산위브더프레스티지다.
- 순서: **공고 화면(LH·GH) → 없으면 단지 출처(LH는 마이홈포털, SH는 SH주택정보)**. 둘 다 없으면 화면에서 「평면도 없음」으로 두고 원문 링크로 보낸다(BE·FE 티켓).

보조 출처는 이번에 쓰지 않는다. 공공데이터 「LH 주택 평면도 현황」(data.go.kr 15037046)은 공공분양·10년 공공임대 69단지 281장뿐이고 2021년 1회성이다. LH 카탈로그 PDF와 SH 전자팸플릿은 페이지를 골라야 한다.

## 이용 조건

- **robots.txt**
  - LH: `/lhapply/lhFile.do`를 막는다. 그래서 막히지 않은 `getFilePath.do`와 `/upload/…`(화면이 실제로 쓰는 경로)만 쓴다.
  - GH: 청약센터는 전체 허용이다. CDN은 청약센터 robots.txt로 넘어간다. GH 클라이언트가 처음 요청 전에 읽는 경로 목록에 `selectAtchImage.do`를 더한다(296 규칙).
  - 마이홈포털: 전체 허용이다.
  - SH: 모든 봇(`*`)에 사이트 맨 앞 `/upload`만 막는다(GPTBot 등 일부 봇은 전체 차단이지만 우리 수집기는 해당하지 않는다). SH주택정보 화면의 평면도 주소는 `/houseinfo/upload/lease/…`라 막힌 경로가 아니다. 화면 스크립트는 `../` + `imgPath`(`/upload/lease/`) + `imgNewFileNm`으로 쓰므로 `https://www.i-sh.co.kr/houseinfo` + `imgPath` + `imgNewFileNm`으로 받는다. 맨 앞 `/upload/…`로는 받지 않는다.
- **앱 표시(11/10 확인)**: 우리 수집기 User-Agent(`OinkoinkBot/0.1`)로 LH·GH·마이홈포털·SH(`/houseinfo/upload/…`) 이미지가 모두 200 jpg로 받힌다. 그래서 네 곳 모두 S3에 받아 두고 BE 서명 URL로 내려준다. 앱은 우리 S3에서 받으니 기관 서버 상태와 상관없이 보인다.
- **요청 수**: 단지 하나에 검색 1~2번, 목록 1번, 평면도 장수만큼이다. 기존 수집기처럼 요청 사이를 쉰다.
- **저작권**: LH·GH는 「소비자의 이해를 돕기 위해 제작된 참고 이미지」, 마이홈포털은 「자료수집 시점 차이로 실제와 다를 수 있다」고 적는다. 네 곳 모두 이용 약관·공공누리 표시는 찾지 못했다. 화면에 출처(「LH청약플러스」·「GH주택청약센터」·「마이홈포털」·「SH주택정보」)와 원문 링크를 붙이는 조건으로 쓰는 것을 추천한다(열린 질문 1).

## 설계 — 저장 뒤 평면도 채우기

수집기(`collect/lh.py` 등)는 바꾸지 않는다. 505 단지 위치 채우기처럼 **공고를 저장한 뒤** 평면도를 찾아 문서 행만 더한다.

- SH는 단지 이름이 추출 결과(모집단위)에만 있어 수집 단계에서 찾을 수 없다.
- 같은 명령으로 이미 저장한 공고도 채울 수 있다(별도 일회성 스크립트가 필요 없다).
- 평면도 실패가 공고 저장·규칙 추출에 영향을 주지 않는다. 따로 커밋하고 실패는 로그와 건수로만 남긴다.
- DB: `notice_document`는 UPDATE만 막고 INSERT는 막지 않는다(`tr_notice_document_source_guard`). 공개한 차수에도 행을 더할 수 있다. 같은 문서 id가 있으면 건너뛴다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/schema/models.py`·`ai/schema/extraction-result-1.5.schema.json`: `Document`에 선택 칸 `house_type`(평면도의 주택형 원값)을 더한다. 523의 `converted_s3_key`처럼 `payload_json`에만 들어가고 DDL·스키마 버전은 그대로다. JSON 스키마는 `schema/export.py`로 다시 만든다.
- `ai/src/oinkoink_ai/floor_plan/`(새 패키지)
  - `lh_web.py`: LH 상세 HTML에서 `wrtancFloorplan` 읽기와 `getFilePath.do`로 이미지 주소 만들기
  - `gh_web.py`: GH 상세 HTML에서 평면도 탭 읽기
  - `myhome.py`: 마이홈포털 단지 찾기(이름 낱말 + 도로명주소 일치 하나)와 평면도 목록, `fileCn`에서 형 뽑기
  - `sh_houseinfo.py`: SH주택정보 단지 찾기(이름 정리 + 구 일치 하나)와 공급형별 평면도 주소
  - `client.py`: 네 사이트 공통 HTTP(재시도·요청 간격·robots 확인·User-Agent). 기존 `gh_client`·`lh_client` 방식을 따른다
  - `models.py`: 찾은 평면도 한 장(`FloorPlanRef`: 출처·원문 파일명·주택형·이미지 주소·받을지 여부)
  - 단지가 없거나 둘 이상 맞으면 고르지 않는다(잘못된 평면도보다 없는 편이 낫다).
- `ai/src/oinkoink_ai/worker/floor_plans.py`(새): 공고 차수 하나의 평면도를 찾는다. 이미지를 받아 S3 `raw/{hash}.jpg`에 저장한다(받기 실패한 장은 주소만 남긴다). 이어서 `notice_document` 행(`document_kind=OTHER`, `source_category_label="평면도"`, `house_type`)을 더한다.
- `ai/src/oinkoink_ai/store/floor_plan_store.py`(새): 차수의 단지·모집단위·원문 주소 읽기, 문서 행 더하기(이미 있으면 건너뜀)
- `ai/src/oinkoink_ai/worker/batch.py`: 공고 저장·단지 저장 뒤 평면도 채우기를 부르고 건수(`floor_plans`, `floor_plans_failed`)를 남긴다. 설정으로 끌 수 있다.
- `ai/src/oinkoink_ai/worker/__main__.py`: `fill-floor-plans --from … --to …`(이미 저장한 공고에 채우기) 명령을 더한다.
- `ai/src/oinkoink_ai/core/config.py`: 마이홈포털·SH주택정보 기본 주소, 요청 간격, 끄기 스위치
- `ai/src/oinkoink_ai/collect/gh_client.py`: robots 확인 경로에 `selectAtchImage.do`를 더한다(GH 이미지를 같은 클라이언트로 받을 때).
- `ai/src/oinkoink_ai/floor_plan/README.md`: 출처 순서, 주소 만드는 법, robots 조건, 단지 맞추기 규칙
- 테스트(`ai/tests/floor_plan/`·`tests/worker/`)
  - 11/09~10 화면에서 떠 온 응답을 줄인 조각을 쓴다.
  - LH HTML(평면도 2개·빈 배열·변수 없음)과 `getFilePath.do` 응답으로 주소·주택형이 맞는지 본다.
  - GH HTML(평면도 탭 3개와 배치도 탭)에서 평면도만 고르는지 본다.
  - 마이홈 목록(주소 같은 단지 하나·둘·없음)과 이미지 목록에서 `fileSe` 04만 고르고 형을 뽑는지 본다.
  - SH 검색(구 같은 단지 하나·없음)과 공급형 이미지 주소를 본다.
  - 채우기 단계가 실패해도 예외를 올리지 않고, 같은 평면도를 두 번 더하지 않는지 본다(DB 테스트).
- 문서: 이 계획서, `docs/result/ai/S15P31A303-623-floor-plan-collect.md`

### BE와 정할 저장 모양(추천)

`notice_document` 한 행이 평면도 한 장이다. 구분은 아래 값으로 한다.

- `document_kind = OTHER`
- `payload_json.source_category_label = "평면도"`
- `payload_json.house_type = "31A(청년)"`(기관 원값)
- `source_url`: 원문 이미지 주소
- 이미지: `s3_key`로 읽는다. 받기에 실패한 장만 `s3_key`가 비어 있고, 그때는 원문 링크(`source_url`)로 보낸다.

BE는 공고 버전의 이 행들을 주택형 원값과 함께 내려주면 된다. 공급 주택형(`supply_allocation.house_type`)과 맞추는 일은 BE·FE 티켓에서 정한다. 원값 표기가 「31A(청년)」·「49A」·「36L」·「36」처럼 출처마다 다르다.

## 검증 — 단계 → 확인 방법

- ai에서 `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest` → 통과
- 로컬 `pg-test`에서 `uv run pytest -m db` → 통과(문서 행 더하기·중복 건너뛰기)
- 실제 사이트에 찾기 단계만 읽기 전용으로 돌린다(받기·DB 쓰기 없음).
  - LH 공고 50건(11/09 표본): 공고 화면·마이홈포털로 평면도가 붙는 공고 수, 마이홈 단지 맞추기 성공·실패 수
  - SH428 단지 모집단위 전체(약 35곳): SH주택정보 맞추기 성공·실패 수
  - GH 845
  - 맞춘 단지 몇 곳은 이미지와 주소를 직접 대조한다. 결과 문서에 적는다.
- 배포 뒤 재현님이 서버에서 `fill-floor-plans`로 기존 공고(LH 9건·SH 3건·GH 1건)를 채우고 S3 객체·문서 행을 확인한다(명령은 결과 문서에 적는다).

## 하지 않을 것

- LH 카탈로그 PDF·SH 전자팸플릿 페이지 잘라 내기, 공공데이터 평면도 파일(15037046) 적재
- 투시도·배치도 등 다른 단지 이미지
- 이름이 많이 달라 못 맞춘 단지 손으로 맞추기(시연 단지는 S15P31A303-608)
- BE API·FE 화면(기획 확인 뒤 별도 티켓)

## 진행 중 바뀐 것(11/10)

- **파일 이름**: `floor_plan/`은 `client.py`·`models.py`·`lh_web.py`·`gh_web.py`·`myhome.py`·`sh_houseinfo.py`에 더해, 출처 순서를 정하는 `finder.py`와 이름·주소 다듬기 `names.py`로 나눴다.
- **GH robots**: GH 이미지도 평면도 공통 클라이언트(`floor_plan/client.py`)가 호스트별로 robots.txt를 확인하므로 `collect/gh_client.py`는 바꾸지 않는다.
- **문서 행 더하기**: `store/notice_store.py`에 `add_notice_documents`를 더했다(기존 문서 저장과 같은 행 모양). `store/floor_plan_store.py`는 읽기만 한다.
- **설정 예시**: `ai/.env.example`에 평면도 설정 6개를 더했다(설정·예시 일치 테스트).
- **마이홈포털 단지 맞추기**: 같은 단지가 공급유형마다 한 행씩 나오고 이미지 묶음은 한 행에만 있는 경우가 있어(광주 하남주공), 주소가 같은 행 중 이미지가 있는 단지가 하나면 고른다. 「단위평면도」·「102동평면도」는 주택형을 비운다.
- **BE 영향**: A10 원문 파일 목록(`NoticeFileService.getFiles`)이 공고 버전의 문서 행을 모두 보여 준다. 평면도 행도 섞이므로 BE 티켓에서 평면도 행(`source_category_label = "평면도"`)을 A10에서 빼고 평면도 API로 따로 내려준다. 서버에서 `fill-floor-plans`는 그 BE 변경과 맞춰 돌린다.

## 결정(11/10 재현님)

- 네 곳 이미지를 받아 두고 앱에 보여 준다. 화면에는 출처와 원문 링크를 붙인다(BE·FE 티켓에 넘긴다). 출처 이름은 문서 행에 남긴다(`payload_json`의 `source_category_label`은 「평면도」, 출처는 `source_url` 호스트로 알 수 있다).
- SP는 3 그대로 둔다.

## 열린 질문

- 없음
