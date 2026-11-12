import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// Figma 주석 ⑦ `2047:521`: 카드 모양 3장, 1.2초 주기로 은은하게 밝아졌다 어두워진다.
const SKELETON_COUNT = 3;
const PULSE_HALF_DURATION = 600;
const PULSE_MIN_OPACITY = 0.5;

/**
 * 공고 목록을 처음 불러오는 동안 보이는 카드 모양 자리 3장. 카드와 같은 틀(모서리 20·그림자·여백 16)에
 * 윗줄·제목·메타·접수 줄 자리를 옅은 막대로 그린다. 밝기만 바뀌어 「동작 줄이기」에서도 그대로 쓴다.
 */
export function NoticeCardSkeletons() {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: PULSE_MIN_OPACITY,
          duration: PULSE_HALF_DURATION,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: PULSE_HALF_DURATION,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return (
    <View
      accessible
      accessibilityLabel="공고를 불러오는 중"
      accessibilityRole="progressbar"
      style={styles.list}
    >
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <Animated.View key={index} style={[styles.card, { opacity }]}>
          <Line lineHeight={textStyles.caption12Bold.lineHeight} width="24%" />
          {/* 카드처럼 윗줄 → 6 → 제목·메타·접수 줄(사이 4) */}
          <View style={styles.textLines}>
            <Line lineHeight={textStyles.body16Bold.lineHeight} width="80%" />
            <Line lineHeight={textStyles.caption12Medium.lineHeight} width="56%" />
            <Line lineHeight={textStyles.caption12Regular.lineHeight} width="48%" />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/** 글자 한 줄 자리. 줄 높이만큼 차지하고 가운데에 막대를 둔다 */
function Line({ lineHeight, width }: { lineHeight: number | undefined; width: `${number}%` }) {
  return (
    <View style={[styles.line, { height: lineHeight }]}>
      <View style={[styles.bar, { width }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing[12],
  },
  card: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  textLines: {
    gap: spacing[4],
  },
  line: {
    justifyContent: 'center',
  },
  bar: {
    height: spacing[12],
    borderRadius: radius[4],
    backgroundColor: colors.skeleton,
  },
});
