import { Pressable, StyleSheet, Text, View } from 'react-native';

import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { Button } from './Button';

export interface EmptyStateAction {
  label: string;
  onPress: () => void;
  /** primary: 남색 바탕, secondary: 흰 바탕·회색 테두리 */
  variant?: 'primary' | 'secondary';
}

interface EmptyStateProps {
  message: string;
  /** 제목 아래 회색 설명 한 줄 */
  description?: string;
  actions?: EmptyStateAction[];
  /**
   * screen: 목록·상세 내용 자리(위 여백 큼), inline: 탭 안,
   * card: 홈 내 공고처럼 카드 자리에 놓는 흰 카드 + 카드 너비 보조 버튼(Figma E4),
   * center: 남은 자리를 채우고 회색 문구 한 줄만 가운데에 둔다(Figma 공고 목록 11/12 빈 화면). 설명·버튼은 그리지 않는다,
   * middle: screen과 같은 모양을 남은 자리 가운데(56 위)에 둔다(Figma 신청 관리 세 탭 빈 화면 `2478:3118`, -795)
   */
  size?: 'screen' | 'inline' | 'card' | 'center' | 'middle';
}

/**
 * 목록이 비었거나 불러오지 못했을 때의 안내 문구와 버튼.
 * Figma 공고 목록 빈 화면(`355:240`)·공통 오류·빈 화면(COM-04, `869:1273`).
 */
export function EmptyState({
  message,
  description,
  actions = [],
  size = 'screen',
}: EmptyStateProps) {
  if (size === 'center') {
    return (
      <View style={styles.center}>
        <Text style={styles.centerMessage}>{message}</Text>
      </View>
    );
  }

  if (size === 'card') {
    return (
      <View style={styles.card}>
        <View style={styles.texts}>
          <Text style={styles.message}>{message}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
        </View>
        {actions.map((action) => (
          <Button
            key={action.label}
            label={action.label}
            onPress={action.onPress}
            size="small"
            variant="light"
          />
        ))}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        size === 'inline' && styles.inlineContainer,
        size === 'middle' && styles.middleContainer,
      ]}
    >
      <View style={styles.texts}>
        <Text style={styles.message}>{message}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      {actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map((action) => {
            const isSecondary = action.variant === 'secondary';
            return (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                onPress={action.onPress}
                style={[styles.action, isSecondary && styles.secondaryAction]}
              >
                <Text style={[styles.actionLabel, isSecondary && styles.secondaryActionLabel]}>
                  {action.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // 홈 확정 E4: 흰 카드(모서리 20, 여백 20, 홈 카드 그림자), 글자 가운데, 버튼은 카드 너비
  card: {
    alignSelf: 'stretch',
    gap: spacing[12],
    padding: spacing[20],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  // 공고 목록 빈 화면(Figma `2057:1108`): 남은 목록 자리 가운데에서 56 위
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: sizes.emptyStateCenterOffset,
  },
  centerMessage: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  container: {
    alignItems: 'center',
    gap: spacing[24],
    paddingTop: sizes.emptyStateTopInset,
  },
  inlineContainer: {
    // container의 paddingTop이 paddingVertical보다 우선하므로 위·아래를 따로 준다.
    paddingTop: spacing[40],
    paddingBottom: spacing[40],
  },
  middleContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: 0,
    paddingBottom: sizes.emptyStateCenterOffset,
  },
  texts: {
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  message: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  actions: {
    alignItems: 'center',
    gap: spacing[8],
  },
  action: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.emptyActionWidth,
    height: sizes.buttonMedium,
    borderRadius: radius.full,
    backgroundColor: colors.textAccent,
  },
  secondaryAction: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actionLabel: {
    ...textStyles.body14Bold,
    color: colors.textInverse,
  },
  secondaryActionLabel: {
    color: colors.textPrimary,
  },
});
