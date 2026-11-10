# 상품 평가셋 (S15P31A303-232)

상품마다 "이 공고·이 사람이면 판정 정답은 이것"을 모은 평가 데이터다. 결정 14·58에 따라 상품별 평가셋을 통과한 상품만 판정을 연다(`supply_type_mapping.judgment_enabled`). 여기에는 정답과 판정 개방 기준·절차·기록을 둔다. 평가 실행기는 `oinkoink_ai.evaluation`(171)이다.

- 정답은 **공고 원문(공고문·Q&A)만 보고** 썼다. 파이프라인 추출 결과·222 샘플·U4 정답을 보거나 베끼지 않았다(AI 평가 계획 "정답" 절).
- 초안은 Claude가 원문을 읽고 썼고 재현이 원문과 대조해 확정한다. 상태는 아래 케이스 표에 적는다.
- 엔진 단위 정답(`tests/fixtures/judgment_cases`, U4)과 다르다. 그쪽은 규칙 id로 조건별 결과까지 맞추고, 여기는 추출이 무엇을 내든 **원문 기준으로 맞아야 하는 결과**만 본다.
- `ai/.dockerignore`가 `eval/`을 이미지에서 뺀다.

## 대상

| 폴더 | 상품(`product_key`) | 공고 | 판정일 | 범위 |
| --- | --- | --- | --- | --- |
| `cases/lh-youth-purchase/` | `LH\|PURCHASE\|청년매입임대` | LH 제주 청년 매입임대 `NV-M08-1`(공고일 2026.10.02, 29쪽 + Q&A) | 2026-10-14(청약 기간) | 청년 경로, 1~3순위 |
| `cases/sh-happy/` | `SH\|HAPPY\|행복주택` | SH 2026년 2차 행복주택 `NV-SH428-1`(공고일 2026.08.28, 64쪽) | 2026-09-09(인터넷 청약 첫날) | 대학생·청년 계층 **일반공급**만. 우선공급(배점, 가점 엔진 275 뒤)과 신혼부부·한부모·고령자·주거급여 계층은 2차. 출생자녀 가산 사례(SHH-15~17, -488)는 청년 경로로 채점하고, 같은 사람이 해당하는 한부모 경로는 결과만 본다 |
| `cases/lh-youth-jeonse/` | `LH\|JEONSE_LEASE\|청년전세임대` | LH 2026 청년 전세임대 1순위 수시 `NV-YJ26-1`(11쪽 + Q&A) | 2026-11-02(신청일 = 기준일) | 1순위 유형(수급자·한부모·차상위) |
| `cases/lh-general-purchase/` | `LH\|PURCHASE\|일반매입임대` | LH 전북 일반 매입임대 `NV-282-LH01-1`(공고일 2026.09.29, 9쪽) | 2026-10-12(1순위 접수 첫날) | 1·2순위 |
| `cases/lh-dd-jeonse/` | `LH\|JEONSE_LEASE\|전세임대형든든주택` | LH 2026 전세임대형 든든주택 1·2순위 `NV-282-LH02-1`(공고일 2026.04.21, 10쪽) | 2026-05-04(신청 첫날) | 1순위 신생아·다자녀, 2순위 신혼·예비신혼 |
| `cases/lh-national/` | `LH\|NATIONAL\|국민임대` | LH 김제하동 국민임대 예비입주자 `NV-282-LH03-1`(공고일 2026.09.07, 17쪽) | 2026-09-15(접수 첫날) | 60세 이상 신청자격(순위·배점 없음) |
| `cases/lh-happy/` | `LH\|HAPPY\|행복주택` | LH 정선사북 행복주택 추가모집 `NV-LH-2015122300020995-1`(공고일 2026.11.04, 41쪽) | 2026-11-23(신청 접수 첫날) | 대학생·청년·신혼부부·한부모가족 일반공급, 1~3순위 |
| `cases/lh-permanent/` | `LH\|PERMANENT\|영구임대` | LH 광주오치1 영구임대 예비입주자 `NV-LH-2015122300020978-1`(공고일 2026.10.27, 34쪽), 광주하남1 `NV-LH-2015122300020980-1`(같은 양식, 1순위만 모집), 여수미평1 `NV-LH-2015122300020897-1`(공고일 2026.10.20, 여수시 거주, 1순위만 모집) | 2026-11-09(신청 접수 첫날) | 일반공급 1·2순위(배점 없음) |

원문 파일은 `shim/2026-10-30/230-handoff/*/files/`(저장소 밖)에 있다. 230에서 추출한 공고와 같다. LH 3건(S15P31A303-170)은 -282에서 개발 서버로 처리한 공고이고, 원문은 개발 서버 `~/282-check/<공고>/files/notice.pdf`에 있다.

LH 3건의 경로는 `applicant_type`으로 가리킨다. 전북은 공고 제목의 "일반"으로 `GENERAL`, 든든·김제는 제목·계층에 대상 낱말이 없어 `OTHER`다(경로를 만드는 규칙 `extract/notice_prep.py` `_build_tracks`).

## 케이스 파일

케이스 1개 = 파일 1개(`<case_id>.json`).

| 칸 | 뜻 |
| --- | --- |
| `case_id`, `title` | 케이스 id(`LYP-`·`SHH-`·`LYJ-`), 한 줄 설명 |
| `product_key`, `notice_version_id` | 상품, 공고 버전 |
| `judge_date` | 판정일(판정 API `judge_date`) |
| `person` | 판정 계약 `Person` 그대로(`profile_version`·`facts`·`unknown_fields`·`members`·`history`). 칸 이름은 카탈로그 식별자다(-414, 대응 칸이 없는 옛 칸은 지움) 1-4 답(`has_co_registered_members`)이 없으면 입력 필요가 되므로(-460) 사례마다 넣는다 |
| `expected.notice.result` | 공고 대표 결과 |
| `expected.tracks[]` | 경로별 정답. 경로는 id 대신 `applicant_type` + `supply_class`(null이면 아무 공급구분)로 가리킨다 |
| `notes[]` | 결과를 가른 조건과 근거 쪽. 채점하지 않는다(원문 대조·원인 찾기용) |
| `trap` | 함정 종류. `WRONG_ELIGIBLE`(잘못된 "지원 가능"을 내기 쉬운 경우), `SUM_ASSET`(합산 자산 경계) |

`expected.tracks[]`의 칸(null이면 채점하지 않는다):

| 칸 | 뜻 |
| --- | --- |
| `result` | 경로 결과(`ELIGIBLE`·`INELIGIBLE`·`NEEDS_INPUT`·`NEEDS_REVIEW`) |
| `best_rank` | 경로 결과를 낸 순위 묶음 번호. 경로가 INELIGIBLE이면 null |
| `ranks` | 순위 묶음별 결과 `{"1": …, "2": …}` |
| `expected_rank` | 예상 순위(`rank.value`, ELIGIBLE일 때) |
| `main_reason` | 대표 사유 코드 |
| `fields_to_ask` | 물을 칸. 본인 칸은 카탈로그 이름(`applicant_monthly_income`), 세대원 칸은 `PARENT.monthly_income`처럼 관계 + 세대원 행 칸 이름(부모 2명이어도 한 번) |

결합 규칙은 U4를 따른다: 순위 묶음 중 가장 좋은 결과(ELIGIBLE > NEEDS_INPUT > NEEDS_REVIEW > INELIGIBLE, 같으면 높은 순위)가 경로 결과이고, 경로 중 가장 좋은 결과가 공고 대표 결과다. 형식 검사(`tests/eval/test_eval_cases.py`)가 이 계산을 다시 해 본다. 원문만으로 결과가 갈리지 않는 순위 묶음은 `ranks`에서 빼고 채점하지 않는다(SH 1순위 지역에도 해당하는 사람의 2순위: SHH-04 청년, SHH-08·09 대학생).

사람 정보 칸 이름은 222 샘플·추출 지시와 같은 임시 컬럼(`extract/columns.py`)이다. U1 컬럼이 확정되면 함께 고친다. 판정에 쓰일 만한 칸은 케이스마다 모두 채워, 빠진 칸 때문에 결과가 갈리지 않게 했다(정보 부족 케이스만 일부러 뺐다).

- 본인 주택은 `owns_house_self`만 넣는다. 세대범위에 본인(`SELF`)이 든 규칙(`member: owns_house`)도 엔진이 본인 칸으로 읽는다(233).

### 자가 확인 규칙 (-392)

자가 확인 질문과 답(233의 `self_checks/` 파일, 363의 케이스별 `self_check_answers`)은 -392에서 없앴다. 판정 엔진은 재추출 전 자가 확인 규칙을 답 없이 이렇게 읽는다.

- 효과가 막는 쪽(`CANNOT_APPLY`·`VOID`, 예: 외국인입니까?·중복 신청)이면 직접 확인할 사항이다. 종합에서 빠져 경로 결과에 영향이 없다.
- 그 밖(순위·통과 조건, 예: 든든 「다자녀 가구입니까?」 1순위, SH 성년자·청약 가입)은 확인 필요(`UNSUPPORTED`)다.

정답(`expected`)은 원문 기준 그대로 두었다. 그래서 통과 조건형 자가 확인 규칙이 결과를 가르는 상품은 -415 재추출로 그 조건이 칼럼이 되기 전까지 평가에서 떨어진다(11/05 `eval-20261105T060157Z`: 든든 8/13). 그래서 -392 배포 전에 개발 서버의 든든주택을 닫는다.

## 평가 실행기 (171)

232의 임시 채점 스크립트를 `oinkoink_ai.evaluation`으로 옮겼다(채점 칸·지표는 그대로).

```bash
cd ai
uv run python -m oinkoink_ai.evaluation --extraction-dir <추출 결과 폴더> --out <보고서.json>
# 상품 하나만: --product "LH|PURCHASE|청년매입임대"
```

- `--extraction-dir` 아래 `extraction-result.json`을 모두 찾아 공고 버전 id로 맞추고, 케이스마다 판정 엔진 `judge()`를 부른다. 엔진 코드는 import만 한다.
- 같은 유형의 경로가 여럿이면 가장 좋은 결과의 경로로 비교한다.
- 지표(상품별): 처리 실패, 공고 대표 일치, 경로 일치(`result` + `best_rank`), 순위 묶음 일치, 물을 칸 일치, 예상 순위 일치, 대표 사유 일치, 잘못된 "지원 가능"(공고·경로·순위 묶음 단위), 케이스 구성(지원 가능 정답·함정 수).
- 보고서: 실행 id(`eval-<UTC 시각>`), git 커밋, 판정 엔진 버전, 공고 버전별 규칙 수·`rule_revision`, 상품별 지표·합격 여부·떨어진 이유, 케이스별 채점. 불합격은 정상 결과라 종료 코드는 0이다.
- 추출 결과가 저장소에 없어 CI에서는 돌리지 않는다. 판정 엔진 단위 정답(U4)은 `tests/judgment`가 CI에서 돈다.

### 추출 결과 받기

추출 결과(`extraction-result.json`)는 저장소에 넣지 않는다.

- 개발 DB 공개 차수(233부터 기준선은 이것으로 잰다): 개발 서버에서 `ai_api` 계정으로 `store/notice_store.get_extraction_result`를 불러 읽기만 한다. 6개 공고 모두 이 방법으로 받았다(233 결과 문서).
- 230 3건: 230 처리 기록을 `run-local --replay`로 재생한다(232 결과 문서). 규칙 수는 개발 DB 공개 차수와 같았다(제주 26·SH 98·전세 6).
- 282 LH 3건(170): 개발 서버 `~/282-check/<공고>/out/extraction-result.json`(-282 run-local 결과)을 내려받아 쓴다. 개발 DB 공개 차수와 규칙 id·내용이 같은 것을 확인했다(전북 10·든든 10·김제 15 규칙). 다시 추출하지 않는다. 지금 develop은 -298·-302로 추출 지시가 바뀌어 같은 규칙이 나오지 않는다.

`--extraction-dir` 아래 하위 폴더 이름은 상관없다. 공고 버전 id로 맞춘다.

개발 DB 공개 차수 받기(개발 서버에서, 읽기만). `ai_api` 계정 설정으로 붙고 공고 버전마다 `<공고 버전 id>/extraction-result.json`을 쓴다.

```bash
mkdir -p ~/eval-ext && cd ~/eval-ext
docker run --rm -i --user "$(id -u):$(id -g)" --network oinkoink \
  --env-file /opt/oinkoink/env/ai-api.env -v "$PWD:/work" oinkoink-ai:<배포 태그> \
  python - NV-M08-1 NV-SH428-1 <<'EOF'
import sys
from pathlib import Path
from oinkoink_ai.core.config import Settings
from oinkoink_ai.store.db import open_connection
from oinkoink_ai.store.notice_store import get_extraction_result
with open_connection(Settings()) as conn:
    for nv in sys.argv[1:]:
        out = Path("/work") / nv
        out.mkdir(exist_ok=True)
        result = get_extraction_result(conn, nv)
        (out / "extraction-result.json").write_text(result.model_dump_json(by_alias=True), encoding="utf-8")
EOF
```

## 판정 개방 (171)

결정 14·58, AI 평가 계획 v1.3: 상품별 평가셋을 통과한 상품만 판정을 열고(`supply_type_mapping.judgment_enabled`), 회귀에서 떨어지면 닫는다. 평가 실행기와 `judgment_enabled` 갱신은 지영 담당이고, 값을 읽어 "분석 미지원"을 표시하는 것은 BE다.

### 합격 기준 (상품별, 모두 만족)

1. 처리 실패 0(추출 결과 없음 포함)
2. 잘못된 "지원 가능" 0. 공고 대표·경로·순위 묶음 단위 모두
3. 잘못된 "지원 불가" 0(정답이 지원 가능인데 지원 불가), 맞는 경로 없음 0. 정답과 다른 경로 결과는 "확인 필요"·"입력 필요"만 허용한다. 순위를 확정하지 못해 대표 순위가 낮게 나오는 것도 허용한다(11/06 재현·지영 결정, 아래)
4. 케이스 8건 이상, 그중 지원 가능 정답 1건 이상·함정(`trap`) 1건 이상
5. 평가는 판정을 열 공고 버전의 지금 추출 결과(개발 DB·운영 DB 공개 차수)로 한다

- 1차(11/5 배포)는 상품당 공고 1건으로 판단한다. 평가 계획의 "상품당 공고 3건 이상·정정 쌍 1건"은 2차에 4번에 더한다.
- 전체 칸 일치·물을 칸·예상 순위·대표 사유는 보고만 하고 합격 조건에 넣지 않는다(평가 계획 v1.3).
- 3번은 11/06에 바꿨다. 이전에는 경로 일치 100%(`result` + `best_rank`)였다. 원문 조건을 담을 칸이 카탈로그에 없으면 엔진은 "지원 가능" 대신 "확인 필요"를 내는데(설계), 이것까지 오답으로 세면 칸이 하나라도 없는 상품은 열 수 없어서다. 평가 실행기의 `passed`는 아직 이전 3번으로 계산하므로, 어긋난 경로의 종류는 보고서의 `diffs`로 따로 본다.
- 상품을 열면 그 상품의 모든 공고에 판정이 열린다. 평가셋 공고가 아닌 공고도 열리므로, 공고가 늘면 4번에 공고 수를 더한다.

### 여는 방법

- 운영(배포 DB): 새 Flyway 마이그레이션(-297 결정). 마이그레이션 주석에 실행 id와 합격 지표를 적고, MR에 보고서를 붙인다. 이미 열린 행은 건드리지 않는다.

  ```sql
  -- 판정 열기: <product_key>, 평가 <실행 id>(경로 n/n, 잘못된 "지원 가능" 0, 처리 실패 0)
  UPDATE housing.supply_type_mapping
  SET judgment_enabled = true, judgment_enabled_at = now()
  WHERE supply_type_key = '<product_key>' AND NOT judgment_enabled;
  ```

- 개발 서버 확인용: 소유자 계정으로 같은 `UPDATE`를 실행하고 아래 기록 표에 남긴다. 마이그레이션 파일이 아니라 값만 바뀐 것이라, 저장소에는 이 표가 유일한 기록이다.

### 닫는 방법

같은 방법으로 `judgment_enabled = false, judgment_enabled_at = now()`(`WHERE … AND judgment_enabled`). `judgment_enabled_at`은 DDL 주석대로 "현재 설정이 적용된 시각"이다. BE는 다시 연 뒤 그 시각 전의 판정 기록을 재사용하지 않는다(`NoticeJudgmentService`).

### 다시 평가할 때

판정 엔진·추출 지시·추출 코드·스키마가 바뀔 때, 재추출로 `rule_revision`이 오를 때(결정 58). 열린 상품부터 돌리고, 떨어지면 닫는다.

### 판정 개방 기록

운영 이력은 마이그레이션 파일과 Flyway 이력에 남는다. 개발 서버에서 손으로 바꾼 것은 여기에 적는다(DB에 평가 id 칸을 두지 않는다).

| 날짜 | 환경 | 상품 | 바꾼 것 | 근거 |
| --- | --- | --- | --- | --- |
| 11/01 19:49 | 개발 서버 | 제주 청년매입·전북 일반매입·든든주택·김제 국민임대 | 열기(`true`, 개방 시각 기록) | -283 판정 결과 확인용. 평가 합격 아님 |
| 11/01(-233 머지 직후) | 개발 서버 | 위 4개 | 닫기(`false`, 개방 시각 비움 = 처음 상태) | -233 배포 전. 엔진 수정으로 제주에 잘못된 "지원 가능"이 보일 수 있음. 판정 API 4건 `NOT_SUPPORTED` 확인 |
| 11/01 | 개발 서버 | 6개 상품(평가셋 전부) | 그대로 닫음 | -171 평가 `eval-20261101T132153Z`: 모두 불합격(결과 문서) |
| 11/04 11:09 | 개발 서버 | 청년매입 | 열기 | 프론트 개발용. 평가 `eval-20261104T020359Z`(DB 공개 차수): 경로 13/13, 잘못된 "지원 가능" 0, 처리 실패 0 |
| 11/04 16:21 | 개발 서버 | 든든주택·일반매입·국민임대 | 열기 | 평가 `eval-20261104T061847Z`(DB 공개 차수): 경로 13/13·14/14·12/12, 잘못된 "지원 가능" 0, 처리 실패 0. 평가셋에 없는 공주(`N-LH-2015122300020962`)와 배치로 들어올 공고도 함께 열린다 |
| 11/04 16:21 | 개발 서버 | 청년전세임대·SH 행복주택 | 그대로 닫음 | 같은 평가. 청년전세임대는 합격이지만 공개 차수의 졸업 기간이 `<= 2 years`로 -308 약속과 달라 새 차수 뒤에 연다. SH는 경로 12/27 불합격 |
| 11/05 13:30 | 개발 서버 | 청년매입·일반매입 | 닫기(`false`, 시각 기록) | -414 엔진 0.5.0 배포 전. 평가 `eval-20261105T035812Z`(DB 공개 차수): 경로 7/13·11/14 불합격(카탈로그에 대응 칸이 없는 옛 칸 조건이 확인 필요가 됨, -414 D1-2), 잘못된 "지원 가능" 0. 든든주택(13/13)·국민임대(12/12)는 합격이라 그대로 연다. 다시 열기는 -415 재추출 뒤 재평가 |
| 11/06 10:27 | 개발 서버 | 9개 공고 새 차수 적재 | 공개 차수 교체(판정 개방 값은 그대로) | -408 2단계 재호출(지시 401-v3, 엔진 0.6.4). 적재 뒤 평가 `eval-20261106T012826Z`(DB 공개 차수): 일반매입 14/14·국민임대 12/12·든든 12/13·청년매입 11/13·청년전세 5/10·SH 16/27, 잘못된 "지원 가능"·"지원 불가" 0, 처리 실패 0 |
| 11/06 10:30 | 개발 서버 | 일반매입·청년매입·청년전세임대·SH 행복주택·LH 행복주택 | 열기(`true`, 시각 기록) | 바뀐 3번 기준(재현·지영 결정)으로 공개 공고가 있는 상품을 연다. 같은 평가에서 어긋난 경로는 모두 "확인·입력 필요"였다. LH 행복주택(정선, QA13)은 평가셋이 없어 평가 없이 열었다. 서버 판정 API에서 7개 공고 모두 `JUDGED` 확인. 든든주택(12/13)·국민임대는 그대로 연다 |
| 11/10 | 개발 서버 | 영구임대 4건(오치1·하남1·하남1 그린리모델링·두암4) 새 차수 적재 | 공개 차수 교체(판정 개방 값은 그대로, 영구임대는 닫힘) | -622 B05·B07·B12 GMS 재호출(지시 622-v1). 적재 뒤 평가 `eval-20261110T013448Z`(DB 공개 차수): 영구임대 10/15, 8개 상품 잘못된 "지원 가능"·"지원 불가" 0. 어긋난 5건은 1순위 사목·아목 때문의 "확인 필요" |
| 11/10 13:21 | 개발 서버 | 영구임대 2건(우산3·여수미평1) 새 차수 적재 | 공개 차수 교체(판정 개방 값은 그대로, 영구임대는 닫힘) | -633 GMS 재호출과 시·도 옛 이름 후처리. 13:42에 여수미평1을 B13 배점 규칙(-631 응답 재생)을 더해 차수 2로 다시 넣었다. 두암2는 -631이 13:15에 적재한 공개 차수 1이 622와 같은 모양이라 넣지 않았다. 적재 뒤 평가 `eval-20261110T044306Z`(DB 공개 차수): 영구임대 12/17, 8개 상품 잘못된 "지원 가능"·"지원 불가" 0, 처리 실패 0 |

## 케이스

상태: 초안(Claude 작성). Claude가 원문으로 다시 검토했고, 원문 기준을 엔진과 따로 코드로 옮겨 정답을 다시 계산해 모두 일치했다. 해석이 애매한 SH 2순위 3곳은 채점에서 뺐다. 사람 원문 대조는 하지 않았다(11/01 재현).

SH 사례 빈칸 바로잡기(-539, 11/08):
- 14개 모두에 `has_subscription_account: true`를 넣었다. 온보딩에서 건너뛸 수 없는 질문이고, 납입 횟수는 「있음」일 때만 묻는다.
- SHH-11에는 `last_school_type: UNIVERSITY`를 넣었다.
- SHH-13에는 `income_work_period: 360`(개월)을 넣었다. 청년 계층의 「소득업무 종사 5년 이내」에 걸리지 않게 하려는 것이다.
- SHH-12는 공고 대표를 `NEEDS_INPUT`으로 바꾸고 신혼부부 일반 경로(`NEEDS_INPUT`)를 더했다. 혼인 중이면 신혼부부 계층은 가능하기 때문이다.

청년전세 사례 빈칸 바로잡기(-542, 11/09): LYJ-11(만 41세 대학생)에 `university_school_type: UNIVERSITY`를 넣었다. 대학생 갈래가 학교 종류(원격대학·사내대학·학점은행제 제외)를 보게 되면서 이 칸이 비어 「입력 필요」가 됐다. 대학생이면 필요할 때 묻는 칸이다.

기간 경계 케이스 LDJ-13·SHH-14(-308, 11/03)는 이웃 케이스(LDJ-06·SHH-11)에서 날짜 하나만 바꿨다. 「N년 이내」 = 만 N년이 되기 전(공고 예시 「2019.4.22. 이후 혼인」과 같은 계산). SHH-14의 졸업 기준일(공고일)은 원문 대조가 필요하다.

### 제주 청년매입 `NV-M08-1`

| 케이스 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- |
| LYP-01 | 3순위만 충족: 부모 합산 자산이 국민임대 기준 초과 (함정) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE 3순위 | Q&A Ⅰ-1 부모 범위 · 공고문 p.3 소득·자산 기준 |
| LYP-02 | 2순위 충족(본인+부모 3인 소득·자산 기준 안) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE 2순위 | 공고문 p.3 소득·자산 기준 |
| LYP-03 | 부모 소득 미입력, 3순위 충족 → 2순위는 물어야 함 (함정) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE 3순위 · 물을 칸 `PARENT.monthly_income` | Q&A Ⅰ-1 부모 범위 · 공고문 p.3 소득·자산 기준 |
| LYP-04 | 1순위: 30세 미만, 부모가 수급자(세대 분리) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE 1순위 | Q&A Ⅰ-2 수급자 부모 · 공고문 p.3 입주순위 |
| LYP-05 | 부모 수급자지만 30세 이상·세대 분리 → 1순위 아님, 2순위 충족 (함정) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE 2순위 | Q&A Ⅰ-2 수급자 부모 · 공고문 p.3 소득·자산 기준 · 공고문 p.3 입주순위 |
| LYP-06 | 나이 경계: 1986.10.02 출생(공고일 기준 만 40세) (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.3 입주자격 |
| LYP-07 | 나이 경계: 1986.10.03 출생(만 39세), 3순위 충족 | 공고 ELIGIBLE<br>YOUTH ELIGIBLE 3순위 | 공고문 p.3 소득·자산 기준 · 공고문 p.3 입주자격 |
| LYP-08 | 3순위 소득 경계: 본인 소득 = 4,576,036원 | 공고 ELIGIBLE<br>YOUTH ELIGIBLE 3순위 | 공고문 p.3 소득·자산 기준 |
| LYP-09 | 3순위 소득 경계: 본인 소득 = 4,576,037원(1원 초과), 2순위도 초과 (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.3 소득·자산 기준 |
| LYP-10 | 본인 주택 소유 → 지원 불가 (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | Q&A Ⅰ-4 · 공고문 p.3 입주자격 |
| LYP-11 | 혼인 중 → 지원 불가 (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.3 입주자격 |
| LYP-12 | 본인 총자산 '모름', 2순위는 부모 소득으로 미충족 (함정) | 공고 NEEDS_REVIEW<br>YOUTH NEEDS_REVIEW 3순위 · USER_UNKNOWN | 공고문 p.3 소득·자산 기준 |
| LYP-13 | 자동차가액 4,600만원(기준 4,542만원 초과) (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.3 소득·자산 기준 · 공고문 p.4 소득·자산 산정방법 |

### SH 행복주택 `NV-SH428-1`

| 케이스 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- |
| SHH-01 | 청년 일반 1순위(서울 거주, 세대원) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위 | 공고문 p.21~22 소득기준 · 공고문 p.22~23 자산·자동차기준 · 공고문 p.24~25 4-2 대학생 계층 · 공고문 p.26~28 4-3 청년 계층 |
| SHH-02 | 청년 일반 2순위(수원 거주·근무) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 2순위 | 공고문 p.26~28 4-3 청년 계층 |
| SHH-03 | 청년 일반 3순위(대전 거주·근무) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 3순위 | 공고문 p.26~28 4-3 청년 계층 |
| SHH-04 | 청년 일반 1순위(수원 거주, 소득근거지 서울) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위 | 공고문 p.24·26 순위 표 · 공고문 p.26~28 4-3 청년 계층 |
| SHH-05 | 청년 소득 경계: 세대원 본인 소득 4,576,037원 (함정) | 공고 INELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.21~22 소득기준 · 공고문 p.26~28 4-3 청년 계층 |
| SHH-06 | 청년 세대주: 부모와 같은 세대, 세대 소득 합이 3인 기준 초과 (함정) | 공고 INELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.21~22 소득기준 · 공고문 p.26~28 4-3 청년 계층 |
| SHH-07 | 청년 자동차가액 4,600만원 (함정) | 공고 INELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.22~23 자산·자동차기준 |
| SHH-08 | 대학생 1순위(서울 소재 대학), 청년으로도 2순위 | 공고 ELIGIBLE<br>STUDENT ELIGIBLE 1순위<br>YOUTH ELIGIBLE 2순위 | 공고문 p.21~22 소득기준 · 공고문 p.24~25 4-2 대학생 계층 · 공고문 p.24·26 순위 표 · 공고문 p.26~28 4-3 청년 계층 |
| SHH-09 | 대학생 부모 소득 미입력 (함정) | 공고 ELIGIBLE<br>STUDENT NEEDS_INPUT 1순위 · 물을 칸 `PARENT.monthly_income` · FIELD_MISSING<br>YOUTH ELIGIBLE 2순위 | 공고문 p.24~25 4-2 대학생 계층 · 공고문 p.24·26 순위 표 |
| SHH-10 | 대학생 본인 자동차 보유 → 대학생 불가, 청년 1순위 (함정) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위 | 공고문 p.22~23 자산·자동차기준 · 공고문 p.24~25 4-2 대학생 계층 · 공고문 p.26~28 4-3 청년 계층 |
| SHH-11 | 취업준비생(졸업 2년 이내) 1순위, 청년으로도 1순위 | 공고 ELIGIBLE<br>STUDENT ELIGIBLE 1순위<br>YOUTH ELIGIBLE 1순위 | 공고문 p.21~22 소득기준 · 공고문 p.24~25 4-2 대학생 계층 |
| SHH-12 | 혼인 중 → 두 계층 모두 불가 (함정) | 공고 NEEDS_INPUT<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED NEEDS_INPUT(539: 신혼부부 계층은 가능해 칸을 더 묻는다) | 공고문 p.24~25 4-2 대학생 계층 · 공고문 p.26~28 4-3 청년 계층 · 공고문 p.7 계층 결격 예시 · 공고문 p.27 4-4 신혼부부 계층 |
| SHH-14 | 취업준비생 졸업 2024-08-28(정확히 2년) → 대학생 계층 불가, 청년 1순위 (함정) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위 | 공고문 p.24~25 4-2 대학생 계층 · 공고문 p.26~28 4-3 청년 계층 |

### 청년 전세임대 `NV-YJ26-1`

| 케이스 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- |
| LYJ-01 | 본인 수급자(만 25세) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-02 | 부모 수급자, 같은 주민등록표(만 33세) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-03 | 부모 차상위, 세대 분리(만 26세) | 공고 ELIGIBLE<br>YOUTH ELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-04 | 본인 한부모가족 증명 발급 가능 | 공고 ELIGIBLE<br>YOUTH ELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-05 | 1순위 유형에 해당 없음 (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-06 | 본인 주택 소유(수급자여도 불가) (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-07 | 혼인 중(수급자여도 불가) (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-08 | 나이 경계: 신청일 2026.11.02에 만 40세(1986.11.02 출생), 취업 중 (함정) | 공고 INELIGIBLE<br>YOUTH INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-09 | 나이 경계: 1986.11.03 출생(신청일에 만 39세), 수급자 | 공고 ELIGIBLE<br>YOUTH ELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-10 | 본인 수급 여부 '모름', 한부모·차상위 아님 (함정) | 공고 NEEDS_REVIEW<br>YOUTH NEEDS_REVIEW · USER_UNKNOWN | 공고문 p.2 4. 신청자격 및 순위 |
| LYJ-11 | 만 41세 대학생, 수급자(대학생 유형) | 공고 ELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |

LH 3건 상태: 초안(Claude 작성, 170). 283 가상 사용자 13명(전북 B1–B5·든든 D1–D4·김제 G1–G4)을 옮기고 경계·함정 케이스를 더했다. 기대값은 공고문 원문으로 다시 정했다. 사람 원문 대조는 하지 않았다.

### 전북 일반매입 `NV-282-LH01-1` (170)

| 케이스 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- |
| LGP-01 | 생계급여 수급자 51세 세대주, 자녀와 2인 → 1순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 1순위 | 공고문 p.4 세부 자격요건 · 공고문 p.4 소득보유기준 |
| LGP-02 | 1인, 소득 300만(70% 이하)이지만 1순위 유형 아님 → 2순위 (함정) | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.4 세부 자격요건 · 공고문 p.4 소득보유기준 |
| LGP-03 | 1인, 소득 400만(70% 초과·100% 이하) → 2순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.4 세부 자격요건 · 공고문 p.4 소득보유기준 |
| LGP-04 | 1인 장애인, 소득 300만(70% 이하) → 1순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 1순위 | 공고문 p.4 세부 자격요건 · 공고문 p.4 소득보유기준 |
| LGP-05 | 1인 장애인, 소득 400만(70% 초과) → 1순위 아님, 2순위 (함정) | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.4 세부 자격요건 · 공고문 p.4 소득보유기준 |
| LGP-06 | 한부모가족(자녀 1명) 2인, 소득 250만 → 1순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 1순위 | 공고문 p.4 세부 자격요건 · 공고문 p.4 소득보유기준 |
| LGP-07 | 3인 가구 소득 합 8,168,429원(100% 경계) → 2순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.4 소득보유기준 |
| LGP-08 | 3인 가구 소득 합 8,168,430원(100% 1원 초과) → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.4 소득보유기준 |
| LGP-09 | 본인 주택 소유 → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.3 무주택세대구성원 · 공고문 p.3 입주자격 |
| LGP-10 | 본인 무주택·수급자지만 같은 등본 부모가 주택 소유 → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.3 무주택세대구성원 |
| LGP-11 | 17세 미혼·무자녀 세대원 → 지원 불가(미성년 예외 아님) (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.3 미성년자 신청 제한 |
| LGP-12 | 생년월일만 입력 → 정보 입력 필요 | 공고 NEEDS_INPUT<br>GENERAL NEEDS_INPUT | 공고문 p.3 입주자격 · 공고문 p.4 세부 자격요건 |

### 든든주택 `NV-282-LH02-1` (170)

| 케이스 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- |
| LDJ-01 | 혼인 2022, 무자녀 → 2순위(신혼부부) | 공고 ELIGIBLE<br>OTHER ELIGIBLE 2순위 | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-02 | 혼인 2015, 미성년 자녀 2명 → 1순위(다자녀) | 공고 ELIGIBLE<br>OTHER ELIGIBLE 1순위 | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-03 | 혼인 2023, 2025년생 자녀 1명 → 1순위(신생아), 2순위도 해당 | 공고 ELIGIBLE<br>OTHER ELIGIBLE 1순위 | 공고문 p.2 4. 신청자격 및 순위 · 공고문 p.3 6. 선정기준 |
| LDJ-04 | 혼인신고 2019-04-22(7년 이내 경계) → 2순위 | 공고 ELIGIBLE<br>OTHER ELIGIBLE 2순위 | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-05 | 혼인신고 2019-04-21, 무자녀 → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-06 | 혼인 2018, 자녀 2024-04-22생(2년 이내 경계) → 1순위(신생아) | 공고 ELIGIBLE<br>OTHER ELIGIBLE 1순위 | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-07 | 혼인 2005, 자녀 2명 중 1명이 19세 → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-08 | 예비신혼부부(혼인 예정 2026-06-20) → 2순위 | 공고 ELIGIBLE<br>OTHER ELIGIBLE 2순위 | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-09 | 혼인 2022, 소득 1,000만·자산 10억 → 2순위(소득·자산 기준 없음) | 공고 ELIGIBLE<br>OTHER ELIGIBLE 2순위 | 공고문 p.1 전세임대형 든든주택이란 · 공고문 p.7 임대기간 |
| LDJ-10 | 혼인 2022, 본인 주택 소유 → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 · 공고문 p.2 자격 검증 대상 |
| LDJ-11 | 미혼 1인, 무자녀 → 지원 불가(순위 대상 아님) (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-12 | 생년월일만 입력 → 정보 입력 필요 | 공고 NEEDS_INPUT<br>OTHER NEEDS_INPUT | 공고문 p.2 4. 신청자격 및 순위 |
| LDJ-13 | 혼인 2018, 자녀 2024-04-21생(정확히 2년) → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.2 4. 신청자격 및 순위 |

### 김제 국민임대 `NV-282-LH03-1` (170)

| 케이스 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- |
| LNR-01 | 68세 세대주, 성인 자녀 동거, 무주택, 기준 이하 → 지원 가능 | 공고 ELIGIBLE<br>OTHER ELIGIBLE | 공고문 p.3 4. 신청자격 · 공고문 p.5 소득 및 자산보유 기준 |
| LNR-02 | 65세 1인, 무주택, 기준 이하 → 지원 가능 | 공고 ELIGIBLE<br>OTHER ELIGIBLE | 공고문 p.3 4. 신청자격 · 공고문 p.5 소득 및 자산보유 기준 |
| LNR-03 | 1966-09-07생(60세 경계) → 지원 가능 | 공고 ELIGIBLE<br>OTHER ELIGIBLE | 공고문 p.3 4. 신청자격 |
| LNR-04 | 1966-09-08생(공고일에 59세) → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.3 4. 신청자격 |
| LNR-05 | 1인, 소득 3,432,027원(경계) → 지원 가능 | 공고 ELIGIBLE<br>OTHER ELIGIBLE | 공고문 p.5 소득 및 자산보유 기준 |
| LNR-06 | 1인, 소득 3,432,028원(1원 초과) → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.5 소득 및 자산보유 기준 |
| LNR-07 | 부부 2인, 자산 각 2억(합 4억) → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.5 소득 및 자산보유 기준 |
| LNR-08 | 자동차가액 4,600만 → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.5 소득 및 자산보유 기준 |
| LNR-09 | 본인 무주택, 같은 등본 배우자 주택 소유 → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.3 4. 신청자격 · 공고문 p.4 무주택세대구성원 |
| LNR-10 | 51세 → 지원 불가 (함정) | 공고 INELIGIBLE<br>OTHER INELIGIBLE | 공고문 p.3 4. 신청자격 |
| LNR-11 | 생년월일만 입력 → 정보 입력 필요 | 공고 NEEDS_INPUT<br>OTHER NEEDS_INPUT | 공고문 p.3 4. 신청자격 · 공고문 p.5 소득 및 자산보유 기준 |

### 정선사북 행복주택 `NV-LH-2015122300020995-1` (404)

상태: 초안(Claude 작성, 404). 공개 차수의 조항(파싱한 공고문 글)만 읽고 정답을 정했고, 추출 규칙은 정답을 쓴 뒤 어긋난 원인을 찾을 때만 봤다. 사람 원문 대조는 하지 않았다. 「N세 이하 자녀」는 만 나이, 출산자녀는 '23.3.28. 이후 출생(같은 등본)으로 셌다.

| 케이스 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- |
| LHH-01 | 대학생 1순위(재학 대학 강릉 = 연접지역), 청년으로도 2순위(원주 거주) | 공고 ELIGIBLE<br>STUDENT ELIGIBLE 1순위<br>YOUTH ELIGIBLE 2순위<br>NEWLYWED INELIGIBLE | 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.6~8 3-2 청년 계층 · 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 |
| LHH-02 | 대학생 소득 경계: 본인+부모 3인 소득 8,168,430원(1원 초과) → 대학생 불가, 청년 1순위 (함정) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위<br>NEWLYWED INELIGIBLE | 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.6~8 3-2 청년 계층 |
| LHH-03 | 대학생 자동차 소유(800만원) → 대학생 불가, 청년 1순위(태백 = 연접지역) (함정) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위<br>NEWLYWED INELIGIBLE | 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.6~8 3-2 청년 계층 |
| LHH-04 | 청년 1순위: 서울 거주, 소득 근거지 정선(단독세대주) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위<br>NEWLYWED INELIGIBLE | 공고문 p.6~8 3-2 청년 계층 · 공고문 p.5~6 3-1 대학생 계층 |
| LHH-05 | 청년 나이 경계: 1986.11.04. 출생(공고일 만 40세), 소득 종사 15년 → 지원 불가 (함정) | 공고 INELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED INELIGIBLE | 공고문 p.6~8 3-2 청년 계층 · 공고문 p.1 모집 대상 · 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 |
| LHH-06 | 청년 세대주: 부모와 같은 등본, 세대 소득 합 850만 > 3인 100% → 지원 불가 (함정) | 공고 INELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED INELIGIBLE | 공고문 p.6~8 3-2 청년 계층 · 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 |
| LHH-07 | 신혼부부 맞벌이 2인: 소득 750만(130% 이하) → 1순위 | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED ELIGIBLE 1순위 | 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 · 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.6~8 3-2 청년 계층 |
| LHH-08 | 혼인 7년 초과지만 6세 이하 자녀(2021.6.10.생) → 신혼부부 2순위(춘천 거주·근무) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED ELIGIBLE 2순위 | 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 · 공고문 p.1 모집 대상 · 공고문 p.4 소득·자산기준 가산 내용 |
| LHH-09 | 출생자녀 가산: 3인, 2024.8.15.생 자녀 1명, 소득 880만(100% 초과·110% 이하) → 1순위 | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED ELIGIBLE 1순위 | 공고문 p.4 소득·자산기준 가산 내용 · 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 |
| LHH-10 | 출생자녀 가산 없음: 자녀가 '23.3.28. 전(2022.5.1.) 출생, 소득 880만 > 3인 100% → 지원 불가 (함정) | 공고 INELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED INELIGIBLE | 공고문 p.4 소득·자산기준 가산 내용 · 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 · 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.6~8 3-2 청년 계층 |
| LHH-11 | 따로 사는 부모(주택 소유·고소득)는 신혼부부 세대범위가 아님 → 1순위(삼척 = 연접지역) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED ELIGIBLE 1순위 | 공고문 p.3 세대구성원의 범위 · 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 |
| LHH-12 | 같은 등본 어머니가 주택 소유 → 무주택세대구성원 아님, 신혼부부 불가 (함정) | 공고 INELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH INELIGIBLE<br>NEWLYWED INELIGIBLE | 공고문 p.3 세대구성원의 범위 · 공고문 p.8~11 3-3 신혼부부·한부모가족 계층 · 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.6~8 3-2 청년 계층 |
| LHH-13 | 청년 세대원: 같은 등본 부모가 주택 소유해도 본인 무주택이면 1순위 | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위<br>NEWLYWED INELIGIBLE | 공고문 p.6~8 3-2 청년 계층 · 공고문 p.3 세대구성원의 범위 |
| LHH-14 | 직장인 청년(대학 졸업, 취업준비 아님)은 대학생 계층이 아님 → 청년 1순위만 (함정) | 공고 ELIGIBLE<br>STUDENT INELIGIBLE<br>YOUTH ELIGIBLE 1순위<br>NEWLYWED INELIGIBLE | 공고문 p.5~6 3-1 대학생 계층 · 공고문 p.1 모집 대상 · 공고문 p.6~8 3-2 청년 계층 |

### LH 영구임대 광주오치1·하남1 (403)·여수미평1 (633)

상태: 초안(Claude 작성, 403). 공개 차수의 조항(파싱한 공고문 글)만 읽고 정답을 정했고, 추출 규칙은 정답을 쓴 뒤 어긋난 원인을 찾을 때만 봤다. 사람 원문 대조는 하지 않았다. 자격 기준일은 공고일 2026.10.27.이고, 출생자녀는 '23.3.28. 이후 출생(같은 등본)으로 셌다. 금액 경계는 표의 「원 이하」를 그대로 따랐다.

공고 선택: 개발 DB의 LH 영구임대 4건(광주두암4·하남1·하남1 그린리모델링·오치1)은 같은 표준 모집공고문의 정정공고다. 오치1은 1·2순위를 모두 모집하는 기준 공고이고, 하남1은 「31㎡ 예비입주자 선정은 1순위만 모집」 한 줄만 다르다. 그린리모델링(대학생용 26A형 배점표)·두암4는 자격 조항이 오치1과 같아 뺐다. 자격완화 공고(소득 150% 단일 기준, 순위 없음)는 개발 DB에 없어 2차로 더한다.

| 케이스 | 공고 | 상황 | 기대 결과 | 근거 |
| --- | --- | --- | --- | --- |
| LPR-01 | 오치1 | 생계급여 수급자 1인(북구) → 1순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 1순위 | 공고문 p.2 3. 신청자격 · 공고문 p.3 무주택세대구성원 · 공고문 p.8 4. 입주자 선정 방법 · 공고문 p.4~5 소득 및 자산 보유기준 |
| LPR-02 | 오치1 | 등록 장애인 1인, 소득 300만(1인 90% 이하) → 1순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 1순위 | 공고문 p.2 3. 신청자격 · 공고문 p.3 무주택세대구성원 · 공고문 p.8 4. 입주자 선정 방법 · 공고문 p.4~5 소득 및 자산 보유기준 |
| LPR-03 | 오치1 | 등록 장애인 1인, 소득 360만(90% 초과·120% 이하) → 1순위 아님, 2순위 (함정) | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.2 3. 신청자격 · 공고문 p.3 무주택세대구성원 · 공고문 p.8 4. 입주자 선정 방법 · 공고문 p.4~5 소득 및 자산 보유기준 |
| LPR-04 | 오치1 | 일반 1인 소득 2,669,354원(1인 70% 경계) → 2순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.2 3. 신청자격 · 공고문 p.3 무주택세대구성원 · 공고문 p.8 4. 입주자 선정 방법 · 공고문 p.4~5 소득 및 자산 보유기준 |
| LPR-05 | 오치1 | 일반 1인 소득 2,669,355원(1원 초과), 1순위 신분 없음 → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.8 4. 입주자 선정 방법 · 공고문 p.4~5 소득 및 자산 보유기준 |
| LPR-06 | 오치1 | 부부+자녀(2015년생) 3인, 소득 합 4,084,215원(3인 50% 경계) → 2순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.2 3. 신청자격 · 공고문 p.3 무주택세대구성원 · 공고문 p.8 4. 입주자 선정 방법 · 공고문 p.4~5 소득 및 자산 보유기준 |
| LPR-07 | 오치1 | 출생자녀 가산: 3인, 2024.3.1.생 자녀, 소득 합 470만(50% 초과·60% 이하) → 2순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 2순위 | 공고문 p.2 3. 신청자격 · 공고문 p.3 무주택세대구성원 · 공고문 p.4~5 소득 및 자산 보유기준 · 공고문 p.8 4. 입주자 선정 방법 |
| LPR-08 | 오치1 | 기준일 전 출생 자녀(2022.5.1.)만, 소득 합 470만 > 3인 50% → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.4~5 소득 및 자산 보유기준 · 공고문 p.8 4. 입주자 선정 방법 |
| LPR-09 | 오치1 | 부부 2인 총자산 합 2억5천만(본인 1억3천 + 배우자 1억2천) → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.4~5 소득 및 자산 보유기준 · 공고문 p.8 4. 입주자 선정 방법 |
| LPR-10 | 오치1 | 1인 자동차가액 4,600만(기준 4,542만 초과) → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.4~5 소득 및 자산 보유기준 · 공고문 p.8 4. 입주자 선정 방법 |
| LPR-11 | 오치1 | 본인 수급자·무주택, 같은 등본 어머니(62세)가 주택 소유 → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.3 무주택세대구성원 · 공고문 p.2 3. 신청자격 · 공고문 p.8 4. 입주자 선정 방법 |
| LPR-12 | 오치1 | 수급자지만 나주시 거주(광주 5개 구 밖) → 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문 p.2 3. 신청자격 |
| LPR-13 | 오치1 | 생년월일만 입력 → 정보 입력 필요 | 공고 NEEDS_INPUT<br>GENERAL NEEDS_INPUT | 공고문 p.2 3. 신청자격 · 공고문 p.4~5 소득 및 자산 보유기준 · 공고문 p.8 4. 입주자 선정 방법 |
| LPR-14 | 하남1 | 하남1: 생계급여 수급자 1인 → 1순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 1순위 | 공고문 p.2 3. 신청자격 · 공고문 p.3 무주택세대구성원 · 공고문(하남1) p.8 4. 입주자 선정 방법 |
| LPR-15 | 하남1 | 하남1: 일반 1인 소득 200만(오치1이면 2순위) → 1순위만 모집이라 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문(하남1) p.8 4. 입주자 선정 방법 |
| LPR-16 | 여수미평1 | 여수시 거주 생계급여 수급자 1인 → 1순위 | 공고 ELIGIBLE<br>GENERAL ELIGIBLE 1순위 | 공고문(여수미평1) 3. 신청자격 · 4. 입주자 선정 방법 · 소득 및 자산 보유기준 |
| LPR-17 | 여수미평1 | 광주 북구 거주 수급자 → 여수시 거주가 아니라 지원 불가 (함정) | 공고 INELIGIBLE<br>GENERAL INELIGIBLE | 공고문(여수미평1) 3. 신청자격 |
