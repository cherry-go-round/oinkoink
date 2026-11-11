import type { TextStyle } from 'react-native';

// Android는 커스텀 폰트에 fontWeight를 적용하지 않으므로 굵기마다 다른 fontFamily를 쓴다.
// 이름은 src/app/_layout.tsx의 useFonts 키와 같다.
export const fontFamilies = {
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  // 일정 탭 「‹ 오늘」 기호만 쓴다. 아이콘으로 바뀌면(-698) 지운다. v1.3.9 공식 배포본 `public/static/`(-670)
  semiBold: 'Pretendard-SemiBold',
  bold: 'Pretendard-Bold',
} as const;

// Figma 자간 -1%를 글자 크기에 맞춰 px로 바꾼다.
function createTextStyle(fontFamily: string, fontSize: number, lineHeight: number): TextStyle {
  return { fontFamily, fontSize, lineHeight, letterSpacing: fontSize * -0.01 };
}

// Figma 텍스트 스타일(Foundations `2:59`)과 1:1로 맞춘다. 이름은 `<스타일><크기><굵기>`.
// Foundations에 있는 단계만 쓰고 사이 크기(13·15·17 등)는 새로 만들지 않는다(-697).
// Caption/11은 진행 단계·배지·탭처럼 작아도 읽혀야 하는 글자용, Caption/10은 달력 막대 같은 아주 좁은 곳 전용이다.
export const textStyles = {
  display40Bold: createTextStyle(fontFamilies.bold, 40, 52), // Display/40 Bold
  title28Bold: createTextStyle(fontFamilies.bold, 28, 38), // Title/28 Bold
  title22Bold: createTextStyle(fontFamilies.bold, 22, 32), // Title/22 Bold
  title18Bold: createTextStyle(fontFamilies.bold, 18, 26), // Title/18 Bold
  body18Medium: createTextStyle(fontFamilies.medium, 18, 28), // Body/18 Medium
  body16Regular: createTextStyle(fontFamilies.regular, 16, 24), // Body/16 Regular
  body16Medium: createTextStyle(fontFamilies.medium, 16, 24), // Body/16 Medium
  body16Bold: createTextStyle(fontFamilies.bold, 16, 24), // Body/16 Bold
  body14Regular: createTextStyle(fontFamilies.regular, 14, 22), // Body/14 Regular
  body14Medium: createTextStyle(fontFamilies.medium, 14, 22), // Body/14 Medium
  body14Bold: createTextStyle(fontFamilies.bold, 14, 22), // Body/14 Bold
  caption12Regular: createTextStyle(fontFamilies.regular, 12, 18), // Caption/12 Regular
  caption12Medium: createTextStyle(fontFamilies.medium, 12, 18), // Caption/12 Medium
  caption12Bold: createTextStyle(fontFamilies.bold, 12, 18), // Caption/12 Bold
  caption11Medium: createTextStyle(fontFamilies.medium, 11, 16), // Caption/11 Medium
  caption11Bold: createTextStyle(fontFamilies.bold, 11, 16), // Caption/11 Bold
  // 일정 탭 달력 막대 안 글자·「+n」. 막대가 좁아 따로 둔다(Caption/10)
  caption10Medium: createTextStyle(fontFamilies.medium, 10, 12), // Caption/10 Medium
  caption10Bold: createTextStyle(fontFamilies.bold, 10, 12), // Caption/10 Bold
  button16Bold: createTextStyle(fontFamilies.bold, 16, 24), // Button/16 Bold
  // 인원 스테퍼 숫자(Figma Number Stepper `5:28`)
  number24Bold: createTextStyle(fontFamilies.bold, 24, 36), // Number/24 Bold
  // 아래 기호 글자는 Lucide 아이콘으로 바뀔 때 지운다(-698). Figma 텍스트 스타일로 올리지 않는다.
  symbol18SemiBold: createTextStyle(fontFamilies.semiBold, 18, 22), // 일정 탭 「‹ 오늘」
  symbol20Medium: createTextStyle(fontFamilies.medium, 20, 30), // 스테퍼 −·+, 일정 탭 화살표
  symbol22Regular: createTextStyle(fontFamilies.regular, 22, 28), // 시트 닫기 ×
} as const;
