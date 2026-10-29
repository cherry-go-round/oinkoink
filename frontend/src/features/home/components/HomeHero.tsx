import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 홈 상단 인사 문구와 마스코트(Brand/Mascot · pig-gentle-tilt). */
export function HomeHero() {
  return (
    <View style={styles.container}>
      <View style={styles.copy}>
        <Text style={styles.title}>{'내게 맞는 집,\n함께 찾아볼까요?'}</Text>
        <Text style={styles.description}>{'관심 지역의 공고와 일정을\n한곳에서 확인해요.'}</Text>
      </View>
      <Image
        source={require('@/assets/images/mascot/pig-gentle-tilt.png')}
        contentFit="contain"
        style={styles.mascot}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    height: sizes.heroHeight,
    paddingTop: spacing[20],
    paddingBottom: spacing[16],
    paddingHorizontal: spacing[20],
    overflow: 'hidden',
  },
  copy: {
    gap: fineSpacing[6],
    width: sizes.heroCopyWidth,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  // Figma에서 110px 프레임 안의 128px 이미지가 Hero 아래 경계에서 잘린다.
  mascot: {
    position: 'absolute',
    left: sizes.heroMascotLeft,
    top: sizes.heroMascotTop,
    width: sizes.heroMascotImage,
    height: sizes.heroMascotImage,
  },
});
