import type { ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getSaveBadge } from '../labels';
import type { AdditionalQuestion } from '../types';

interface QuestionSheetLayoutProps {
  question: AdditionalQuestion;
  eyebrow: string;
  /** 없으면 질문 제목. 목록의 추가·수정 화면은 제목이 다르다 */
  title?: string;
  errorMessage: string | null;
  primaryLabel: string;
  isPrimaryDisabled: boolean;
  isSaving: boolean;
  /** 시트 맨 아래 글자 버튼. 모름 링크나 삭제 */
  bottomAction?: { label: string; isDanger?: boolean; onPress: () => void } | null;
  onPrimaryPress: () => void;
  onClosePress: () => void;
  children: ReactNode;
}

/** 추가 질문 시트의 내용 틀(Figma `1245:5823`). 위에서부터 머리말·제목·이유·배지·입력·버튼 순서다. */
export function QuestionSheetLayout({
  question,
  eyebrow,
  title = question.title,
  errorMessage,
  primaryLabel,
  isPrimaryDisabled,
  isSaving,
  bottomAction,
  onPrimaryPress,
  onClosePress,
  children,
}: QuestionSheetLayoutProps) {
  const insets = useSafeAreaInsets();
  const { checkGuide } = question;
  const checkGuideUrl = checkGuide?.url ?? null;

  return (
    <View style={[styles.container, { paddingBottom: spacing[16] + insets.bottom }]}>
      <View style={styles.handle} />
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.title}>{title}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          hitSlop={spacing[8]}
          onPress={onClosePress}
          style={styles.closeButton}
        >
          <Icon name="x" size={24} color={colors.textSecondary} />
        </Pressable>
      </View>
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.reason}>{question.reason}</Text>
        {question.termHelp ? <Text style={styles.reason}>{question.termHelp}</Text> : null}
        <View style={styles.badge}>
          <Text style={styles.badgeLabel}>{getSaveBadge(question)}</Text>
        </View>
        {children}
        {checkGuide ? (
          <Pressable
            accessibilityRole={checkGuideUrl ? 'link' : undefined}
            disabled={!checkGuideUrl}
            onPress={() => checkGuideUrl && Linking.openURL(checkGuideUrl)}
          >
            <LinkLabel label={`어디서 확인하나요? ${checkGuide.text}`} style={styles.checkGuide} />
          </Pressable>
        ) : null}
        {errorMessage ? (
          <View accessibilityLiveRegion="polite" style={styles.error}>
            <Text style={styles.errorLabel}>{errorMessage}</Text>
          </View>
        ) : null}
      </ScrollView>
      <Button
        label={isSaving ? '저장 중…' : primaryLabel}
        size="medium"
        isDisabled={isPrimaryDisabled || isSaving}
        onPress={onPrimaryPress}
      />
      {bottomAction ? (
        <Pressable
          accessibilityRole="button"
          disabled={isSaving}
          hitSlop={spacing[8]}
          onPress={bottomAction.onPress}
        >
          <Text style={[styles.bottomAction, bottomAction.isDanger && styles.dangerAction]}>
            {bottomAction.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexShrink: 1,
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
  },
  handle: {
    alignSelf: 'center',
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[8],
    marginTop: spacing[8],
  },
  headerCopy: {
    flex: 1,
    gap: fineSpacing[2],
  },
  eyebrow: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.closeButton,
    height: sizes.closeButton,
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    gap: spacing[12],
    paddingBottom: spacing[4],
  },
  reason: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingVertical: fineSpacing[2],
    paddingHorizontal: spacing[12],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  badgeLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  checkGuide: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  error: {
    padding: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.toastBackground,
  },
  errorLabel: {
    ...textStyles.body14Bold,
    color: colors.surface,
  },
  bottomAction: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  dangerAction: {
    ...textStyles.body14Bold,
    color: colors.statusError,
    textDecorationLine: 'none',
  },
});
