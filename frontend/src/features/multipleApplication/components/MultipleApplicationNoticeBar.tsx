import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeBar } from '../cardBar';

interface MultipleApplicationNoticeBarProps {
  bar: NoticeBar;
  onPress: (bar: NoticeBar) => void;
}

/**
 * 신청 관리 진행 중 카드의 중복신청 안내 한 줄(Figma 08 세 탭 확정 `2579:3871`, -795).
 * 연한 붉은 바 + 빨간 삼각형. 줄 전체가 버튼이고 누르면 안내 시트를 연다.
 */
export function MultipleApplicationNoticeBar({ bar, onPress }: MultipleApplicationNoticeBarProps) {
  const message = bar.lines.join(' ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={message}
      accessibilityHint="자세한 안내 열기"
      onPress={() => onPress(bar)}
      style={styles.container}
    >
      <Image
        source={require('@/assets/icons/alert-triangle-filled.svg')}
        style={styles.alertIcon}
        accessible={false}
      />
      <View style={styles.texts}>
        {bar.lines.map((line) => (
          <Text key={line} style={styles.line}>
            {line}
          </Text>
        ))}
      </View>
      <Icon name="chevron-right" size={18} color={colors.iconInactive} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    padding: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.statusErrorBg,
  },
  alertIcon: {
    width: sizes.alertIcon,
    height: sizes.alertIcon,
  },
  texts: {
    flex: 1,
  },
  line: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
});
