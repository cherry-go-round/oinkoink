# S15P31A303-156 — 도메인별 계층 패키지 구성과 기존 코드 재배치

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-156
- 브랜치: `docs/S15P31A303-156-domain-model` — 같은 티켓의 준비 문서 브랜치를 재사용한다.
- 작업 크기: 큼. 패키지 구조와 여러 구현·테스트 파일의 import를 변경한다.
- 기준 자료: [용어사전](../../용어사전.md), [애그리거트 구조](../../../backend/docs/애그리거트구조.mmd).
- 완료 기준:
  - [x] 도메인별로 `presentation`, `application`, `domain`, `infrastructure`를 배치한다.
  - [x] `backend/AGENTS.md`에 계층 책임·의존 방향·설정 및 유틸리티 배치 규칙을 추가한다.
  - [x] 기존 `domain/README.md`에 도메인별 책임·주요 클래스·예정 클래스와 실제 구현 여부를 정리한다.
  - [x] 기존 판정 관련 코드와 테스트를 새 패키지로 옮기고 API·저장·재사용 동작을 유지한다.
  - [x] 현재 구현되지 않은 업무 영역은 문서와 빈 패키지만 만들고, 기능 구현은 추가하지 않는다.
  - [x] 실제 Gradle 검사 결과와 실행하지 못한 검증을 구분해 기록한다.

## 왜 필요한가

여러 사람이 업무별로 개발할 때 관련 코드를 한곳에서 찾을 수 있게 하고, 업무 모델·사용 사례·입출력·기술 연동의 책임을 구분한다. 기존 `controller/service/repository/entity/dto/client` 구성과 새 규칙이 서로 다르게 안내하지 않도록 기존 문서를 함께 정리한다.

## 패키지와 책임

```text
com/oinkoink/
├── OinkoinkApplication.java
├── domain/
│   ├── member/              # 회원·프로필·입력 버전, 인증·계정 관리의 업무 측면
│   ├── notice/              # 공고·버전·AI 분석 결과의 읽기 전용 조회
│   ├── judgment/            # 판정 연동·기록·재사용
│   └── housingapplication/  # 실제 신청 정보·제출자료 준비 체크·다음 행동
│       ├── presentation/
│       ├── application/
│       ├── domain/
│       └── infrastructure/
└── global/                  # 업무에 종속되지 않는 실제 공통 기술 코드
```

- 네 계층은 각 업무 패키지에 동일하게 적용한다. `housingapplication`은 사용 사례 계층 이름인 `application`과 구분하기 위한 업무 패키지 이름이다.
- 애그리거트 하나가 반드시 별도 바운디드 컨텍스트라는 뜻으로 해석하지 않는다. 이번에는 합의한 업무 구성에 맞춰 코드 위치를 정한다.
- `presentation`: HTTP 입출력·검증. `application`: 업무 흐름·재사용 판단·조립과 사용 사례 결과. `domain`: 해당 업무 모델·업무 규칙. `infrastructure`: DB·외부 API·파일 접근 구현과 전용 설정.
- 다른 업무의 내부 repository·entity를 직접 사용하지 않고 공개한 application 계약을 통해 협력한다. `domain` 계층은 같은 업무의 presentation·application·infrastructure를 import하지 않는다.
- 이번 이동에서는 기존 JPA 엔티티의 매핑 애너테이션을 유지한다. 순수 도메인 객체와 JPA 엔티티를 별도로 만드는 전면 분리는 하지 않는다. Application에서 기존 Infrastructure 구현을 사용하는 연결도 유지한다.
- API 출력으로 이미 사용하는 DTO는 데이터 형태를 유지한 application 결과 DTO로 정리하고 presentation에서 반환한다. 외부 판정 API 계약 DTO는 infrastructure에 분리한다.
- 전용 설정은 해당 업무의 `infrastructure/config`에 둔다. 전역 설정·오류 처리·응답·유틸리티는 실제 공통인 경우에만 `global/config`, `global/error`, `global/response`, `global/util`에 둔다. 미래 사용을 예상해 빈 global 패키지를 전부 만들지 않는다.

## 할 일 — 파일 단위

사용자의 후속 요청에 따라 Python 판정 Client를 직접 사용하는 결정을 ADR로 남긴다. `backend/docs/adr/`에 결정과 목록·작성 형식을 추가하고, `backend/AGENTS.md`에 작성·참조 규칙을 둔다. 백엔드 README와 문서 색인에서 연결하며 코드 동작은 추가 변경하지 않는다. ADR 관례는 Michael Nygard의 원문과 AWS 공식 가이드를 확인한다.

| 현재 위치·대상 | 변경 |
| --- | --- |
| `backend/AGENTS.md` | 위 배치·의존 규칙, 전용 코드와 공통 코드 구분, 공개 API·외부 계약 보존 기준 추가 |
| `backend/README.md`, `domain/README.md`, `global/README.md` | 패키지 예시·문서 연결·실제/예정 클래스 책임표 갱신. 공통 규칙은 AGENTS를 참조하고 중복 원본을 만들지 않음 |
| `domain/member/`, `domain/notice/`, `domain/housingapplication/` | 네 계층의 빈 디렉터리에 `.gitkeep` 추가. README나 코드가 있는 디렉터리에는 `.gitkeep`을 중복 배치하지 않음. 도메인별 AGENTS는 만들지 않음 |
| `domain/judgment/controller/NoticeJudgmentController.java` | `presentation/`으로 이동 |
| `domain/judgment/service/NoticeJudgmentService.java`, `NoticeVersionNotFoundException.java` | `application/`으로 이동. 현재 404 처리와 예외 계약은 유지 |
| `domain/judgment/service/TrackJudgmentAssembler.java`, `AskFieldLabeler.java`, `JudgmentPhrases.java`, `dto/response/*.java` | `application/`의 결과 조립·결과 DTO 패키지로 이동. package-private 협력 클래스는 같은 패키지에 유지 |
| `domain/judgment/service/ReuseKeyCalculator.java`, `AssessmentRecordMapper.java` | 각각 재사용 키 계산 및 기록 매핑 역할에 맞는 `infrastructure/` 하위 패키지로 이동. 계산식·저장 내용은 변경하지 않음 |
| `domain/judgment/service/DevProfileStore.java` | `infrastructure/profile/`로 이동. 개발용 임시 파일 조회 동작 유지 |
| `domain/judgment/entity/AssessmentRecord.java` | `domain/entity/`로 이동. 기존 JPA 매핑·필드·불변성 유지 |
| `domain/judgment/repository/*.java` | `infrastructure/persistence/`로 이동. 기존 Spring Data·SQL 계약 유지 |
| `domain/judgment/client/*.java`, `dto/` 바로 아래의 판정 계약 record | `infrastructure/client/` 및 그 하위 계약·요청 조립 패키지로 이동. 이름·JSON 필드·메서드 계약 유지 |
| `global/config/JudgmentClientConfig.java`, `JudgmentClientProperties.java` | 판정 전용 `domain/judgment/infrastructure/config/`로 이동. 설정 prefix·Bean 이름·서울 시계 유지 |
| `domain/judgment/README.md` | 실제 이동한 패키지·설정·클래스 위치로 안내 갱신. 업무 동작 설명은 보존 |
| `backend/src/test/java/com/oinkoink/domain/judgment/**` | 구현의 새 패키지에 맞춰 이동·import·테스트 설정의 클래스 참조 수정. 기존 HTTP·JSON·기록·재사용 검증 유지 |

설정·Javadoc·그 밖의 Java 참조에서 옛 패키지명이 발견되면 함께 갱신한다. 외부 서비스·프런트엔드의 공개 계약은 바꾸지 않는다. 클래스 목록 때문에 빈 Java 클래스를 만들지 않는다.

## 검증 — 단계 → 확인 방법

- 최신 기준 → 계획 작성 전 `origin/develop`(`30e5611`) 반영 완료. 구현 후 원격이 바뀌면 영향 범위를 확인한다.
- 패키지 이동 → 옛 FQCN과 package 선언·import·Javadoc·테스트 클래스 참조를 검색하고 남은 잘못된 참조가 없는지 확인한다.
- 문서·빈 디렉터리 → README 상대 링크, AGENTS 규칙과 실제 파일 배치, 불필요한 `.gitkeep` 중복 여부를 확인한다.
- 스타일·빌드·기존 테스트 → `backend/`에서 `.\gradlew.bat build`를 한 번 실행한다. manifest에 정의된 Checkstyle·assemble·test를 포함한다.
- DB 통합 테스트 → Docker가 필요하다. 계획 작성 중 비승격 `docker info`는 named pipe 접근 권한 오류였다. 구현 승인 후 실행 권한을 확인하고, 실행 불가하면 실패 원인과 검증하지 못한 항목을 기록한다.
- 최종 diff → `git diff --check`, 이동 외 동작 변경과 비밀값·빌드 산출물 포함 여부를 확인한다.

## 하지 않을 것

- 로그인·회원·신청·서류·중복신청·AI 조회의 신규 기능 구현.
- DB 마이그레이션·컬럼·입력 버전 갱신 정책·판정 입력 보존 정책 변경. 기존 코드의 입력 JSON 저장은 이번 구조 이동에서 삭제하지 않는다.
- Python 판정 API·JSON 계약·HTTP 경로·응답 상태·타임아웃·재시도·재사용 키 변경.
- 계층을 만들기 위한 불필요한 인터페이스·별도 JPA 모델·라이브러리 도입.
- 도메인 모델 문서 복원, 용어사전·애그리거트의 업무 내용 재설계, Notion 조회·수정.
- 사용자 확인 전 구현, 별도 승인 없는 커밋·push·MR. 팀 공유와 티켓 전체 완료는 실제 수행 전 기록하지 않는다.

## 열린 질문

- 위 패키지 이름·코드 이동표와 기존 JPA 매핑을 유지하는 적용 범위를 계획서 확인 시 함께 확인받는다.
- 계획서 확인 전 구현 파일은 수정하지 않는다.
