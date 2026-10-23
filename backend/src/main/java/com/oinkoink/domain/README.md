# domain

업무 단위(도메인)별 코드를 둔다. 도메인 폴더는 해당 기능 티켓에서 만든다.

## 여기에 두는 것

- 업무 하나에 속하는 코드 전부. 예: `domain/member/`, `domain/announcement/`
- 도메인 폴더 안은 계층별로 나눈다.

```
domain/<업무>/
├── controller/   # HTTP 요청·응답. 비즈니스 로직을 두지 않는다
├── service/      # 업무 규칙·트랜잭션
├── repository/   # DB 접근 (Spring Data)
├── entity/       # DB 테이블과 매핑되는 객체
└── dto/          # 요청·응답 데이터 (예: ~Request, ~Response)
```

- 메서드 이름은 [Java/Spring 메서드 네이밍](../../../../../../../docs/conventions/backend/function-naming.md)을 따른다.

## 두지 않는 것

- 여러 도메인이 함께 쓰는 설정·공통 예외·공통 응답 형식 → `global/`
- 다른 도메인의 repository를 직접 호출하는 코드 → 해당 도메인의 service를 거친다
