import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface StepLayoutProps {
  title: string;
  description?: string;
  buttonLabel: string;
  isButtonDisabled?: boolean;
  onButtonPress: () => void;
  /** 하단 버튼 바로 위 안내. 등록 실패 문구에 쓴다 */
  errorMessage?: string | null;
  children: ReactNode;
}

/** 등록 단계 공통 틀(Figma 07-3). 제목·설명, 스크롤 본문, 하단 고정 버튼. */
export function StepLayout({
  title,
  description,
  buttonLabel,
  isButtonDisabled = false,
  onButtonPress,
  errorMessage,
  children,
}: StepLayoutProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heading}>
          <Text style={styles.title}>{title}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
        </View>
        {children}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: spacing[16] + insets.bottom }]}>
        {errorMessage ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {errorMessage}
          </Text>
        ) : null}
        <Button label={buttonLabel} isDisabled={isButtonDisabled} onPress={onButtonPress} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  body: {
    gap: spacing[12],
    paddingHorizontal: spacing[20],
    paddingTop: spacing[16],
    paddingBottom: spacing[24],
  },
  heading: {
    gap: spacing[8],
    marginBottom: spacing[4],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing[8],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[16],
    borderTopWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  error: {
    ...textStyles.caption12Regular,
    color: colors.statusError,
    textAlign: 'center',
  },
});
