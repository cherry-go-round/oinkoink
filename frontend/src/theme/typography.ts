import type { TextStyle } from 'react-native';

// Android는 커스텀 폰트에 fontWeight를 적용하지 않으므로 굵기마다 다른 fontFamily를 쓴다.
// 이름은 src/app/_layout.tsx의 useFonts 키와 같다.
export const fontFamilies = {
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  bold: 'Pretendard-Bold',
} as const;

// Figma 자간 -1%를 글자 크기에 맞춰 px로 바꾼다.
function createTextStyle(fontFamily: string, fontSize: number, lineHeight: number): TextStyle {
  return { fontFamily, fontSize, lineHeight, letterSpacing: fontSize * -0.01 };
}

// Figma 텍스트 스타일. 이름은 `<스타일><크기><굵기>`.
export const textStyles = {
  display40Bold: createTextStyle(fontFamilies.bold, 40, 52),
  title28Bold: createTextStyle(fontFamilies.bold, 28, 38),
  title22Bold: createTextStyle(fontFamilies.bold, 22, 32),
  title18Bold: createTextStyle(fontFamilies.bold, 18, 26),
  body18Medium: createTextStyle(fontFamilies.medium, 18, 28),
  body16Regular: createTextStyle(fontFamilies.regular, 16, 24),
  body16Bold: createTextStyle(fontFamilies.bold, 16, 24),
  // 온보딩 선택지·입력칸 글자(Figma Choice Row·Choice Card·Input Field 값)
  body15Regular: createTextStyle(fontFamilies.regular, 15, 23),
  body15Medium: createTextStyle(fontFamilies.medium, 15, 23),
  body15Bold: createTextStyle(fontFamilies.bold, 15, 23),
  // 온보딩 상단 단계 표시·입력칸 이름(Figma Top App Bar·Input Field 라벨)
  label13Medium: createTextStyle(fontFamilies.medium, 13, 20),
  // 온보딩 안내 카드 본문·최종 확인 요약(Figma Info Card 본문 `4:51`)
  body13Regular: createTextStyle(fontFamilies.regular, 13, 20),
  body13Bold: createTextStyle(fontFamilies.bold, 13, 20),
  // 인원 스테퍼 숫자와 −·+ 기호(Figma Number Stepper `5:28`)
  number24Bold: createTextStyle(fontFamilies.bold, 24, 36),
  symbol20Medium: createTextStyle(fontFamilies.medium, 20, 30),
  body14Regular: createTextStyle(fontFamilies.regular, 14, 22),
  body14Medium: createTextStyle(fontFamilies.medium, 14, 22),
  body14Bold: createTextStyle(fontFamilies.bold, 14, 22),
  caption12Regular: createTextStyle(fontFamilies.regular, 12, 18),
  caption12Medium: createTextStyle(fontFamilies.medium, 12, 18),
  caption12Bold: createTextStyle(fontFamilies.bold, 12, 18),
  caption11Medium: createTextStyle(fontFamilies.medium, 11, 16),
  caption11Bold: createTextStyle(fontFamilies.bold, 11, 16),
  // 일정 탭 달력 막대 안 글자(Figma 07 `1699:3128`)
  caption10Medium: createTextStyle(fontFamilies.medium, 10, 12),
  caption10Bold: createTextStyle(fontFamilies.bold, 10, 12),
  button16Bold: createTextStyle(fontFamilies.bold, 16, 24),
  // 시트 닫기 '×' 기호. Figma에서 텍스트 스타일 없이 Regular 22로 그려져 있다.
  symbol22Regular: createTextStyle(fontFamilies.regular, 22, 28),
} as const;
