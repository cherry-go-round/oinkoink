import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface TrackCardProps {
  trackName: string;
  summary: string;
  /** 떨어지면 함께 신청되는 경로 안내. 없으면 null */
  autoTransferText: string | null;
  onChangePress: () => void;
}

/** 「내 분석」 맨 위 신청 유형 카드(Figma `760:1116` 신청 유형). */
export function TrackCard({ trackName, summary, autoTransferText, onChangePress }: TrackCardProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>신청 유형</Text>
      <View style={styles.card}>
        <View style={styles.copy}>
          <Text style={styles.trackName}>{trackName}</Text>
          <Text style={styles.summary}>{summary}</Text>
          {autoTransferText ? <Text style={styles.transfer}>{autoTransferText}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="신청 유형 바꾸기"
          onPress={onChangePress}
          style={styles.changeButton}
        >
          <Text style={styles.changeLabel}>변경</Text>
        </Pressable>
      </View>
      <Text style={styles.hint}>유형을 바꾸면 아래 선정 과정 결과도 함께 바뀌어요.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  // 아래 「선정 과정」 제목과 같은 크기.
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  copy: {
    flex: 1,
    gap: fineSpacing[2],
  },
  trackName: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  summary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  transfer: {
    ...textStyles.caption12Regular,
    marginTop: fineSpacing[2],
    color: colors.textMuted,
  },
  changeButton: {
    paddingHorizontal: fineSpacing[14],
    paddingVertical: spacing[8],
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  changeLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  hint: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
