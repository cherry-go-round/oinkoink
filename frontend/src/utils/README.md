# src/utils

React와 무관한 순수 함수를 둔다. 예: `formatPrice`, `parseDateInput`, `calculateDistance`.

- 둘 것: 입력을 받아 출력만 돌려주는 함수. 테스트하기 쉬워야 한다.
- 두지 말 것: 훅, 컴포넌트, API 호출, 전역 상태 접근.
- 이름은 동사 + 대상으로 짓고, boolean을 돌려주면 `is`·`has`·`can`으로 시작한다.
