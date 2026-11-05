import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface StickyTrackBarProps {
  trackName: string;
  /** '예상 1순위'처럼 짧은 결과. 없으면 이름만 */
  shortResult: string | null;
  onChangePress: () => void;
}

/** 신청 유형 카드가 화면 위로 지나가면 탭 아래에 고정되는 바(Figma `790:1182`). */
export function StickyTrackBar({ trackName, shortResult, onChangePress }: StickyTrackBarProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.trackName} numberOfLines={1}>
        {trackName}
        {shortResult ? <Text style={styles.result}>{`  ${shortResult}`}</Text> : null}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="신청 유형 바꾸기"
        onPress={onChangePress}
        style={styles.changeButton}
      >
        <Text style={styles.changeLabel}>변경</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[20],
    backgroundColor: colors.bgSubtle,
  },
  trackName: {
    ...textStyles.body14Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  result: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  changeButton: {
    paddingHorizontal: fineSpacing[14],
    paddingVertical: fineSpacing[6],
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  changeLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
