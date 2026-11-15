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
 * 신청 관리 진행 중 카드의 중복신청 안내 한 줄(Figma 08 세 탭 확정 `2579:3871`·`2663:4706`, -795).
 * 앞으로 영향·지금 제한은 연한 붉은 바 + 빨간 삼각형, 상태 확인은 연한 남색 줄 + 남색 느낌표(첫 줄 굵게).
 * 줄 전체가 버튼이다.
 */
export function MultipleApplicationNoticeBar({ bar, onPress }: MultipleApplicationNoticeBarProps) {
  const isWarning = bar.tone === 'warning';
  const message = bar.lines.join(' ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={message}
      accessibilityHint={isWarning ? '자세한 안내 열기' : '진행 단계 바꾸기'}
      onPress={() => onPress(bar)}
      style={[styles.container, isWarning ? styles.warning : styles.check]}
    >
      {isWarning ? (
        <Image
          source={require('@/assets/icons/alert-triangle-filled.svg')}
          style={styles.alertIcon}
          accessible={false}
        />
      ) : (
        <Icon name="circle-alert" size={18} color={colors.textAccent} />
      )}
      <View style={styles.texts}>
        {bar.lines.map((line, index) => (
          <Text key={line} style={index < bar.boldLineCount ? styles.boldLine : styles.line}>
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
  },
  warning: {
    backgroundColor: colors.statusErrorBg,
  },
  check: {
    backgroundColor: colors.bgInfo,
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
  boldLine: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
});
