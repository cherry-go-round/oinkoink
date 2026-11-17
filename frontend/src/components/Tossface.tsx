import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

/**
 * 토스페이스 그림(토스팀, `assets/icons/tossface/LICENSE.md`). Figma 「Icons · Tossface」와 같은 원본 SVG다.
 * 저작권 안내에 따라 색을 바꾸거나 변형하지 않고 파일 그대로 그린다(`tintColor` 없음).
 */
const TOSSFACE_SOURCES = {
  walk: require('@/assets/icons/tossface/u1F6B6_u1F3FB.svg'),
  station: require('@/assets/icons/tossface/u1F689.svg'),
  bus: require('@/assets/icons/tossface/u1F68D.svg'),
  train: require('@/assets/icons/tossface/u1F686.svg'),
  'side-bus': require('@/assets/icons/tossface/u1F68C.svg'),
  ferry: require('@/assets/icons/tossface/u26F4.svg'),
  airplane: require('@/assets/icons/tossface/u2708.svg'),
  'bus-stop': require('@/assets/icons/tossface/u1F68F.svg'),
  cart: require('@/assets/icons/tossface/u1F6D2.svg'),
  'convenience-store': require('@/assets/icons/tossface/u1F3EA.svg'),
  coffee: require('@/assets/icons/tossface/u2615.svg'),
  hospital: require('@/assets/icons/tossface/u1F3E5.svg'),
  pill: require('@/assets/icons/tossface/u1F48A.svg'),
  bank: require('@/assets/icons/tossface/u1F3E6.svg'),
  'classical-building': require('@/assets/icons/tossface/u1F3DB.svg'),
  school: require('@/assets/icons/tossface/u1F3EB.svg'),
  'teddy-bear': require('@/assets/icons/tossface/u1F9F8.svg'),
  briefcase: require('@/assets/icons/tossface/u1F4BC.svg'),
  trophy: require('@/assets/icons/tossface/u1F3C6.svg'),
  // 중복신청 안내 시트 타임라인: 막히는 때 ❎ → 다시 신청할 수 있는 때 ✅(-795)
  'cross-mark-button': require('@/assets/icons/tossface/u274E.svg'),
  'check-mark-button': require('@/assets/icons/tossface/u2705.svg'),
  // 신청 기록 등록 ③ 현재 상태 단계 아이콘(-842)
  memo: require('@/assets/icons/tossface/u1F4DD.svg'),
  'page-facing-up': require('@/assets/icons/tossface/u1F4C4.svg'),
  'hourglass-not-done': require('@/assets/icons/tossface/u23F3.svg'),
  'house-with-garden': require('@/assets/icons/tossface/u1F3E1.svg'),
} as const;

export type TossfaceName = keyof typeof TOSSFACE_SOURCES;

interface TossfaceProps {
  name: TossfaceName;
  /** 칩 안 16, 경로·중복신청 안내 타임라인 24,출퇴근 칸 안내 28, 주택 이상형 월드컵 띠 32, 월드컵 찜 0·1개 팝업 48 */
  size: 16 | 24 | 28 | 32 | 48;
  style?: StyleProp<ImageStyle>;
}

/** 그림은 장식으로 보고 화면 낭독기에서 숨긴다. 뜻은 옆 글자(「지하철역」·「도보」)가 전한다. */
export function Tossface({ name, size, style }: TossfaceProps) {
  return (
    <Image
      source={TOSSFACE_SOURCES[name]}
      contentFit="contain"
      style={[{ width: size, height: size }, style]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
