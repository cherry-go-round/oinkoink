import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// Figma Brand / Guidance / Soft Blush Mist(왼쪽→오른쪽, 55%에 거의 흰색)
const GUIDANCE_GRADIENT = {
  colors: ['#EDF3FB', '#FBFCFE', '#FAF2F5'],
  locations: [0, 0.55, 1],
  start: { x: 0, y: 0.5 },
  end: { x: 1, y: 0.5 },
} as const;

interface InfoCardProps {
  title: string;
  body: string;
}

/** 안내 카드(Figma Info Card `4:55` Help·Info). 온보딩의 '잘 모르겠다면'·'확인이 필요한 정보가 있어요'에 쓴다. */
export function InfoCard({ title, body }: InfoCardProps) {
  return (
    <LinearGradient {...GUIDANCE_GRADIENT} style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: fineSpacing[6],
    paddingHorizontal: spacing[16],
    paddingVertical: fineSpacing[14],
    borderRadius: radius[12],
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  body: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
