# src/app

Expo Router의 라우트 폴더다. 여기에 있는 파일 하나가 화면 하나이고, `_layout.tsx`가 내비게이터(Stack·Tabs)를 정의한다.

- 둘 것: 라우트 파일(`index.tsx`, `announcements/[id].tsx` 등)과 `_layout.tsx`. 라우트 파일은 `features/`의 화면 컴포넌트를 가져와 렌더링만 한다. 앱으로 들어온 딥링크 주소를 바꾸는 `+native-intent.tsx`도 여기에 둔다(Expo Router가 정한 이름이고 화면은 아니다).
- 두지 말 것: API 호출, 상태 관리, 공통 컴포넌트. 이 폴더의 모든 파일은 라우트로 등록되므로 유틸리티를 두면 화면이 하나 더 생긴다.
- 파일명은 URL이 된다. 소문자와 하이픈을 쓴다.
