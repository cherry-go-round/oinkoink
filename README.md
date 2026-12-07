<div align="center">

# 어디살까

**공공임대 공고 탐색과 신청을 돕는 팀 프로젝트 · oinkoink**

</div>

## 서비스 이용 안내

프로젝트 기간에 사용한 **AWS EC2 서버의 운영을 종료했습니다.** 기존 웹 데모와 앱에서 사용하던 API는 이용할 수 없습니다.

- [프런트엔드 로컬 실행](frontend/README.md#로컬-실행)은 샘플 데이터로 시작합니다. 카카오·Firebase·Expo 연동을 재현하려면 [외부 서비스 연결](frontend/README.md#외부-서비스-연결)에 본인 설정을 추가하세요.
- 백엔드와 AI 판정 API는 아래 [로컬 개발 환경](#-로컬-개발-환경)에서 실행할 수 있습니다.
- 당시 배포 구조는 [포팅 매뉴얼](exec/포팅메뉴얼.md)과 [자동 배포 기록](infra/deploy/README.md)에 정리되어 있습니다.

## 👥 팀 구성

| 파트 | 이름 |
| :---: | :---: |
| 🎨 **Frontend** | 김예원 · 조은진 |
| ⚙️ **Backend** | 이가은 · 임지영 · 홍석호 |
| 🤖 **AI** | 심재현 |

## 백엔드 기여 · 홍석호

- **신청 기록과 서류 체크**를 맡았습니다. 여러 서비스에 흩어진 상태 변경·종료·제출 제한을 `HousingApplicationRecord`로 모아 DB 없이 검증할 수 있게 했습니다. 루트에는 판단에 필요한 기록 상태와 제출 단계만 읽어 들이도록 했습니다. 같은 공고를 AI가 다시 분석해 서류 ID가 바뀌어도 기존 체크를 유지하도록 서류의 `natural_key`와 단계·대상자를 함께 비교했습니다. [신청 기록 구현](https://github.com/cherry-go-round/oinkoink/commit/604dee242ce816e8e6f4ee44ea426302ae842ddb) · [설계 결정](backend/docs/adr/0025-application-record-aggregate.md) · [서류 체크 구현](https://github.com/cherry-go-round/oinkoink/commit/4cb19a245b36580623325922ee4a67dea0264985)
- **신청·서류 마감 알림과 예약 푸시**를 구현했습니다. 알림을 한 건씩 보내던 워커를 최대 100건씩 발송하도록 바꾸고, 접수 결과와 재시도는 알림별로 기록했습니다. 로컬 Expo HTTP 대역에 알림 1,000건을 보내는 시험에서 발송 요청이 **1,000회에서 10회**로 줄었습니다. [마감 알림 구현](https://github.com/cherry-go-round/oinkoink/commit/23eddef6b5fbf73d593f60301be4ccf48540db97) · [묶음 발송 구현](https://github.com/cherry-go-round/oinkoink/commit/d07354f59cf5a57f6bca6cbbbde37e8eceb4debf) · [측정 결과](docs/result/backend/push-send-batching.md)
- **홈 공고 건수 조회**를 개선했습니다. 목록과 같은 지역·접수 상태 규칙을 적용하면서 카드 표시용 집계를 생략하는 전용 조회를 만들었습니다. 개발 DB에서 후보 152건의 조회 결과가 이전과 일치했고, SQL 실행 시간 중앙값은 **70.78ms에서 11.25ms**로 줄었습니다. [조회 구현](https://github.com/cherry-go-round/oinkoink/commit/b460b9914bd6cabee5c5006770952c4f67bfede9) · [측정 결과](docs/result/backend/home-notice-count-query.md)

## 📁 프로젝트 구조

```text
oinkoink
├── AGENTS.md               # 저장소 공통 AI 작업 지침
├── CLAUDE.md               # @AGENTS.md 가져오기
├── frontend/               # 프런트엔드 · 파트별 AGENTS.md/CLAUDE.md
├── backend/                # 백엔드 · 파트별 AGENTS.md/CLAUDE.md
├── ai/                     # AI · 파트별 AGENTS.md/CLAUDE.md
├── infra/                  # 기존 배포 구성 (Nginx·DB·CI/CD)
├── compose.yaml            # 로컬 개발 환경 (DB·BE·AI)
├── .env.example            # 로컬 개발 환경 설정 예시
├── docs/
│   ├── README.md           # 문서 색인
│   ├── agents-guide.md     # 지침 구성·도구별 로딩·출처
│   ├── conventions/        # Git·Jira·파트별 함수 네이밍
│   ├── workflows/          # 티켓 작업 절차
│   ├── templates/          # 계획서·결과 문서 골격
│   ├── plan/               # 티켓별 계획
│   └── result/             # 티켓별 결과
└── .gitlab/merge_request_templates/Default.md
```

## 🐳 로컬 개발 환경

저장소 루트의 `compose.yaml`로 내 PC에 PostgreSQL·백엔드·AI 판정 API(ai-api)를 띄운다. PostgreSQL 18.6을 사용하며, 백엔드가 시작할 때 Flyway가 테이블을 만든다. 앱(FE)은 `frontend/README.md`를 따른다.

**준비**: Docker Desktop 실행 (작업 표시줄에 고래 아이콘)

**처음 한 번**: `.env` 만들기

```bash
cp .env.example .env          # PowerShell: copy .env.example .env
```

`.env`의 `POSTGRES_PASSWORD`에 무작위 비밀번호를 넣는다. 만드는 명령은 `.env.example`에 있다. `.env`는 Git에 올라가지 않는다.

**실행·중지**

```bash
docker compose up -d --build   # DB + 백엔드 + AI 실행 (처음엔 이미지 빌드로 몇 분 걸림)
docker compose up -d postgres ai-api  # DB + AI만 실행 (백엔드는 IDE에서 띄울 때)
docker compose ps              # 상태 (postgres·ai-api가 healthy인지)
docker compose logs -f backend # 백엔드 로그 (AI는 logs -f ai-api)
docker compose down            # 중지 (DB 데이터는 남음)
docker compose down -v         # 중지 + DB 데이터까지 초기화
```

| 서비스 | 주소 | 비고 |
| --- | --- | --- |
| 백엔드 | API `http://localhost:8080`, 상태 `http://localhost:8090/actuator/health` | 코드를 바꾸면 `up -d --build`로 다시 빌드. 상태·지표(actuator)는 관리 포트 8090에만 있다 |
| PostgreSQL | `localhost:5432`, DB·계정 `oinkoink` | DBeaver 등으로 접속. 비밀번호는 내 `.env` |
| AI 판정 API | `http://localhost:8000/health` | 백엔드는 컨테이너 안에서 `http://ai-api:8000`으로 부른다 |

- AI는 판정 API(ai-api)만 띄운다. 공고 규칙을 로컬 DB에서 읽는데, 로컬 DB에는 공고 데이터가 없어 판정 요청은 `NOT_READY`(공개된 규칙 없음)로 끝난다. 공고 처리(ai-worker)는 실제 외부 API 크레딧을 써서 compose에 넣지 않았다(`ai/src/oinkoink_ai/worker/README.md` "run-local").
- **누가 어떻게 쓰나**: FE·AI 담당은 `up -d --build`로 전부 띄운다. BE 담당은 DB(판정 API가 필요하면 `ai-api`도)만 띄우고 백엔드는 IDE·`bootRun`으로 실행한다(`backend/README.md` "로컬 실행").
- 포트는 내 PC(`127.0.0.1`)에서만 열린다. 다른 프로그램과 겹치면 `.env`의 `POSTGRES_PORT`·`BACKEND_PORT`·`BACKEND_MANAGEMENT_PORT`·`AI_PORT`를 바꾼다.
- 로컬은 계정 하나(`oinkoink`)로 앱과 마이그레이션을 실행한다. 이전 개발 서버는 앱 계정을 별도로 두고 쿼리 권한을 제한했다([계정과 권한](backend/src/main/resources/db/migration/README.md)).

## 🤝 협업과 AI 작업

협업 규칙의 원본은 [Git 컨벤션](docs/conventions/git-convention.md)과 [Jira 컨벤션](docs/conventions/jira-convention.md)이다. 브랜치·커밋·MR 형식이나 상태 규칙을 이 README에 중복해서 관리하지 않는다.

AI 작업은 [공통 AGENTS.md](AGENTS.md)에서 시작한다. 백엔드·프런트엔드·AI 변경 시 해당 폴더의 지침도 함께 적용하며, 계획서·커밋·push/MR의 사용자 확인 지점은 [티켓 작업 절차](docs/workflows/ticket-workflow.md)를 따른다.

## 📚 문서

컨벤션·파트별 지침·템플릿의 전체 목록은 [문서 색인](docs/README.md)을 참고한다.

---

이 프로젝트는 SSAFY 교육 과정에서 팀으로 진행했습니다.
