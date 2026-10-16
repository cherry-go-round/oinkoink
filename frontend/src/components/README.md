# src/components

도메인과 무관하게 여러 화면에서 재사용하는 UI 컴포넌트를 둔다. 예: `Button`, `Card`, `Badge`, `EmptyState`.

- 둘 것: props만으로 동작하는 순수 UI 컴포넌트.
- 두지 말 것: 특정 도메인(공고·회원 등)의 데이터를 직접 조회하는 컴포넌트. 그것은 `features/<도메인>/components/`에 둔다.
- 컴포넌트 이름은 `PascalCase`, 파일명은 컴포넌트 이름과 같게 한다.
