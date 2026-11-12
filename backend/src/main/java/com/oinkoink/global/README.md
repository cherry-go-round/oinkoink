# global — 공통 기술 코드

특정 업무에 속하지 않는 실제 공통 기술 코드의 위치다. 세부 배치·의존 규칙은 [백엔드 AGENTS](../../../../../../AGENTS.md)의 「설정·공통 코드」를 따른다.

공통 Spring 설정·오류 처리·응답·유틸리티는 실제 구현이 필요할 때 하위 패키지를 만든다. 미래 사용을 예상해 빈 패키지를 전부 만들지 않는다.

현재 구현은 다음과 같다.

| 위치 | 책임 |
| --- | --- |
| `response/ApiResponse` | Controller가 명시적으로 생성하는 공통 성공·실패 응답 |
| `error/ApiError`, `InputError`, `ErrorCode` | 공개 오류 본문·입력 검증 사유·기술 오류 코드 |
| `error/GlobalExceptionHandler` | Spring MVC 상태·헤더를 보존하는 기술 예외 처리와 예상하지 못한 오류 처리 |
| `error/ApiErrorLogger` | HTTP 예외의 최종 로그. 4xx INFO·5xx ERROR, 라우트 패턴과 코드 기록 |
| `config/ClockConfig` | 애플리케이션 전체가 쓰는 KST `Clock` 빈 |
| `util/TimeZones` | 기준 시간대 상수 `KST`, 애너테이션용 `KST_ID` |

업무 예외의 코드·변환은 업무 모듈의 presentation advice에 둔다. global에서 업무 모듈을 import하지 않는다. 응답 계약과 로그 정책은 [백엔드 README](../../../../../../README.md#공통-api-응답예외-처리), 결정 배경은 [ADR 0002](../../../../../../docs/adr/0002-common-api-response-and-errors.md)를 참고한다.

기존 판정 전용 설정 두 클래스는 `domain/judgment/assessment/infrastructure/config`에 있다. HTTP 클라이언트 설정이라도 특정 업무에만 쓰이면 그 업무 모듈 안에 둔다.
