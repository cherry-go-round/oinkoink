# src/hooks

도메인과 무관한 공통 커스텀 훅을 둔다. 예: `useRefetchOnFocus`, `useAppStateFocus`, `useReduceMotion`.

- 둘 것: React 상태·효과를 감싸는 재사용 로직. 기기에 값을 저장하는 훅은 `src/storage`의 함수를 부르고 키만 가진다(예: `useInterestRegions`).
- 두지 말 것: 특정 도메인 API를 호출하는 훅. 그것은 `features/<도메인>/hooks/`에 둔다.
- 이름은 `use`로 시작하고 사용하는 상태·기능을 드러낸다.
