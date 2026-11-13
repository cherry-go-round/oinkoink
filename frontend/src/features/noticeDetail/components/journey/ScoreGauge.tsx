import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

interface ScoreGaugeProps {
  known: number;
  pending: number;
  max: number;
}

/** 가점 막대(Figma `760:1116` 3단계). 남색 = 확정 점수, 연파랑 = 입력하면 더 받을 수 있는 점수. */
export function ScoreGauge({ known, pending, max }: ScoreGaugeProps) {
  const knownRatio = max > 0 ? Math.min(known / max, 1) : 0;
  const pendingRatio = max > 0 ? Math.min(pending / max, 1 - knownRatio) : 0;

  return (
    <View style={styles.track} accessibilityRole="progressbar">
      <View style={[styles.known, { flex: knownRatio }]} />
      <View style={[styles.pending, { flex: pendingRatio }]} />
      <View style={{ flex: Math.max(1 - knownRatio - pendingRatio, 0) }} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: sizes.gaugeHeight,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.divider,
  },
  known: {
    backgroundColor: colors.textAccent,
  },
  pending: {
    backgroundColor: colors.gaugePending,
  },
});
