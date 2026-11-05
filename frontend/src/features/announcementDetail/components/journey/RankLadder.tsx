import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { RankLadderCellState } from '../../labels';

interface RankLadderProps {
  cells: RankLadderCellState[];
}

const BAR_COLORS: Record<RankLadderCellState, string> = {
  mine: colors.textAccent,
  mineEstimated: colors.gaugePending,
  pending: colors.gaugePending,
  empty: colors.divider,
};

/** 1~n순위 막대(Figma `760:1116` 2단계). 내 칸을 칠하고, 확인 중인 더 높은 순위를 연파랑으로. */
export function RankLadder({ cells }: RankLadderProps) {
  return (
    <View style={styles.container} accessibilityRole="progressbar">
      {cells.map((cell, index) => {
        const rank = index + 1;
        const isMine = cell === 'mine' || cell === 'mineEstimated';
        const label = isMine
          ? `${rank}순위 · 나`
          : cell === 'pending'
            ? `${rank}순위 확인 중`
            : `${rank}순위`;
        return (
          <View key={rank} style={styles.cell}>
            <View style={[styles.bar, { backgroundColor: BAR_COLORS[cell] }]} />
            <Text style={isMine ? styles.mineLabel : styles.label}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing[4],
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  bar: {
    alignSelf: 'stretch',
    height: sizes.gaugeHeight,
    borderRadius: radius.full,
  },
  label: {
    ...textStyles.caption11Medium,
    color: colors.textMuted,
  },
  mineLabel: {
    ...textStyles.caption11Bold,
    color: colors.textPrimary,
  },
});
