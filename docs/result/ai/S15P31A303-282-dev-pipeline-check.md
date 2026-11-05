# S15P31A303-282 — 개발 서버 공고 처리 흐름 점검 (여러 공고)

## 1. 머리말

- 티켓: [S15P31A303-282](https://ssafy.atlassian.net/browse/S15P31A303-282)
- 브랜치: `docs/S15P31A303-282-dev-pipeline-check`
- 계획서: [S15P31A303-282-dev-pipeline-check.md](../../plan/ai/S15P31A303-282-dev-pipeline-check.md)
- 한 줄 요약:
  - 개발 서버에서 ai-worker 이미지(`oinkoink-ai:37c3a3f2`)로 `run-local`을 돌려 새 공고 4건을 처리했다. 3건은 저장·공개됐고, 암호 PDF 1건은 FAILED 차수 대신 처리가 죽었다. GMS는 추정 합계 19,755크레딧이다.
  - 공급 유형 매핑표가 비어 개발 서버 판정 API가 저장된 6건 모두에 `NOT_SUPPORTED`를 돌려준다.
  - 저장된 규칙 대부분이 검증을 통과했지만, 조건을 잘못 나누거나(순위·미성년 예외) 만원 단위 표를 검증이 틀리게 거르는 등 판정 결과를 틀리게 만들 문제가 있다.

## 2. 구조

- 바뀐 파일: 계획서·이 결과 문서뿐이다. 처리 코드는 고치지 않았다.
- 서버(`ubuntu@k15a303.p.ssafy.io`) `~/282-check/<공고>/`: manifest·원본·`store/`(llm-cache)·`out/`(report.json·extraction-result.json)·실행 로그. 확인용 `precheck_pdf.py`·SQL 파일.
- 개발 서버 DB(`housing`)에 새로 저장된 공고 버전: `NV-282-LH01-1`(5번), `NV-282-LH02-1`(6번), `NV-282-LH03-1`(7번). S3 `raw/`·`parsed/`·`runs/`에 원본·파싱 응답·처리 기록.

## 3. 코드 — 실행 방식과 공고별 결과

### 실행 방식

```bash
docker run --rm --network oinkoink --env-file /opt/oinkoink/env/ai-worker.env -v /home/ubuntu/282-check:/work oinkoink-ai:37c3a3f2 python -m oinkoink_ai.worker run-local /work/<공고>/manifest.json --store-dir /work/<공고>/store --out /work/<공고>/out --save-db --s3 [--credit-limit N]
```

- 키는 서버 env 파일(`ai_worker` 계정·S3·GMS·Upstage)을 그대로 썼다. 로컬로 옮기지 않았다.
- 실제 호출 전에 이미지 안에서 `parse/pdf.py`의 `_open_reader`만 불러 PDF가 열리는지 먼저 봤다(크레딧 0).
- manifest의 `source_notice_ids`·`post_url`은 실제 게시글 키가 없어 `282-LH0n`·LH 목록 주소로 채웠다.

### 공고별 결과

| # | 공고 | 쪽 | 결과 | GMS 추정 | 조항 | 규칙(UNRESOLVED) | 데이터 객체 | 선정방식 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1~3 | 제주 청년매입·청년 전세임대·SH 행복주택 | | 재현이 적재(공개 차수 있음). 점검 대기 | 0 | | | | |
| 4 | SH 2026 다자녀 매입임대(암호 PDF) | ? | 처리 중단(`DependencyError`), DB·report 없음 | 0 | – | – | – | – |
| 5 | LH(전북) 2026 일반 매입임대 | 9 | SAVED·COMPLETE·공개 (`NV-282-LH01-1`) | 6,916 (1차 6,646 상한 초과 DEFERRED + 2차 270) | 258 | 10 (0) | 모집단위 1·임대조건 1(금액 없음)·일정 1 | 순위 → 우선 → 기타 → 추첨 |
| 6 | LH 2026 전세임대형 든든주택 1·2순위 | 10 | SAVED·PARTIALLY_UNRESOLVED·공개 (`NV-282-LH02-1`) | 4,095 | 229 | 10 (1) | 모집단위 1·임대조건 1·일정 7 | 순위 |
| 7 | LH 김제하동 국민임대 예비입주자(60세 이상, 선착순) | 17 | SAVED·PARTIALLY_UNRESOLVED·공개 (`NV-282-LH03-1`) | 8,744 | 538 | 15 (2) | 모집단위 2·임대조건 2(금액 있음)·일정 2 | 자격 → 선착순 |

### 4번 — 암호 PDF는 FAILED 차수가 되지 않고 처리가 죽는다

- `304925_2.pdf`는 빈 암호로 열리는 AES 암호 PDF다. 이미지에 `cryptography`가 없어 pypdf가 `DependencyError`를 낸다.
- `_open_reader`는 `PdfReadError`·`ValueError` 등만 잡아 `PdfOpenError`로 바꾼다. `DependencyError`는 잡지 않아 `run-local`이 종료 코드 1로 끝났다. README가 말하는 "문서만 든 FAILED 차수 저장"이 일어나지 않았고 `report.json`도 없다.
- 배치에서는 같은 공고를 다음 배치마다 다시 잡고 다시 죽을 수 있다. 실제로는 열 수 있는 파일이라 `cryptography`를 넣으면 정상 처리될 가능성이 크다.

### 개발 서버 — 공급 유형 매핑표가 비어 있다

- `housing.supply_type_mapping`이 0행이고 1~3번 공고의 `supply_type_mapping_id`가 비어 있다. 판정 DB 로더는 매핑이 없으면 `judgment_enabled=false`(`store/bundle_store.py`)라 개발 서버 판정 API는 어떤 공고도 판정하지 않는다. 283 전에 매핑 행이 필요하다.

### 5번 — LH(전북) 일반 매입임대

- 기본 상한(2,000 + 500 × 9 = 6,500)을 선정방식 묶음 직전에 넘어 DEFERRED가 됐다. 같은 store로 `--credit-limit 9000`을 주자 앞 13묶음은 캐시(0)였고 선정방식만 270이 들었다.
- 묶음 13개 중 9개(B01·B06~B12·B18)는 규칙 0개인데 호출마다 약 400씩, 합쳐 약 4,200을 썼다. 쪽당 약 770이다.
- 공고문과 다른 점:
  - 1순위 "월평균소득 70% 이하 장애인"이 `DISABLED`(장애인이면 1순위)와 `INCOME`(소득만 맞으면 1순위) 두 규칙으로 갈라졌다. 장애인이 아니어도 소득만으로 1순위가 될 수 있다.
  - `RANK=1 INCOME`과 `RANK=2 INCOME`의 조건이 같고, 둘 다 칸이 빈 외부 기준표(`LT-…-B04-01`, origin EXTERNAL)를 본다. 공고 안의 70%·100% 표는 신청 자격 `APPLY|INCOME` 규칙 2개에 붙었고 두 규칙의 natural_key가 같다.
  - 순위별 신청 일정표(1순위 우선 / 1순위 일반·2순위의 게시·열람·접수·발표·계약)가 빠지고 공고일만 남았다.
  - 자산 규칙이 없다(공고에 자산 기준이 있는지는 미확인).
  - 임대조건 금액은 첨부 "공급가능주택 목록"에만 있어 비었다(추출 기록 unextracted에 사유).

### 6번 — LH 전세임대형 든든주택

- 기본 상한이면 7,000인데 4,095로 끝났다(상한 10,000으로 실행).
- 소득·자산 기준이 없는 상품이고 그런 규칙도 뽑히지 않았다(맞음). 일정 7개는 공고와 같다.
- 공고문과 다른 점:
  - 선정방식이 `steps: ["RANK"]`뿐이다. 공고는 "순위 → 추첨"이다.
  - 1순위 다자녀(19세 미만 자녀 2명 이상)가 `has_children == true`로 뽑혔다. UNRESOLVED로 걸러졌다.
  - `FOREIGNER`·`CONTRACT_HISTORY` 규칙은 조건이 null이고 효과가 CANNOT_APPLY다. 엔진은 조건 null을 UNSUPPORTED로 본다(`judgment/evaluate.py`).
  - 무주택 규칙 3개(본인·세대 범위 2개)가 같은 natural_key로 겹친다.
  - 나이 19세 이상 규칙이 있는데 공고는 일부 미성년 세대주(외국인 부모 한부모가족)도 신청 가능하다고 한다.
  - 경로가 `applicant_type: OTHER`이고 natural_key에 공고 제목이 들어갔다.

### 7번 — LH 김제하동 국민임대(60세 이상, 先계약 後검증)

- 상한 15,000으로 실행해 8,744로 끝났다(기본 상한 10,500 안).
- 맞게 뽑힌 것: 60세 이상 규칙, 주택형 34·42형 임대조건(보증금·월임대료·계약금·잔금), 현장접수 기간, 선정방식 "자격 → 선착순"(지역·순위·배점 무관 先계약 後검증 문구 포함). 선착순 공고 형태를 그대로 잡았다.
- 공고문과 다른 점:
  - **만원 단위 표를 검증이 거른다.** 자산 표(C-0051)는 "총자산 34,500 / 자동차 4,542"(만원)인데, 원 단위로 바꾼 345,000,000을 숫자 대조가 "근거 원문에 없음"(NO_EVIDENCE)으로 봤다. B07·B08·B20이 이 실패로 재추출(호출 2번씩, 약 4,600)을 했고, 자산·자동차 규칙은 상수 비교로 남아 UNRESOLVED다. 표 머리의 "(만원 단위)"를 숫자 대조가 쓰지 않는 것으로 보인다.
  - **소득 규칙이 없다.** 소득 기준표(도시근로자 월평균소득 표)는 뽑혔지만 그 표를 쓰는 규칙이 없다. 판정에서 소득을 보지 않게 된다.
  - **미성년자 예외가 필수 조건 두 개로 갈라졌다.** 공고는 "미성년자는 신청 불가, 단 예외(자녀를 둔 세대주 등)"인데 `OTHER_ADULT`(19세 이상)와 `CHILDREN`(세대주이면서 자녀 있음)이 각각 ELIGIBLE 규칙이 됐다. 두 규칙이 모두 맞아야 하므로 자녀 없는 60세 이상 신청자가 부적격이 된다. 5번은 같은 문장을 `any`(또는)로 맞게 뽑았다.
  - 조건이 null인 규칙이 6개다(동의·형제 부양·외국인 3개·불법전대). 외국인은 ELIGIBLE 1개와 CANNOT_APPLY 2개가 같은 natural_key로 겹친다.
  - 자산 기준표가 같은 내용으로 3벌(B07·B08·B20) 남았다.
  - 경로 이름이 "■ 사회취약"(`OTHER`)이다. 공고 전체가 한 경로인데 가점 항목 제목이 경로 이름이 됐다.

### 판정 API 읽기 확인

- 개발 서버 ai-api에 빈 사용자 사실로 묶음 판정 요청(`POST /internal/judgments/batch`)을 보냈다.
- 저장된 6건(1~3번, 5~7번)은 모두 `NOT_SUPPORTED`, DB에 없는 4번은 `NOT_READY`다. 번들은 읽히지만 매핑이 없어 판정 개방이 꺼져 있다.

## 4. 검증 결과

| 명령·확인 | 결과 |
| --- | --- |
| `ssh … whoami; groups` | `ubuntu`, `docker` 그룹 |
| `docker ps`·`docker inspect` | ai-worker·ai-api `oinkoink-ai:37c3a3f2`(230 `daadfdf` 포함) |
| 4번 사전 확인(`precheck_pdf.py`) | `DependencyError` |
| 4번 `run-local --save-db` | 종료 코드 1, DB 행 없음(`notice_version` 조회로 확인) |
| 5번 `run-local --save-db --s3` | 1차 종료 코드 3(DEFERRED 6,646/6,500), 2차 `--credit-limit 9000` 종료 코드 0, SAVED·공개 |
| 6번 `run-local --save-db --s3 --credit-limit 10000` | 종료 코드 0, SAVED·공개 |
| 7번 `run-local --save-db --s3 --credit-limit 15000` | 종료 코드 0, SAVED·공개 |
| `housing.supply_type_mapping` 조회 | 0행 |
| `POST http://ai-api:8000/internal/judgments/batch`(빈 사용자 사실, 7건) | 저장된 6건 `NOT_SUPPORTED`, 4번 `NOT_READY` |

- 문서만 바뀌어 `pytest`·lint는 실행하지 않았다.

## 5. 남은 것·위험

- 완료 기준:
  - [x] 공고 3건 이상 처리 또는 멈춘 단계 기록: 5·6·7번 저장, 4번 멈춘 단계·사유 기록.
  - [x] 공고별 확인 결과표: 3절.
  - [ ] 판정 API가 읽을 수 있다: 번들은 읽히지만 `supply_type_mapping` 0행이라 `NOT_SUPPORTED`. 매핑 행을 누가 어떤 값으로 넣을지 정해야 한다(재현·석호).
  - [ ] 재현에게 공유: 아래 목록을 아직 전달하지 않았다.
- 재현에게 넘길 문제:
  1. 암호 PDF: `cryptography` 미설치 + `_open_reader`가 `DependencyError`를 잡지 않음(4번).
  2. 숫자 대조가 만원 단위 표를 NO_EVIDENCE로 거름 → 재추출 비용·자산 규칙 UNRESOLVED(7번).
  3. "A 이면서 B"·"원칙 + 예외" 조건을 독립 ELIGIBLE/ASSIGN_RANK 규칙으로 나눔(5번 1순위 장애인, 7번 미성년 예외).
  4. 순위별 소득 규칙이 같은 외부 표를 봄(5번), 소득 규칙 누락(7번).
  5. 선정방식 단계 누락(6번 추첨), 순위별 일정표 누락(5번).
  6. 조건 null 규칙·같은 natural_key 규칙 겹침·같은 표 여러 벌(5·6·7번).
  7. 비용: 규칙 0개 묶음의 고정비(5번 약 4,200), 쪽당 410~770로 기본 상한(2,000 + 500 × 쪽수)에 9쪽 공고가 걸림.
- 1~3번(재현 적재분)은 판정 API가 번들을 찾는 것까지만 봤고 객체 내용은 점검하지 않았다.
- 서버 `~/282-check/`에 원본·결과가 남아 있다. 정리할지 정한다.
- 전달 상태: 미커밋·미push.
