// 4/8 그리드 간격. 키가 곧 px 값이라 `spacing[16]`처럼 쓴다.
export const spacing = {
  4: 4,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  28: 28, // 공고 상세 일정 타임라인 단계 사이(Figma 11/13 `385:246`, -764)
  32: 32,
  40: 40,
} as const;

// Figma 컴포넌트 안쪽의 세부 간격. 그리드 밖 값이라 따로 둔다.
export const fineSpacing = {
  2: 2,
  3: 3,
  5: 5,
  6: 6,
  7: 7, // 고른 시설 칩 왼쪽(흰 원 22, Figma `2169:5733`)
  9: 9, // 홈 공고 일정 줄 위아래(Figma `1987:1943`)
  10: 10,
  11: 11, // 내 정보 메뉴·알림 설정 줄 위아래(Figma 09 확정 `2149:372`)
  14: 14,
  18: 18, // 월드컵 대결 카드 위아래(Figma 05-2 확정 `2294:20111`, -790)
} as const;

// 모서리. Foundations 「07 홈 기준 규칙」: 화면 흰 면 위쪽 28 · 시트·팝업 24 · 카드 20 · 팝오버 16 ·
// 카드 속 상자 12 · 팝오버 안 줄 10 · 칩·검색창 full. 2~8은 막대·체크칸·점 같은 작은 요소용이다.
export const radius = {
  2: 2,
  3: 3,
  4: 4,
  6: 6,
  8: 8,
  10: 10,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  28: 28,
  full: 999,
} as const;

// 컴포넌트 크기. Figma 프레임의 고정 크기를 이름으로 모은다.
export const sizes = {
  topAppBarHeight: 56,
  iconButton: 36,
  scrapButton: 40, // 공고 카드·상세 상단 스크랩 버튼 누르는 영역(Figma `Scrap Button` `359:121`)
  iconLarge: 22,
  tabIcon: 22, // 하단 탭 아이콘(Figma `1659:623`)
  iconMedium: 16,
  iconSmall: 14,
  menuRowIcon: 20, // 내 정보 메뉴 줄 오른쪽 화살표(Figma 09 확정 `2149:372`)
  alertIcon: 18, // 중복신청 안내 바의 빨간 삼각형(Figma `2621:4856`, -795)
  // 하단 탭바(Figma `1659:623`): 위 10 + 칸(아이콘 22 + 4 + 글자 줄 16) + 아래 24(안전 영역이 더 크면 그만큼)
  bottomNavigationTopPadding: 10,
  bottomNavigationBottomPadding: 24,
  bottomNavigationItemWidth: 72,
  bottomNavigationItemHeight: 42,
  buttonLarge: 56,
  buttonMedium: 44,
  buttonCard: 48, // 신청 관리 신청 전 카드의 주요 버튼(Figma `2478:2869`, -795)
  chipHeight: 36,
  searchFieldHeight: 44, // Figma Search Field `1291:78`(11/11 홈 기준 44)
  recentSearchRemoveWidth: 40, // 최근 검색어 줄 끝 지우기 버튼 누르는 폭(-709)
  searchFieldIcon: 20,
  // 홈 확정(Figma `1987:1839`). 히어로 112 아래 검색바, 돼지는 검색바 위에 선다.
  homeLogoWidth: 64, // logo-wordmark.png 640×169를 높이 17로
  homeLogoHeight: 17,
  homeTopBarRightInset: 13, // 알림 아이콘 오른쪽 끝을 화면 여백 20에 맞춘다(버튼 36 − 아이콘 22 = 안 여백 7)
  heroHeight: 112,
  heroCopyRightInset: 144, // 지역 제목 오른쪽의 돼지 자리(오른쪽 끝에서 돼지까지 45 + 돼지 91 + 간격 8, -714)
  heroGradientHeight: 423,
  heroMascotRight: 45, // 화면 오른쪽 끝에서 돼지 이미지까지(Figma 375 − 239 − 91)
  heroMascotTop: 11, // 히어로 위에서 돼지 이미지까지
  heroMascotImage: 91,
  // 발 그림자 이미지(타원 48×6 + 흐림 여백 3, Figma `1987:2025`)
  heroMascotShadowWidth: 54,
  heroMascotShadowHeight: 12,
  heroMascotShadowTop: 92,
  heroMascotShadowRight: 65,
  homeStatsDividerHeight: 40,
  surfaceMinHeight: 518,
  surfaceTopInset: 28, // 홈 흰 면 위 여백(Figma `1987:1872`, 위 모서리 28과 같게)
  calendarDayCircle: 32,
  calendarDotsWidth: 30,
  scheduleDot: 6, // 홈 달력 날짜 아래 점(최대 3개)
  scheduleLegendDot: 6, // 홈 범례·고른 날 줄의 점
  // 일정 탭 월 달력(Figma 07 `1699:3128`, 11/11 확정 -670). 6주 달도 스크롤 없이 들어가게 주 줄 높이를 고정한다.
  monthWeekHeight: 96, // 날짜 30 + 막대 줄 20 × 3 + 아래 여백
  monthDayCircle: 24,
  monthDayRowHeight: 24, // 날짜 숫자 줄(위 4 띄움)
  monthWeekdayHeight: 28,
  scheduleLaneTop: 30, // 칸 위에서 첫 막대까지
  scheduleLaneHeight: 20, // 막대 17 + 사이 3
  scheduleBarHeight: 17,
  scheduleMoreHeight: 14, // 「+n」 글자 줄
  // 일정 탭 그날 카드(Figma C5안 그날 카드). 카드 327×470, 양옆 전날·다음 날 카드가 12씩 보인다.
  dayCardHeight: 470,
  dayCardSide: 24, // 화면 끝에서 카드까지
  dayCardPeek: 12, // 옆 카드가 보이는 폭
  dayCardHeaderGap: 22, // 날짜 제목 아래에서 카드까지
  dayCardTodayHeight: 46,
  legendSwatchWidth: 14,
  legendSwatchHeight: 10,
  agencyLogoWidth: 32,
  agencyLogoHeight: 22,
  correctionBadgeHeight: 28,
  progressBarHeight: 4,
  celebrateMascot: 88, // 계약 완료 확인 팝업(Figma `1992:1464`)
  popupSideInset: 32, // 가운데 팝업 좌우(Figma 폭 311 = 375 − 32 × 2)
  celebrationSheetMascot: 112, // 계약 완료 축하 시트 마스코트(Figma `1586:2674`)
  buttonSheet: 52,
  choiceRowHeight: 44, // ChoiceRow(Selectable Row) 시트·팝오버 줄
  regionChipHeight: 36,
  provinceListWidth: 108, // 관심 지역 선택 시·도 칸(Figma `2012:1301`)
  regionPickerListHeight: 332, // 추가 질문 시트 안 지역 두 칸. 줄 44 × 7 + 간격 2 × 6 + 위아래 6 × 2(-843)
  closeButton: 28,
  popoverWidth: 160, // 진행 단계 팝오버(Figma P1)
  moreMenuWidth: 188, // 신청 전 카드 ⋮ 메뉴(Figma `2524:3126`, -795)
  moreMenuRowHeight: 48,
  statusTabHeight: 48,
  statusTabIndicator: 2,
  sheetChipHeight: 32,
  recordChipHeight: 32, // 공고 상세 신청 기록 칩(Figma 05 확정 `2876:2084`, -803)
  recordConfirmMascot: 80, // 기록 등록 ④ 확인 돼지(Figma 08 「공고 상세에서 진입 · 확정」, -842)
  emptyActionWidth: 180,
  emptyStateTopInset: 96,
  emptyStateCenterOffset: 56, // 목록 빈 화면 글자를 가운데에서 올리는 만큼(-707)
  sheetResetButtonWidth: 104,
  filterIconBarHeight: 1.6,
  sheetHandleWidth: 36,
  sheetHandleHeight: 4,
  sheetDragZoneHeight: 28, // 끌어서 닫는 시트 맨 위 띠(-708)
  sheetDragHandleTop: 8,
  sheetCloseTop: 26, // 칩별 필터 시트 닫기 X 위 여백(Figma 11/12 `2059:775`)
  closeIcon: 24, // Lucide X 크기
  colorMenuWidth: 186,
  colorMenuRowHeight: 40,
  colorMenuRowWidth: 168,
  // 원문 뷰어 근거 시트의 인용 카드 영역 최대 높이. 넘치면 시트 안에서 스크롤해 원문을 가리지 않게 한다.
  evidencePanelBodyMaxHeight: 200,
  // 공고 상세(02)
  receiptStatusDot: 6,
  analysisHeroMinHeight: 128,
  analysisHeroMascot: 96,
  detailTabHeight: 48,
  comparisonLabelWidth: 56,
  stepDot: 24,
  stepDotIcon: 12,
  stepLine: 2,
  rowExpandIcon: 16,
  proofDot: 3, // 가점 증빙 서류 줄 앞의 가운데점(Figma `2957:500`, -849)
  gaugeHeight: 8,
  scheduleMarker: 20, // 일정 타임라인 단계 점 자리(Figma 11/13 `385:246`, -764)
  scheduleMarkerDot: 10, // 진행 중·예정 단계의 작은 점
  housingIcon: 40,
  // 주택 탭 확정(Figma `2271:19668`, -766)
  housingPriceLabel: 56, // 카드 「보증금」「월 임대료」 이름표 폭
  housingViewSwitchHeight: 48, // 「목록 | 지도」 세그먼트(Figma `1776:556`)
  housingMapHeight: 240, // 지도 화면 지도 칸(-771에서 400 → 240, 아래 고른 주택 카드와 한 화면에 보이게)
  housingPinSmall: 26, // 고르지 않은 주택 핀(물방울 폭)
  housingPinLarge: 44, // 고른 주택 핀
  // 주택 상세 확정(Figma `2164:5189`, -744)
  rentAmountDividerHeight: 40, // 금액 상자 보증금 | 월 임대료 사이 선
  floorPlanBoxHeight: 220, // 고른 주택형 평면도 상자
  viewerCloseButton: 40, // 평면도 크게 보기 X 버튼(Figma `2170:6090`)
  chipEmojiDisc: 22, // 고른 시설 칩 그림 흰 원(Figma `2169:5733`)
  commuteLegIcon: 24, // 경로 타임라인 수단 그림(Figma 제안 E `2184:457`)
  commuteLegDot: 8, // 경로 타임라인 색 점
  commuteLegRowHeight: 28,
  commuteLegConnectorHeight: 14, // 점 사이 점선 칸
  placeDeleteButtonWidth: 104, // 장소 수정 「삭제」(Figma 제안 `2181:594`)
  likeTouch: 44, // 찜 하트 누르는 영역(-538 44pt 이상)
  likeRowHeartBox: 40, // 주택형 찜 시트 줄 하트 자리(Figma L `2201:538`)
  likeTabHeart: 12, // 찜한 주택형 탭 옆 하트(Figma J)
  likeBadge: 36, // 찜 입구 줄 하트 동그라미(Figma 09 `1776:185`)
  likePopupBadge: 52, // 찜 직후 팝업 하트 동그라미(Figma 09 `1776:522`)
  worldCupPhotoHeight: 120, // 월드컵 대결 카드 사진 자리(Figma 09 `1776:796`)
  worldCupEntryPhotoHeight: 72, // 월드컵 시작 참가 카드 사진 자리(Figma 09 `1776:756`)
  worldCupResultPhotoHeight: 120, // 결승 결과 카드 사진 자리(Figma 09 `1776:843`)
  worldCupVs: 36, // 대결 사이 VS 동그라미
  worldCupMascot: 120, // 결승 박수 돼지(Figma 05-2 확정 `2294:20260`, -790)
  worldCupStartTrophy: 40, // 월드컵 시작 🏆(Figma `2294:20353`)
  lineBadge: 18, // 대결 카드 가까운 역 노선 배지(Figma `2294:20111`)
  lifestyleRow: 36, // 생활환경 비교 한 줄 높이(Figma 시안 C `2358:1130`)
  duelRowLabel: 72, // 대결 카드 비교 줄 이름표 칸
  sliderThumb: 24, // 보증금 슬라이더(Figma `432:529`)
  sliderTrack: 4,
  sliderTouchHeight: 28,
  sliderBaseTick: 10,
  // 온보딩(Figma v3 `ON 1-1`~`ON 4-1-1a`)
  choiceCardHeight: 160, // 예/아니요 Choice Card(`5:22`)
  answerMascot: 92,
  choiceCardCheck: 16,
  checkbox: 24, // Selection Control 체크박스(`4:32`)
  optionRowHeight: 56, // 온보딩 Choice Row
  inputFieldHeight: 54, // Input Field(`4:45`) 입력칸
  stepperWidth: 220, // Number Stepper(`5:28`)
  stepperButton: 48,
  amountEntryHeight: 56, // Amount Input 금액 밑줄형(`197:65`)
  amountPrefixWidth: 22,
  amountClear: 24,
  amountUnderline: 2,
} as const;
