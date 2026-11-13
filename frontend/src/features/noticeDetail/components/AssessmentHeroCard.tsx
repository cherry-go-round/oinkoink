import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { colors, heroGradient } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HeroCopy } from '../labels';

interface AssessmentHeroCardProps {
  copy: HeroCopy;
}

/**
 * 공고 상단 히어로 카드(Figma Eligibility Card `417:134`). 할 일 링크는 넣지 않는다.
 * TODO: 상태별 마스코트 포즈 이미지를 받으면 바꾼다. 지금은 pig-gentle-tilt 하나다.
 */
export function AssessmentHeroCard({ copy }: AssessmentHeroCardProps) {
  return (
    <LinearGradient
      colors={heroGradient.colors}
      locations={heroGradient.locations}
      start={heroGradient.start}
      end={heroGradient.end}
      style={styles.container}
    >
      <View style={styles.copy}>
        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.description}>{copy.description}</Text>
      </View>
      <Image
        source={require('@/assets/images/mascot/pig-gentle-tilt.png')}
        contentFit="contain"
        style={styles.mascot}
        accessibilityIgnoresInvertColors
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.analysisHeroMinHeight,
    marginHorizontal: spacing[20],
    paddingVertical: spacing[20],
    paddingLeft: spacing[20],
    paddingRight: spacing[12],
    borderRadius: radius[20],
    overflow: 'hidden',
  },
  copy: {
    flex: 1,
    gap: fineSpacing[6],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  mascot: {
    width: sizes.analysisHeroMascot,
    height: sizes.analysisHeroMascot,
  },
});
