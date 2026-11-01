import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getTrackName, getTrackSummary } from '../labels';
import type { AnalysisTrack } from '../types';

interface TrackAreaPlaceholderProps {
  tracks: AnalysisTrack[];
  selectedTrack: AnalysisTrack;
  onTrackChange: (trackId: string) => void;
}

/**
 * 4.3 신청 유형 영역 자리. 지금 보는 유형과, 유형을 바꿔 보는 임시 칩을 보여 준다.
 * TODO(S15P31A303-199): 처음 1회 팝업·변경 시트·고정 바로 바꾼다.
 */
export function TrackAreaPlaceholder({
  tracks,
  selectedTrack,
  onTrackChange,
}: TrackAreaPlaceholderProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>신청 유형</Text>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>현재 분석 중인 유형</Text>
        <Text style={styles.trackName}>{getTrackName(selectedTrack)}</Text>
        <Text style={styles.trackSummary}>{getTrackSummary(selectedTrack)}</Text>
      </View>
      <Text style={styles.tempLabel}>유형 바꿔 보기 (임시 · -199에서 변경 시트로 바뀜)</Text>
      <View style={styles.chips}>
        {tracks.map((track) => {
          const isActive = track.trackId === selectedTrack.trackId;
          return (
            <Pressable
              key={track.trackId}
              accessibilityRole="radio"
              accessibilityState={{ selected: isActive }}
              onPress={() => onTrackChange(track.trackId)}
              style={[styles.chip, isActive && styles.activeChip]}
            >
              <Text style={isActive ? styles.activeChipLabel : styles.chipLabel}>
                {getTrackName(track)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  sectionTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  card: {
    gap: fineSpacing[2],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  cardLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  trackName: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  trackSummary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  tempLabel: {
    ...textStyles.caption11Medium,
    color: colors.textMuted,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: fineSpacing[6],
  },
  chip: {
    paddingHorizontal: spacing[12],
    paddingVertical: fineSpacing[6],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  activeChip: {
    backgroundColor: colors.textAccent,
  },
  chipLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  activeChipLabel: {
    ...textStyles.caption12Bold,
    color: colors.textInverse,
  },
});
