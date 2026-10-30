import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export interface EmptyStateAction {
  label: string;
  onPress: () => void;
  /** primary: 남색 바탕, secondary: 흰 바탕·회색 테두리 */
  variant?: 'primary' | 'secondary';
}

interface EmptyStateProps {
  message: string;
  actions?: EmptyStateAction[];
}

/** 목록이 비었을 때의 안내 문구와 버튼(Figma 공고 목록 빈 화면 `355:240`). */
export function EmptyState({ message, actions = [] }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.message}>{message}</Text>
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
  container: {
    alignItems: 'center',
    gap: spacing[24],
    paddingTop: sizes.emptyStateTopInset,
  },
  message: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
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
