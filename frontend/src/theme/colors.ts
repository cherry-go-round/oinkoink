// Figma '01 Foundations'의 색 변수. 화면 코드는 색상 코드 대신 이 이름을 쓴다.
// 연노랑(highlightYellow)은 강조 표시에만 쓴다. 연초록·연빨강(status*Bg)은 판정 결과에만 쓴다.
export const colors = {
  textAccent: '#19244D', // color/text/accent · 행동·강조 남색
  actionPressed: '#101936', // 남색 버튼 눌림
  actionDisabled: '#F2F4F6', // color/action/disabled · 비활성 버튼 바탕
  // 글자 회색은 세 단계다. 흰 바탕·bgSubtle·bgInfo 가운데 가장 나쁜 대비를 괄호에 적었다(-848).
  textPrimary: '#303844', // 본문 (10.53 · AAA)
  textSecondary: '#4B525D', // 보조 글·캡션·표 라벨 (7.02 · AAA)
  textMuted: '#646E7A', // 보조 라벨·입력칸 안내 글 (4.61 · AA)
  textDisabled: '#626B78', // color/text/disabled · 비활성 버튼 글자. 비활성 버튼 바탕 위에서 4.89
  countAccent: '#4B68C5', // 주택 탭 「모집 주택 N」의 숫자(Figma 주택 탭 확정 `2271:19668`, -766). Figma 변수는 아직 없다. (4.58 · AA)
  iconInactive: '#858C98', // color/icon/inactive · 아이콘 전용(돋보기·꺾쇠). 글자에는 textMuted를 쓴다 (3.01 · 아이콘 기준 3:1)
  // 하단 탭 비활성 라벨. 대비 2.35로 기준에 못 미치지만, 아이콘(#C3C8D0)과 한 덩어리로 보여야 해 예외로 둔다.
  // 라벨만 textMuted로 올려 보니 그림보다 글자가 떠 보여 탭 바가 무거웠다(11/17, -848).
  tabInactive: '#98A0AA',
  textInverse: '#FFFFFF',
  bgInfo: '#EEF2F8', // color/bg/info · 하늘색(Mist). 사용자가 할 일이 있는 안내
  bgSubtle: '#F7F8FA', // color/bg/subtle · 연회색. 읽기 전용 정보
  surfaceSelected: '#EEF2F8', // color/surface/selected · 선택한 항목
  blush: '#F4E5E8',
  border: '#E1E5EC',
  borderChoice: '#AAB7D0', // color/border/choice · 선택한 Choice Card 테두리
  divider: '#E8EBF0',
  tabTrack: '#E0E5ED', // 공고 목록 상태 탭의 비활성 밑줄(Figma `354:255`)
  surface: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.32)', // 시트 뒤 어두운 막
  sheetDim: 'rgba(15, 23, 41, 0.45)', // 끌어서 닫는 시트 뒤 막(Figma 11/12 #0F1729 45%, -708)
  sheetHandle: '#D5D9E0', // 끌어서 닫는 시트 드래그 핸들(-708)
  sheetHandleStatic: '#D9DEE5', // 끌지 않는 시트의 손잡이(components/BottomSheet·알림 동의 시트)
  skeleton: '#EDF0F4', // 공고 카드 스켈레톤 막대(-710, Figma 주석 ⑦ 「옅은 회색」)
  popupDim: 'rgba(0, 0, 0, 0.45)', // 가운데 확인 팝업 뒤 막(Figma 홈 확정 `1992:1463`)
  stepNeed: '#DCE6FF',
  mistDeep: '#E6EDF8', // 홈 상단 그라데이션 끝(Figma 홈 확정 `1987:1841`)
  statsDivider: 'rgba(25, 36, 77, 0.1)', // 홈 접수 현황 칸 사이 선
  scheduleHalo: 'rgba(25, 36, 77, 0.15)', // 공고 상세 일정 타임라인 진행 중 점 후광(accent 15%, -764)
  gaugePending: '#BCD1FA', // 순위·가점 막대 · 아직 확정되지 않은 칸(연파랑) // 선정 과정 점 · 할 일이 남은 단계(연파랑)
  toastBackground: 'rgba(48, 56, 68, 0.94)', // 토스트 바탕(Figma `752:1629`)
  statusSuccess: '#227552',
  statusSuccessBg: '#EAF5EF',
  statusError: '#BB3449',
  statusErrorBg: '#FFF0F2',
  // 일정 탭 달력(Figma 07 `1720:2330`, 막대 색은 11/11 확정 C5안 -670).
  // 핑크는 내 신청 일정, 하늘은 관심 지역 공고. 두 글자 색은 흑백에서 같은 밝기다.
  calendarSunday: '#E5484D',
  calendarSaturday: '#5B8DEF',
  scheduleSaturday: '#3D7BF7', // 일정 탭 토요일(Figma C5안). calendarSaturday는 통근 카드가 같이 써서 따로 둔다
  scheduleWeekday: '#8B939E', // 일정 탭 평일 요일 글자
  scheduleDim: 'rgba(15, 20, 31, 0.62)', // 그날 카드 뒤 막(Figma `Dim`)
  schedulePeekVeil: 'rgba(15, 20, 31, 0.1)', // 그날 카드 양옆 전날·다음 날 카드 위 막(Figma 흰색 85%와 같은 진하기)
  scheduleMine: '#FFE6EC', // 실기기에서 진해 보여 #FFC4D1에서 연하게. 하늘(#DDEFFE)과 같은 밝기(11/12 -716)
  scheduleMineText: '#421B26', // 연한 바탕 위 10px 글자가 번져 보이지 않게 진하게(11/12 -716 K1)
  scheduleInterest: '#DDEFFE',
  scheduleInterestText: '#002D44', // 핑크 글자와 같은 밝기로 진하게(11/12 -716 K1)
  scheduleInterestMark: '#C5CAD1', // 날짜 목록의 회색 표시·다른 달 날짜
  // 홈 공고 일정 점·범례(11/11 확정 C5안). 핑크는 내 신청, 하늘은 관심 지역 공고.
  scheduleMineDot: '#ED90A7',
  scheduleInterestDot: '#8BBCDF',
  // 카카오 로그인 버튼(카카오 디자인 가이드: 컨테이너 #FEE500, 레이블 #000000 85%). 이 버튼에만 쓴다.
  kakaoContainer: '#FEE500',
  kakaoLabel: 'rgba(0, 0, 0, 0.85)',
  documentDim: 'rgba(18, 23, 38, 0.55)', // 공고문 해당 부분 밖 가림(Figma 05-1 공고문 확정 `2734:19618`, -813)
  highlightYellow: '#FFE97A', // 연노랑 강조(다음 할 일 카드)
} as const;

// Brand / Blush to Mist · 홈 상단 240px에만 쓰는 그라데이션(166°, 8%→88%).
// start·end는 375×240 영역에서 CSS 각도를 expo-linear-gradient 좌표로 옮긴 값이다.
export const heroGradient = {
  colors: [colors.blush, colors.bgInfo],
  locations: [0.08, 0.88],
  start: { x: 0.4, y: -0.15 },
  end: { x: 0.6, y: 1.15 },
} as const;

// 홈 상단 그라데이션(Figma 홈 확정 `1987:1841`, 위→아래 Blush → Mist 55% → Mist 진한).
export const homeGradient = {
  colors: [colors.blush, colors.bgInfo, colors.mistDeep],
  locations: [0, 0.55, 1],
  start: { x: 0.5, y: 0 },
  end: { x: 0.5, y: 1 },
} as const;

// 흰 카드(홈 달력·공고 카드·신청 관리 카드·주택 탭 단지 카드·빈 상태 등)의 그림자. 화면 바탕도 흰색이라 이 그림자로만
// 카드를 구분한다. 11/16 A안으로 한 단계 진하게(Figma 0 6 20 9% + 0 1 3 5%, 🧪 `2916:11678`, -845).
export const cardShadow =
  '0px 6px 20px 0px rgba(25, 36, 77, 0.09), 0px 1px 3px 0px rgba(25, 36, 77, 0.05)';

// 공고 카드를 누르는 동안의 약한 그림자(-710, Figma 주석 ④ 「그림자 약하게」).
export const cardPressedShadow = '0px 2px 8px 0px rgba(25, 36, 77, 0.05)';

// 홈 접수 현황 카드의 그림자(Figma 0 4 16 5%).
export const statsShadow = '0px 4px 16px 0px rgba(25, 36, 77, 0.05)';

// 홈 검색바의 그림자(Figma 0 4 7 6%).
export const searchBarShadow = '0px 4px 7px 0px rgba(25, 36, 77, 0.06)';

// 보증금 전환 막대 손잡이 그림자(Figma 주택 상세 확정 `2169:5593`, 0 2 6 18%).
export const sliderThumbShadow = '0px 2px 6px 0px rgba(15, 23, 51, 0.18)';

// 신청 전 카드 ⋮ 메뉴의 그림자(Figma `2524:3126` 0 1 2 4% + 0 4 16 10%, -795).
export const moreMenuShadow =
  '0px 1px 2px 0px rgba(15, 23, 41, 0.04), 0px 4px 16px 0px rgba(15, 23, 41, 0.1)';

// 진행 단계 수정 팝오버의 그림자(Figma 0 6 22 rgba(26,33,61,0.12)).
export const popoverShadow = '0px 6px 22px 0px rgba(26, 33, 61, 0.12)';

// 형광펜 색 선택 팝오버의 그림자(Figma 0 4 16 rgba(15,23,41,0.12)).
export const menuShadow = '0px 4px 16px 0px rgba(15, 23, 41, 0.12)';

// 하단 탭바 위로 번지는 그림자(Figma `Bottom Navigation · 5탭` 0 -4 8 rgba(26,36,77,0.08)).
export const bottomNavigationShadow = '0px -4px 8px 0px rgba(26, 36, 77, 0.08)';

// 원문 뷰어 아래 근거 시트의 그림자(Figma 0 -4 16 rgba(0,0,0,0.12)).
// 공고문 위에 띄운 「전체 보기」 알약 버튼(Figma 05-1 공고문 확정 `2734:19618`, -813)
export const floatingChipShadow = '0px 2px 8px 0px rgba(26, 31, 51, 0.18)';

export const sheetShadow = '0px -4px 16px 0px rgba(0, 0, 0, 0.12)';

// 조건 줄의 작은 흰 [입력하기] 버튼 그림자(Figma 0 1 3 rgba(0,0,0,0.06)).
export const inputButtonShadow = '0px 1px 3px 0px rgba(0, 0, 0, 0.06)';
