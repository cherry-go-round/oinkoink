import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import { sizes } from '@/theme/spacing';

// Figma '01 Foundations'의 기관 로고 중 지금 내려받은 LH만 둔다(홈 카드와 같다).
// TODO: SH·GH·iH 기록이 mock에 들어오면 Figma `323:2`에서 로고를 내려받아 추가한다.
const AGENCY_LOGOS: Partial<Record<string, number>> = {
  LH: require('@/assets/images/agency/lh.png'),
};

interface AgencyLogoProps {
  /** 공급기관 코드. 직접 입력 기록은 입력한 글자이거나 null */
  agency: string | null;
}

/** 카드 앞 기관 로고. 아는 코드가 아니면 그리지 않는다. */
export function AgencyLogo({ agency }: AgencyLogoProps) {
  const source = agency ? AGENCY_LOGOS[agency] : undefined;
  if (source === undefined) {
    return null;
  }
  return (
    <Image
      source={source}
      contentFit="contain"
      style={styles.logo}
      accessibilityLabel={agency ?? undefined}
    />
  );
}

const styles = StyleSheet.create({
  logo: {
    width: sizes.agencyLogoWidth,
    height: sizes.agencyLogoHeight,
  },
});
