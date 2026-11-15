import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

import { colors } from '@/theme/colors';

/**
 * Lucide 선 아이콘(ISC, `assets/icons/lucide/LICENSE`). Figma 「Icons · Lucide」(`1966:60`)와 같은 원본 SVG다.
 * 선 두께는 파일마다 고정이다: 기본 2, 작은 링크 화살표 `chevron-*-bold`는 2.5(Foundations 07 홈 기준 규칙).
 */
const ICON_SOURCES = {
  bell: require('@/assets/icons/lucide/bell.svg'),
  x: require('@/assets/icons/lucide/x.svg'),
  'chevron-left': require('@/assets/icons/lucide/chevron-left.svg'),
  'chevron-left-bold': require('@/assets/icons/lucide/chevron-left-bold.svg'),
  'chevron-right': require('@/assets/icons/lucide/chevron-right.svg'),
  'chevron-right-bold': require('@/assets/icons/lucide/chevron-right-bold.svg'),
  'chevron-down': require('@/assets/icons/lucide/chevron-down.svg'),
  'chevron-up': require('@/assets/icons/lucide/chevron-up.svg'),
  check: require('@/assets/icons/lucide/check.svg'),
  minus: require('@/assets/icons/lucide/minus.svg'),
  plus: require('@/assets/icons/lucide/plus.svg'),
  search: require('@/assets/icons/lucide/search.svg'),
  copy: require('@/assets/icons/lucide/copy.svg'),
  download: require('@/assets/icons/lucide/download.svg'),
  share: require('@/assets/icons/lucide/share.svg'),
  bookmark: require('@/assets/icons/lucide/bookmark.svg'),
  // 스크랩함: 같은 경로를 채운 모양(lucide `bookmark`에 fill만 더함)
  'bookmark-filled': require('@/assets/icons/lucide/bookmark-filled.svg'),
  'arrow-left-right': require('@/assets/icons/lucide/arrow-left-right.svg'),
  info: require('@/assets/icons/lucide/info.svg'),
  'circle-alert': require('@/assets/icons/lucide/circle-alert.svg'),
  'ellipsis-vertical': require('@/assets/icons/lucide/ellipsis-vertical.svg'),
} as const;

export type IconName = keyof typeof ICON_SOURCES;

/** 쓰는 크기: 시트 닫기·뒤로 24, 앱 바 동작(알림) 22, 이동 화살표 20, 최근 검색어 지우기 18, 줄 끝·펼치기·체크 16, 글자 옆 링크 14 */
export type IconSize = 24 | 22 | 20 | 18 | 16 | 14;

interface IconProps {
  name: IconName;
  size: IconSize;
  /** 기본은 본문 글자색 */
  color?: string;
  style?: StyleProp<ImageStyle>;
}

/**
 * 글자(×·›·‹·✓)로 아이콘을 대신하지 않고 이 컴포넌트를 쓴다.
 * 아이콘은 장식으로 보고 화면 낭독기에서 숨긴다. 누르는 버튼이면 버튼 쪽에 `accessibilityLabel`을 단다.
 */
export function Icon({ name, size, color = colors.textPrimary, style }: IconProps) {
  return (
    <Image
      source={ICON_SOURCES[name]}
      tintColor={color}
      contentFit="contain"
      style={[{ width: size, height: size }, style]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
