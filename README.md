# 어디살까 · oinkoink

**공공임대 공고 탐색부터 자격 확인, 신청 후 서류·일정 관리까지 돕는 Android 앱입니다.**

<img src="frontend/public/share/kakao-card.png" alt="어디살까 로고와 집을 든 돼지 캐릭터" width="440">

LH·SH·GH에 흩어진 모집공고를 모아 지역과 접수 상태로 찾을 수 있습니다. 가구·소득 등 입력한 정보로 공고의 자격 요건을 확인하고, 관심 공고를 저장해 신청 이후 진행 상태와 제출 기한을 관리합니다.

**6인 팀 프로젝트 · 홍석호 / 백엔드 개발**

[개인 기여](#백엔드-기여--홍석호) · [샘플 데이터로 실행](frontend/README.md#로컬-실행) · [시스템 구성](#시스템-구성) · [API 명세](docs/api/notice-analysis-api.md)

> AWS 개발 서버는 운영을 종료했습니다. 화면은 [샘플 데이터 모드](#-로컬-개발-환경)로 확인할 수 있습니다.

## 주요 기능

| 기능 | 사용자 흐름 |
| --- | --- |
| 공고 탐색 | 지역과 접수 상태로 공고를 찾고, 지도에서 주택 위치를 확인하거나 관심 공고를 저장합니다. |
| 자격 확인 | 프로필과 공고의 자격 요건을 대조해 충족 여부와 근거를 확인합니다. |
| 신청 관리 | 신청 상태를 기록하고 단계별 제출 서류를 체크합니다. 신청 일정과 서류 제출 기한은 알림으로 받을 수 있습니다. |

## 백엔드 기여 · 홍석호

### 신청 기록과 서류 체크

상태 변경·종료·제출 규칙을 `HousingApplicationRecord`에 모았습니다. 판단에 필요한 기록 상태와 제출 단계만 읽어 들이도록 설계해 DB 없이 규칙을 단위 테스트할 수 있게 했습니다. 같은 공고를 재분석하면 서류 ID가 바뀔 수 있어, 서류 고유 키(`natural_key`)와 단계·대상자를 함께 대조해 기존 체크를 유지했습니다.

[신청 기록 구현](https://github.com/cherry-go-round/oinkoink/commit/604dee242ce816e8e6f4ee44ea426302ae842ddb) · [설계 결정](backend/docs/adr/0025-application-record-aggregate.md) · [서류 체크 구현](https://github.com/cherry-go-round/oinkoink/commit/4cb19a245b36580623325922ee4a67dea0264985)

### 마감 알림과 예약 푸시

신청 일정과 서류 제출 기한 알림을 구현했습니다. 알림을 한 건씩 보내던 워커를 최대 100건씩 묶어 발송하도록 바꾸고, 접수 결과와 재시도는 알림별로 기록했습니다. 로컬 Expo HTTP 대역에 알림 1,000건을 보낸 시험에서 발송 요청이 **1,000회 → 10회**로 줄었습니다.

[마감 알림 구현](https://github.com/cherry-go-round/oinkoink/commit/23eddef6b5fbf73d593f60301be4ccf48540db97) · [묶음 발송 구현](https://github.com/cherry-go-round/oinkoink/commit/d07354f59cf5a57f6bca6cbbbde37e8eceb4debf) · [측정 기록](docs/result/backend/push-send-batching.md)

### 홈 공고 건수 조회 최적화

홈 화면이 건수를 세기 위해 카드 데이터까지 조회하던 구조를 전용 쿼리로 분리했습니다. 목록과 같은 지역·접수 상태 규칙을 적용하고 카드 표시용 집계를 생략했습니다. 개발 PostgreSQL의 동일 후보 152건에서 조회 결과가 일치했고, SQL 실행 시간 중앙값이 **70.78ms → 11.25ms**로 줄었습니다.

[조회 구현](https://github.com/cherry-go-round/oinkoink/commit/b460b9914bd6cabee5c5006770952c4f67bfede9) · [측정 기록](docs/result/backend/home-notice-count-query.md)

## 시스템 구성

```mermaid
flowchart LR
    App["Android 앱"] --> Backend["Spring Boot API"]
    Backend --> DB[("PostgreSQL")]
    Backend --> Judge["FastAPI 판정 API"]
    Judge -->|공개된 판정 규칙 조회| DB
    Notices["LH · SH · GH 공고"] --> Worker["AI 공고 처리 배치"]
    Worker -->|공고와 규칙 저장| DB
```

| 구성 요소 | 기술과 역할 |
| --- | --- |
| [프런트엔드](frontend/README.md) | TypeScript · React Native · Expo. 공고 탐색, 자격 확인, 신청 관리 화면 |
| [백엔드](backend/README.md) | Java 25 · Spring Boot · PostgreSQL · Flyway. REST API, 신청 기록, 알림 발송 |
| [AI](ai/README.md) | Python 3.12 · FastAPI. 공고 수집·규칙 추출 배치와 자격 판정 API |
| [인프라](infra/deploy/README.md) | Docker Compose 로컬 환경과 프로젝트 당시 AWS EC2·Nginx 배포 기록 |

## 🐳 로컬 개발 환경

**앱 화면 확인**에는 백엔드 계정이 필요하지 않습니다. [프런트엔드 로컬 실행](frontend/README.md#로컬-실행) 절차를 따르면 샘플 공고와 신청 기록으로 시작합니다.

**백엔드와 AI 판정 API 실행**은 Docker를 켠 뒤 저장소 루트에서 진행합니다. `cp .env.example .env`로 설정 파일을 만들고 `POSTGRES_PASSWORD`, `JWT_SECRET`, `KAKAO_CLIENT_ID`, `KAKAO_APP_ID`를 채웁니다.

```bash
docker compose up -d --build
docker compose ps
```

- 백엔드 API는 `http://localhost:8080`에서 열립니다. [Swagger UI 실행 안내](backend/README.md#api-문서-openapi--swagger-ui)를 참고하세요.
- AI 판정 API 상태는 `http://localhost:8000/health`에서 확인할 수 있습니다. 공고 데이터가 없는 초기 DB에서는 자격 판정 결과가 `NOT_READY`로 반환됩니다.
- 카카오 로그인·Firebase 알림·Expo 배포를 재현하려면 [외부 서비스 연결](frontend/README.md#외부-서비스-연결)에 본인 계정 설정을 추가하세요. 외부 API를 사용하는 공고 처리 배치는 [별도 실행](ai/src/oinkoink_ai/worker/README.md)이 필요합니다.

## 팀 구성

| 역할 | 팀원 |
| --- | --- |
| 프런트엔드 | 김예원 · 조은진 |
| 백엔드 | 이가은 · 임지영 · 홍석호 |
| AI | 심재현 |

## 설계 문서

[API 명세](docs/api/notice-analysis-api.md) · [백엔드 설계 결정(ADR)](backend/docs/adr/README.md) · [AI 처리 흐름](ai/docs/pipeline.md) · [문서 색인](docs/README.md)
