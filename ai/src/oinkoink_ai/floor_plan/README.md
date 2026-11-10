# floor_plan — 주택형별 평면도 찾기(623)

공고를 저장한 뒤 주택형별 평면도를 찾아 `notice_document`에 이미지 행으로 더한다. 수집기(`collect/`)는 바꾸지 않는다. SH 단지 이름은 추출 결과(모집단위)에만 있어서 저장 뒤에 찾는다.

## 출처와 순서

| 기관 | 순서 | 출처 | 주택형 |
| --- | --- | --- | --- |
| LH | 1 | LH청약플러스 공고 상세 HTML의 `var wrtancFloorplan = JSON.parse('…')`(코드 `09`). 이미지 주소는 `POST /lhapply/getFilePath.do`로 받아 `/upload` + 경로 + 파일명 | `htyNna`(「31A(청년)」) |
| LH | 2 | 1에 없으면 단지(`notice_complex`)마다 마이홈포털 「전국 임대주택」. 시도·시군구와 이름 낱말로 찾고, 못 찾으면 주소 괄호의 건물 이름 낱말(「우산주공3차아파트」→「주공」)로 한 번 더 찾는다. 도로명·건물번호가 같은 단지 하나만 쓴다. `selectImageList.do`의 `fileSe` `04` | 설명 끝(「36L평면도」→36L). 「형별·단위평면도」, 「102동」은 비움 |
| GH | 1 | GH주택청약센터 공고 상세 HTML의 단지 이미지 탭 중 「평면도」 탭 | 탭 이름 괄호 안(「49A」) |
| SH | 1 | 모집단위(단지)마다 SH주택정보. 이름(괄호·「_서울리츠」·구 이름 뺀 것)으로 찾고 구가 같은 단지 하나만 쓴다. 공급형마다 `selectSplyTyImgInfo.do` | 공급형 코드(「36」, 「29S」). 공고문 표기와 같다 |

단지가 없거나 둘 이상 맞으면 고르지 않는다. 잘못된 평면도보다 없는 편이 낫다. 매입·전세임대처럼 단지가 없는 공고는 평면도가 없다.

단지 이름(`complex_name`)은 단지가 여럿인 공고에서만 넣는다. 화면은 단지 이름이 있으면 모집단위 이름과 맞는 평면도만 보이는데, 단지 하나 공고는 모집단위 이름이 주소 모양(「…중문로 55 영구임대주택」)이거나 GH 지구명이 달라(845) 맞지 않을 수 있다.

## 요청 규칙

- 호스트마다 처음에 `robots.txt`를 읽고 막힌 주소는 요청하지 않는다. LH는 `/lhapply/lhFile.do`를 막아서 `getFilePath.do`와 `/upload/…`만 쓴다. SH는 사이트 맨 앞 `/upload`를 막지만 화면이 쓰는 `/houseinfo/upload/…`는 막지 않는다.
- User-Agent는 수집기와 같은 `OinkoinkBot/0.1`이다. 브라우저로 꾸미지 않는다.
- 요청 사이에 `FLOOR_PLAN_REQUEST_INTERVAL_SECONDS`(기본 1초)를 쉰다. 429·5xx·타임아웃만 다시 시도한다.
- 출처 하나가 실패해도 다음 출처·단지로 넘어가고 실패 수만 센다.

## 저장 모양

`notice_document` 한 행이 평면도 한 장이다.

- `document_kind = OTHER`, `file_format = OTHER`
- `payload_json.source_category_label = "평면도"`, `payload_json.house_type` = 주택형 원값, `payload_json.source_label` = 원문 파일명
- `source_url` = 원문 이미지 주소(출처 표기·원문 링크에 쓴다)
- `s3_key` = `raw/{sha256}.{jpg|png|bmp}`. 받지 못한 장은 비어 있다(문서 id `DOC-URL-…`)

평면도 행이 이미 있는 버전은 다시 찾지 않는다.

## 실행

- 배치: 공고를 저장하고 단지 위치를 채운 다음 평면도를 찾는다(`FLOOR_PLAN_ENABLED=false`면 끈다).
- 이미 저장한 공고: `python -m oinkoink_ai.worker fill-floor-plans [--agency LH,SH,GH] [--ids NV-…]`
