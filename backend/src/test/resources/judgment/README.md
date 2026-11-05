# 판정 API 예시 (S15P31A303-274)

판정 API DTO 테스트(`JudgmentDtoTest`)가 쓰는 JSON이다. AI 파트 파일을 복사했다. BE CI는 `backend/**`가 바뀔 때만 돌아서 `ai/` 파일을 직접 읽으면 그쪽 변경을 놓치기 때문이다. 계약(`ai/src/oinkoink_ai/judgment/contract.py`)이나 원본이 바뀌면 다시 복사하고 DTO를 함께 고친다.

-392에서 계약에서 빠진 칸(`self_check_answers`, 태그 `SELF_ANSWER`)만 지웠다. 값은 10/29 사본 그대로다(카탈로그 이름 전환 -414·결격 분류 -392가 바꾼 판정 결과는 옮기지 않았다). 이 파일은 DTO 모양과 BE 조립 확인용이라 판정 값이 원본과 같을 필요는 없다.

| 폴더 | 원본 (10/29 develop) | 내용 |
| --- | --- | --- |
| `api/` | `ai/tests/fixtures/judgment_api/` | -183 예시 요청 4건과 기대 응답 4건. 응답은 지금 계약에서도 그대로인 칸만 있다 |
| `cases/` | `ai/tests/fixtures/judgment_cases/U4-08.json`, `MT-02.json` | 182 정답 중 전체 응답 모양 확인용 2건. U4-08 = -183 예시 01(민수), MT-02 = 여러 경로·공고 단위 물을 칸. `request`·`expected`만 쓴다 |
