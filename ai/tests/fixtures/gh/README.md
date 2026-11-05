# GH 청약센터 녹화 HTML (수집기 296 테스트용)

11/02 `apply.gh.or.kr` 임대주택 공고에서 받은 HTML을 줄였다. 목록은 "총게시물" 줄과 게시글 표만, 상세는 공고명·공고문 표만 남기고 빈 줄과 들여쓰기를 지웠다. 첨부 본문은 테스트가 형식 시그니처만 맞춘 가짜 바이트로 돌려준다.

| 파일 | 내용 |
| --- | --- |
| `list_page1.html`·`list_page2.html`·`list_page3.html` | 전체 목록 1~3쪽(총게시물 253). 게시일 2026-10-16 ~ 2025-07-31, "[정정공고]" 제목 포함 |
| `list_cate04_page1.html` | 공공임대(`searchCate=04`) 1쪽(총게시물 4) |
| `view_793.html` | 통합공공임대: 공고문 HWP·PDF, 팸플릿 PDF, 신청서류 ZIP |
| `view_685.html` | 정정 장기전세: 정정 공고문 HWP·PDF, 신구대조표 PDF, 카탈로그 PDF |
| `view_669.html` | 정정 행복주택: 공고문 HWP·PDF, 붙임 양식 HWP, 정정 전후표 PDF |
| `view_148.html` | 정정 행복주택: 공고문 2벌(HWP·PDF), 카다록 PDF 2개, JPG, 정정사항 알림 PDF |
| `view_141.html` | 옛 글: 이름에 "공고"가 없는 공고문 HWP·PDF, 붙임서식 ZIP |
