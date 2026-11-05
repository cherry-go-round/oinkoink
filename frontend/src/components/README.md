# src/components

도메인과 무관하게 여러 화면에서 재사용하는 UI 컴포넌트를 둔다. 예: `Button`, `Card`, `Badge`, `EmptyState`.

- 둘 것: props만으로 동작하는 순수 UI 컴포넌트.
- 두지 말 것: 특정 도메인(공고·회원 등)의 데이터를 직접 조회하는 컴포넌트. 그것은 `features/<도메인>/components/`에 둔다.
- 컴포넌트 이름은 `PascalCase`, 파일명은 컴포넌트 이름과 같게 한다.

## 바텀시트

바텀시트는 새 라이브러리 없이 공통 틀 `components/SheetModal`로 만든다. 뒤 어두운 막(`colors.overlay`)은 서서히 어두워지고 시트만 아래에서 올라온다(`Modal animationType="slide"`는 막까지 같이 올라와 쓰지 않는다). 시트 모양은 `sheetStyle`로 각 시트가 정하고, 시트 안 닫기 버튼은 `children`으로 넘겨받는 `close`를 불러 닫힘 애니메이션을 보인다. 예: 관심 지역 시트(`components/InterestRegionSheet`), 근거 시트(`features/evidence/components/EvidenceSheet`), 신청 유형 시트(`features/announcementDetail/components/TrackSelectSheet`). 내용이 많아 화면 전체를 덮는 시트(공고 목록 필터 시트)는 `transparent` 없이 전체 화면 `Modal`로 띄운다. 시트는 열 때마다 새로 그려 닫으면 고르던 값을 버리고, 확정 버튼을 눌러야 화면에 반영한다.
