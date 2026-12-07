<div align="center">
  <img src="frontend/public/share/kakao-card.png" alt="어디살까 · oinkoink" width="600">
  <h1>내 조건대로 찾는 공공임대</h1>
  <p>LH·SH·GH 공고를 한곳에서 찾고, 내 조건에 맞는지 확인하세요.<br>신청을 기록하면 다음 일정과 필요한 서류도 함께 챙길 수 있어요.</p>
  <p><strong>6인 팀 프로젝트</strong> · 홍석호 / 백엔드 개발</p>
  <p>
    <a href="frontend/README.md#로컬-실행">샘플 데이터로 둘러보기</a> ·
    <a href="#백엔드-기여--홍석호">개인 기여</a> ·
    <a href="#시스템-구성">시스템 구성</a>
  </p>
</div>

> AWS 개발 서버 운영은 종료했습니다. 앱 화면은 로컬 샘플 데이터로 살펴볼 수 있습니다.

<br>

## 어디살까에서 할 수 있는 일

지역과 접수 상태로 공고를 찾고, 내 자격을 확인한 뒤 주택 비교와 서류 준비까지 이어갈 수 있어요.

| 신청 자격 확인 | 주택 비교 | 서류 준비 |
| :---: | :---: | :---: |
| <a href="docs/screenshots/eligibility.png"><img src="docs/screenshots/eligibility.png" alt="신청 자격 충족 여부와 예상 순위를 보여주는 화면" width="210"></a> | <a href="docs/screenshots/housing-comparison.png"><img src="docs/screenshots/housing-comparison.png" alt="두 주택의 보증금, 임대료, 면적과 주변 시설을 비교하는 화면" width="210"></a> | <a href="docs/screenshots/document-checklist.png"><img src="docs/screenshots/document-checklist.png" alt="제출 기한과 서류별 준비 상태를 보여주는 체크리스트 화면" width="210"></a> |
| 충족 근거와 예상 순위 확인 | 보증금·임대료·생활 여건 비교 | 제출 기한과 준비 상태 확인 |

<br>

## 백엔드 기여 · 홍석호

### 홈 공고 건수 조회

**70.78ms → 11.25ms** · 개발 PostgreSQL에서 후보 152건의 SQL 실행 시간 중앙값

홈에서 숫자만 보여줄 때도 공고 카드용 데이터까지 계산하고 있었습니다. 건수 전용 쿼리를 만들고, 지역·접수 상태를 판별하는 규칙은 목록과 공유했습니다. 같은 후보를 조회해 건수 집계에 쓰이는 데이터가 일치하는지 확인했습니다.

[구현 커밋](https://github.com/cherry-go-round/oinkoink/commit/b460b9914bd6cabee5c5006770952c4f67bfede9) · [측정 기록](docs/result/backend/home-notice-count-query.md)

<br>

### 마감 알림과 예약 푸시

**1,000회 → 10회** · 로컬 Expo HTTP 대역에서 예약 알림 1,000건의 발송 요청 수

신청과 서류 제출 기한을 알려주는 기능을 만들었습니다. 알림을 하나씩 보내던 워커는 최대 100건씩 묶어 보내도록 바꿨습니다. 접수 결과는 알림마다 기록하고 일시 실패한 건만 다시 보냈습니다.

[마감 알림 커밋](https://github.com/cherry-go-round/oinkoink/commit/23eddef6b5fbf73d593f60301be4ccf48540db97) · [묶음 발송 커밋](https://github.com/cherry-go-round/oinkoink/commit/d07354f59cf5a57f6bca6cbbbde37e8eceb4debf) · [측정 기록](docs/result/backend/push-send-batching.md)

<br>

### 신청 기록과 서류 체크

**공고를 다시 분석해도 기존 서류 체크 유지**

재분석 후 서류 ID가 바뀔 수 있어, 고유 키(`natural_key`)와 단계·대상자로 같은 서류를 찾도록 했습니다. 신청 상태 변경과 제출 제한은 `HousingApplicationRecord`에 모았습니다. 기록 상태와 제출 단계만으로 규칙을 판단해 DB 없이 단위 테스트할 수 있습니다.

[신청 기록 커밋](https://github.com/cherry-go-round/oinkoink/commit/604dee242ce816e8e6f4ee44ea426302ae842ddb) · [서류 체크 커밋](https://github.com/cherry-go-round/oinkoink/commit/4cb19a245b36580623325922ee4a67dea0264985) · [설계 결정](backend/docs/adr/0025-application-record-aggregate.md)

<br>

## 시스템 구성

![어디살까 운영 아키텍처. 웹과 모바일 앱은 Nginx를 통해 백엔드에 연결되며, 백엔드와 AI 서비스는 PostgreSQL을 사용합니다.](docs/system-architecture.png)

*2026년 11월 운영 당시의 AWS EC2 배포 구성*

| 영역 | 사용 기술 |
| --- | --- |
| [앱](frontend/README.md) | TypeScript · React Native · Expo |
| [백엔드](backend/README.md) | Java 25 · Spring Boot · PostgreSQL · Flyway |
| [AI](ai/README.md) | Python 3.12 · FastAPI |
| [배포·모니터링](infra/deploy/README.md) | Docker Compose · AWS EC2 · Nginx · Prometheus · Grafana |

<br>

## 🐳 로컬 개발 환경

**화면 둘러보기** · [프런트엔드 실행 안내](frontend/README.md#로컬-실행)를 따르면 백엔드 계정 없이 샘플 공고와 신청 기록을 살펴볼 수 있습니다.

<details>
<summary>백엔드와 AI 판정 API 실행</summary>

Docker를 켜고 저장소 루트에서 `cp .env.example .env`를 실행합니다. 만든 파일에 `POSTGRES_PASSWORD`, `JWT_SECRET`, `KAKAO_CLIENT_ID`, `KAKAO_APP_ID`를 채웁니다.

```bash
docker compose up -d --build
docker compose ps
```

- 백엔드는 `http://localhost:8080`에서 열립니다. [Swagger UI 안내](backend/README.md#api-문서-openapi--swagger-ui)를 참고하세요.
- AI 판정 API는 `http://localhost:8000/health`에서 상태를 확인할 수 있습니다. 공고 데이터가 없는 초기 DB에서는 자격 판정 결과가 `NOT_READY`로 반환됩니다.
- 실제 카카오 로그인·Firebase 알림·Expo 배포에는 [본인 계정 설정](frontend/README.md#외부-서비스-연결)이 필요합니다. 외부 API를 사용하는 [공고 처리 배치](ai/src/oinkoink_ai/worker/README.md)는 별도로 실행합니다.

</details>

<br>

## 함께 만든 사람들

**프런트엔드** 김예원 · 조은진<br>
**백엔드** 이가은 · 임지영 · 홍석호<br>
**AI** 심재현

[API 명세](docs/api/notice-analysis-api.md) · [백엔드 설계 결정](backend/docs/adr/README.md) · [AI 처리 흐름](ai/docs/pipeline.md) · [문서 색인](docs/README.md)
