import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import { getNoticeBarText, type NoticeBar } from '../cardBar';

interface MultipleApplicationNoticeBarProps {
  bar: NoticeBar;
  /** 카드 기록의 진행 단계. 예비입주자·당첨 상태 문장을 가른다 */
  status?: HousingApplicationStatus;
  /** 줄 글자를 바깥에서 정할 때(공고 상세 내 분석, -846). 없으면 카드 문장 */
  message?: string;
  onPress: (bar: NoticeBar) => void;
}

/**
 * 중복신청 안내 한 줄(Figma 08 `2680:4750` 카드 안내 바, -795). 신청 관리 진행 중 카드와 공고 상세 내 분석(-846)이 같이 쓴다.
 * 연한 붉은 바 + 빨간 삼각형. 줄 전체가 버튼이고 누르면 안내 시트를 연다.
 */
export function MultipleApplicationNoticeBar({
  bar,
  status,
  message: givenMessage,
  onPress,
}: MultipleApplicationNoticeBarProps) {
  const message = givenMessage ?? getNoticeBarText(bar.notice, status);
  if (!message) {
    return null;
  }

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
      <Text style={styles.line}>{message}</Text>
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
  line: {
    ...textStyles.body14Medium,
    flex: 1,
    color: colors.textPrimary,
  },
});
