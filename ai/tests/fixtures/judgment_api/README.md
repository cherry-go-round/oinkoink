# 판정 API 예시 (S15P31A303-273)

판정 API 라우트(`oinkoink_ai.api.judgments`) 테스트가 쓰는 -183 예시 요청과 샘플 번들 목록이다.

## 파일

| 파일 | 뜻 |
| --- | --- |
| `bundles.json` | 샘플 번들 로더(`oinkoink_ai.api.bundles`)가 읽는 목록. 공고 버전 id → 샘플 파일(이 폴더 기준)·판정 개방(`judgment_enabled`)·공개된 규칙 차수 유무(`has_published_revision`) |
| `<예시>.request.json` | -183 예시 요청 그대로(지영 PoC `j183_contract/examples/`, 10/27) |
| `<예시>.expected.json` | -183 예시 응답에서 지금 계약에서도 그대로인 칸만 옮긴 기대값 |

요청의 사람 칸 이름은 카탈로그 식별자로 바꿨다(-414, 대응 칸이 없는 옛 칸은 지움). 02는 부모 세대범위가 판정 불가가 되어(-414 D1-2) 2순위 대신 3순위(본인 소득)가 기대값이다.

`bundles.json`은 -183 예시 03·04의 기대 상태에 맞췄다. NV-M08-1(제주 청년매입)은 판정 개방·공개, NV-SH428-1(행복주택)은 공개된 규칙 없음 → NOT_READY, NV-YJ26-1(청년 전세임대)은 판정 미지원 → NOT_SUPPORTED다. 실제 매핑표·규칙 차수 값이 아니다.

## 기대값으로 옮긴 칸

- 상세: `status`, `notice`, 경로별 `apply_track_id`·`result`·`best_scope_unit`·`rank`
- 묶음: 공고마다 `notice_version_id`·`status`·`notice`·`tracks_summary`

-183 예시 응답은 엔진 없이 손으로 썼고, -272의 계약 변경(물을 칸 `purpose` 등, -270 C1·C2) 이전 모양이라 지금 계약 모델을 통과하지 못한다. 그래서 응답 원본은 들이지 않았다. 조건별 결과·물을 칸은 182 정답(`../judgment_cases`, 예시 01 = U4-08)이 본다.
