# collect

공고 목록·상세·첨부 파일을 모아 원본을 S3 `raw/`에 둔다. 관련 기능: SYS-01·02. 정정·취소 게시글의 제목 규칙(SYS-03)은 `corrections.py`(367·368)이고, 묶어 저장하는 것은 배치(`worker/batch.py`)다.

## 구조: 기관 어댑터 + 공통 흐름

| 파일 | 내용 |
| --- | --- |
| `base.py` | 어댑터 계약 `AgencyCollector`와 공통 흐름 `collect_notices(collector, store, start, end, skip=…)`. 형식 판정·문서 종류·S3 저장·수집상태·수집시도는 여기서 한다. `skip`이 참인 게시글(이미 저장한 공고, 294)은 상세·첨부를 받지 않는다. `order`로 거른 뒤·`limit` 전에 순서를 정한다(518) |
| `attachments.py` | 앞 바이트로 실제 형식 판정(`detect_file_format`), HTML 응답 판정, 문서 종류 가르기(`classify_document_kind`), 라벨 불일치(`find_label_mismatch`) |
| `models.py` | 결과 데이터(`ListedNotice`·`AttachmentRef`·`ComplexInfo`·`CollectedNotice`·`CollectedFile`·`CollectResult`)와 첨부 쓰임 `AttachmentUse` |
| `lh_client.py` | `LHNoticeClient`: 공공데이터포털 LH 목록·상세 API와 LH 첨부 서버 호출(재시도·요청 간격·키 가림) |
| `lh.py` | `LHCollector`: LH 어댑터. 목록 쪽 넘김, 상세 → 첨부 참조·단지 목록, LH 라벨로 쓰임 정하기, 이미지 뷰어 두 단계 |
| `sh_client.py` | `SHNoticeClient`: SH 청약 게시판 목록·상세 HTML과 첨부 다운로드(`innoFD.do`, Referer) 호출. 처음 요청 전 `robots.txt` 확인, 재시도·요청 간격(295) |
| `sh.py` | `SHCollector`: SH 어댑터. 주택임대 종류 코드(`splyTy`)마다 목록 쪽 넘김, 상세 스크립트 `initParam.downList`로 첨부 참조, 파일명으로 공고문 고르기(라벨 "공고문(PDF)"·"공고문(HWP)") |
| `gh_client.py` | `GHNoticeClient`: GH 청약센터 목록·상세 HTML과 CDN 첨부 다운로드(`selectFileDown.do`, Referer) 호출. 처음 요청 전 두 호스트의 `robots.txt` 확인, 재시도·요청 간격(296) |
| `gh.py` | `GHCollector`: GH 어댑터. 목록 쪽 넘김과 기간 거르기, 상세 `selectFileDown.do` 링크로 첨부 참조, 파일명으로 쓰임 정하기 |
| `ordering.py` | 배치 후보 처리 순서 `order_candidates`(518). 접수가 끝난 글(목록 상태 「마감」·지난 마감일) 맨 뒤, 정정 글 앞, 나머지 게시일 최신순. 마감일·상태는 목록 칸(LH `CLSG_DT`·`PAN_SS`, GH `deadline`·`state`)을 `ListedNotice.closes_on`·`is_closed`로 읽는다. SH 목록에는 없다 |
| `products.py` | `classify_product`: 목록 유형 코드(LH `UPP_AIS_TP_CD`·`AIS_TP_CD`, SH `splyTy`, GH `bizTyNm`)로 공급 유형 매핑 후보를 고르고, 여럿이면 제목에 상품명이 든 행 하나(294). 못 고르면 None(UNCLASSIFIED) |

어댑터는 세 가지만 한다: 목록 받기(`fetch_notices`), 상세·첨부 목록 받기(`fetch_detail`), 첨부 바이트 받기(`fetch_attachment`). 실패는 `ExternalServiceError`로 올린다.

### LH 단지 목록 (504)

- 상세 `dsSbd`의 단지마다 `ComplexInfo`(단지명·주소·상세주소·세대수·입주 예정월)를 `CollectedNotice.complexes`에 남긴다. 값은 원값 그대로이고 좌표는 없다. `--out` JSON에 함께 나온다.
- 칸 이름이 공급정보 유형마다 다르다. 대부분 `LGDN_ADR`·`LGDN_DTL_ADR`·`LCC_NT_NM`·`HSH_CNT`이고, 분양전환(060)은 `LCT_ARA_ADR`·`LCT_ARA_DTL_ADR`·`BZDT_NM`·`SUM_TOT_HSH_CNT`다. 주소가 동까지만이고 번지·도로명이 상세 칸에 오는 경우가 있어(`경기도 구리시 갈매동` + `갈매중앙로25 (갈매6단지)`) 위치를 찾을 때는 두 칸을 합친다.
- 매입·전세임대 상세에는 이 블록이 없다(10/24 녹화 37건). SH·GH는 빈 목록이다. DB에는 아직 저장하지 않는다.

### SH (295)

- 목록에는 공급유형 칸이 없어 주택임대 종류 코드(`SH_SUPPLY_TYPES`, 기본 전체)마다 따로 받고, 그 코드를 `listing["splyTy"]`로 남긴다. 처리 여부는 공급 유형 매핑이 정한다(매핑에 없는 유형은 배치가 목록 단계에서 거름).
- 첨부에 기관 라벨이 없다. 파일명에 "공고"가 있고 양식·별첨·주택목록·명단 낱말이 없으면 공고문으로 보고 라벨 "공고문(PDF)"(받음)·"공고문(HWP)"(PDF가 없을 때만 받음)을 붙인다. "공고"가 없는 PDF를 공고문으로 고르지 않는다(185).
- 요약본과 변경사항·신구대조표는 공고문에서 뺀다. 변경 문서는 공통 분류가 `CHANGE_NOTE`로 정한다. "붙임"이 든 이름은 "공고문"도 있을 때만 공고문이다(`[붙임1] … 모집 공고문.pdf`, 373).
- 코드 02는 재개발임대·공공원룸 등이 섞여, 제목에 "국민임대"·"재개발임대"가 있어야 그 상품으로 분류한다. 없으면 미분류다(373·307).
- 코드 13("도시형생활")에는 매입임대 공고와 원룸·협동조합주택 등이 섞여, 제목에 매입 상품명이 있어야 분류한다(307). "(Ⅰ유형) 전세임대"처럼 상품 번호를 앞에 쓴 제목은 번호를 상품명 뒤로 옮겨 비교한다.
- 제목의 정정 표시는 원값 그대로 둔다. 배치가 `corrections.py`로 가른다(368): 맨 앞 `[정정]`·`[수정]`·`(수정)`·`[정정_…]`·`[재정정_…]`, 끝 `(수정)`·`: 신청기간 연장`은 강한 정정, 끝 `주택정보 추가`·맨 앞 `[변경]`은 약한 표시, 맨 앞 `[취소]`는 취소다. 공고명 안의 `수정구`·`수정동`·`수정계약`은 표시가 아니다. SH는 원공고를 지우는 일이 많아 대부분은 정정 표시를 남긴 새 공고가 된다.

### GH (296)

- `apply.gh.or.kr`만 쓴다. `www.gh.or.kr`은 robots.txt가 전체 차단이다.
- 목록에 날짜 필터가 없다. 쪽을 넘기며 기간으로 거르고, 쪽 전체가 시작일보다 오래되면 멈춘다(게시일 내림차순). 유형 이름·지역·마감일·상태는 `listing`의 `bizTyNm`·`region`·`deadline`·`state`에 남는다. 분류 코드(`searchCate`)를 주면 그 분류만 받는다(기본 전체).
- 첨부는 상세의 "공고문" 칸에 모두 있고 기관 라벨이 없다. 파일명에 "공고"나 "모집"이 있고 제외 낱말이 없으면 공고문으로 본다. 옛 글은 공고문 이름에 "추가모집"만 있다.
- 신구대조표·전후표·정정사항·변경사항은 공고문에서 빼고 라벨 없이 둬서 공통 분류가 `CHANGE_NOTE`로 정한다. 카탈로그(카탈로그·카달로그·카다록·팸플릿 등)는 `LINK_ONLY`, 이미지 첨부는 `DISPLAY`다.
- 정정 글은 같은 게시글(`pbancNo`)의 첨부를 바꿔 끼운다. 게시일은 그대로이고 첨부 다운로드 주소의 `v=`(갱신 시각)만 뒤다(11/07 확인: 778 게시 01-29·정정 공고문 `v=20260202…`, 788 게시 04-23·첨부 `v=20260504…`). 배치가 저장한 글을 `recheck_notice`(`base.py`)로 상세만 다시 받아 첨부 주소를 비교하고, 바뀌었으면 같은 공고의 새 버전으로 처리한다(366, `worker/batch.py`).

## 받을 첨부

| 쓰임 | 대상(LH 기준) | 처리 |
| --- | --- | --- |
| `ANALYZE` | 공고문(PDF)·정정공고문(PDF)·기타 첨부(별표·Q&A·주택목록 xlsx·양식·ZIP 양식 묶음) | 받는다. 양식(FORM)을 뺀 나머지를 파이프라인이 파싱한다(배치 흐름 294) |
| `NOTICE_FALLBACK` | 공고문(hwp)·정정공고문(HWP) | 같은 공고의 공고문 PDF를 못 받았을 때만 받는다. 아니면 URL만 |
| `DISPLAY` | 단지 이미지(`dsSbdAhfl`: 단지배치도·단지조감도·동호배치도·위치도 등) | 받되 파싱하지 않는다. 주소가 HTML 뷰어라 뷰어의 첫 `<img src>`로 한 번 더 받는다 |
| `LINK_ONLY` | 카탈로그·정정카탈로그(홍보 팸플릿 PDF) | 받지 않고 원본 URL·라벨만 남긴다(1차 MVP 아님, 2차에 필요하면 URL로 받는다) |

- 형식은 라벨·확장자가 아니라 앞 바이트로 정한다(실패 정책 Q3). 다르면 수집시도에 `LABEL_MISMATCH`(예: "공고문(PDF)" 라벨의 주택목록 xlsx).
- 문서 종류: 라벨이 공고문이면 NOTICE(엑셀이면 주택목록). 그 밖은 파일명 낱말(Q&A·양식 → 주택목록 → 별표·변경)과 형식(엑셀 → 주택목록, ZIP → 양식).
- 저장 키는 `raw/{content_hash}.{확장자}`(이미지는 jpg·png·bmp). 이미 있으면 다시 쓰지 않는다.

## 수집상태·수집시도

- 상세 실패 → `DETAIL_FAILED`. 분석용 첨부가 하나라도 실패했거나 공고문을 하나도 못 받으면 `ATTACHMENT_MISSING`. 그 밖은 `COMPLETE`. 표시용 첨부 실패는 상태를 바꾸지 않는다(실패 정책 4.1). 주택목록 실패도 상태를 바꾸지 않는다. 영구히 없는 파일이면 그 공고가 배치 자리를 계속 차지하기 때문이다. 주택 없이 저장되고 수집시도에 실패가 남는다(285).
- 실패: HTTP 오류(재시도 뒤), 빈 파일, 파일 대신 HTML, 표시용인데 이미지가 아님.
- 목록 1회·상세·받은 첨부마다 `CollectAttempt` 한 건. 받지 않은 첨부(`LINK_ONLY`)는 남기지 않는다.

## 두지 않는 것

- DB 저장(공고·버전·문서·수집시도 행), 파이프라인 연결 → 배치 흐름(`worker/batch.py`, 294).
- 게시 페이지 스냅샷 해시 → 별도 티켓. LH 상세 HTML(`apply.lh.or.kr`)은 11/07 자동 요청에 임시페이지만 돌려줘 원본 공고 번호를 읽지 않는다(367). GH 정정 재수집은 366(첨부 주소 비교).
- 파일 내용 해석 → `parse/`, `extract/`.
- 기관 사이트에 부담을 주는 요청. 요청 사이에 간격(`LH_REQUEST_INTERVAL_SECONDS`, 기본 1초)을 둔다.
