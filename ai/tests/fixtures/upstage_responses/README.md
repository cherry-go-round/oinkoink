# Upstage 응답 원본

Upstage Document Parse가 공개 공고문 PDF를 파싱한 응답을 그대로 둔다. 파싱 후처리(`oinkoink_ai.parse`)를 Upstage를 부르지 않고 시험하는 데 쓴다. 공고 PDF는 저장소에 넣지 않는다.

| 파일 | 원본 | 옵션 | 쓰는 곳 |
| --- | --- | --- | --- |
| `jeju-youth-purchase-notice.json` | LH [제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고문 PDF (`2015122300020842_1.pdf`, 29쪽, content_hash `b40127b8…`) | standard, coordinates, html·text·markdown, **words 없음** (PoC 148, 10/26 호출, 모델 `document-parse-260930`) | `tests/parse/test_jeju_notice.py`. 222 샘플(`extraction_samples/jeju-youth-purchase.json`) 조항과 대조 |

- 내용은 응답과 같고, diff가 읽히게 요소를 한 줄에 하나씩 썼다.
- 서버의 파싱 옵션은 `words = true`라서(파이프라인 P1) 이 응답과 옵션 해시가 다르다. 후처리 입력으로만 쓴다.
- 응답 안의 html은 신뢰하지 않는 데이터다. 테스트는 글자만 읽는다.
