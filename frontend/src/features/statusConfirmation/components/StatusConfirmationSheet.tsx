import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ConfirmationAnswer, ConfirmationQuestion } from '../questions';
import type { StatusConfirmationHide } from '../types';

interface StatusConfirmationSheetProps {
  questions: ConfirmationQuestion[];
  /** 상태(B4)·제출(B5)로 저장하는 답을 저장한다. 실패하면 reject */
  onSaveAnswer: (question: ConfirmationQuestion, answer: ConfirmationAnswer) => Promise<void>;
  /** 이 건을 오늘 하루·계속 숨긴다(B19). 실패하면 reject */
  onHide: (question: ConfirmationQuestion, hide: StatusConfirmationHide) => Promise<void>;
  /** 시트가 닫힌 뒤 부른다. 「다른 상태로 바꿀게요」를 골랐으면 그 신청 id를 넘긴다 */
  onClose: (applicationIdToOpen: string | null) => void;
}

/**
 * 07-5 지난 일정 결과 확인 시트(Figma 07 `PRE-04·APP 07-5 지난 일정 결과 확인 · 확정`).
 * 여러 건이면 한 건씩 차례로 묻는다. 답하거나 숨기거나 「아직 몰라요」를 고르면 다음 건으로 넘어간다.
 * ×·뒤 막으로 닫으면 저장하지 않는다(다음 앱 진입 때 다시 묻는다).
 */
export function StatusConfirmationSheet({
  questions,
  onSaveAnswer,
  onHide,
  onClose,
}: StatusConfirmationSheetProps) {
  const insets = useSafeAreaInsets();
  // 열려 있는 동안 목록이 바뀌어 순서가 흔들리지 않게 처음 받은 목록을 쓴다.
  const [list] = useState(questions);
  const [index, setIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const applicationToOpen = useRef<string | null>(null);
  const question = list[index];

  return (
    <SheetModal
      backdropLabel="결과 확인 닫기"
      onClose={() => onClose(applicationToOpen.current)}
      sheetStyle={[styles.sheet, { paddingBottom: insets.bottom + spacing[24] }]}
    >
      {(close) => {
        function goNext() {
          setErrorMessage(null);
          if (index + 1 < list.length) {
            setIndex(index + 1);
          } else {
            close();
          }
        }

        async function run(action: () => Promise<void>) {
          setIsSaving(true);
          setErrorMessage(null);
          try {
            await action();
            goNext();
          } catch {
            setErrorMessage('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
          } finally {
            setIsSaving(false);
          }
        }

        function handleAnswerPress(answer: ConfirmationAnswer) {
          if (answer.option.save === 'NONE') {
            goNext();
          } else if (answer.option.save === 'STATUS_SHEET') {
            applicationToOpen.current = question.item.applicationId;
            close();
          } else {
            run(() => onSaveAnswer(question, answer));
          }
        }

        return (
          <>
            <View style={styles.handleRow}>
              <View style={styles.handle} />
            </View>
            <View style={styles.header}>
              <Text style={styles.step}>{`확인할 것 ${index + 1}/${list.length}`}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="닫기"
                hitSlop={spacing[12]}
                onPress={close}
              >
                <Text style={styles.close}>×</Text>
              </Pressable>
            </View>
            <View style={styles.info}>
              <Text style={styles.notice}>{question.item.title}</Text>
              <View style={styles.scheduleChip}>
                <Text style={styles.schedule}>{question.scheduleText}</Text>
              </View>
            </View>
            <View style={styles.question}>
              <Text style={styles.title}>{question.title}</Text>
              <Text style={styles.description}>{question.description}</Text>
            </View>
            <View style={styles.answers}>
              {question.answers.map((answer) => (
                <Pressable
                  key={answer.option.answer}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isSaving }}
                  disabled={isSaving}
                  onPress={() => handleAnswerPress(answer)}
                  style={({ pressed }) => [styles.answer, pressed && styles.answerPressed]}
                >
                  <Text style={styles.answerLabel}>{answer.label}</Text>
                </Pressable>
              ))}
              {question.laterAnswer ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={isSaving}
                  onPress={() => handleAnswerPress(question.laterAnswer as ConfirmationAnswer)}
                  style={styles.later}
                >
                  <Text style={styles.laterLabel}>{question.laterAnswer.label}</Text>
                </Pressable>
              ) : null}
            </View>
            {errorMessage ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {errorMessage}
              </Text>
            ) : null}
            <View style={styles.footer}>
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                hitSlop={spacing[8]}
                onPress={() => run(() => onHide(question, 'TODAY'))}
              >
                <Text style={styles.footerLabel}>오늘 하루 보지 않기</Text>
              </Pressable>
              <View style={styles.footerDivider} />
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                hitSlop={spacing[8]}
                onPress={() => run(() => onHide(question, 'PERMANENT'))}
              >
                <Text style={styles.footerLabel}>다시 보지 않기</Text>
              </Pressable>
            </View>
          </>
        );
      }}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: fineSpacing[10],
    paddingHorizontal: spacing[24],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  handleRow: {
    alignItems: 'center',
    paddingBottom: fineSpacing[14],
  },
  handle: {
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  step: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  close: {
    ...textStyles.symbol22Regular,
    color: colors.textSecondary,
  },
  info: {
    alignItems: 'flex-start',
    gap: spacing[8],
    paddingTop: spacing[12],
  },
  notice: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  scheduleChip: {
    paddingVertical: spacing[4],
    paddingHorizontal: fineSpacing[10],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  schedule: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  question: {
    gap: fineSpacing[6],
    paddingTop: spacing[16],
    paddingBottom: spacing[20],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  answers: {
    gap: spacing[8],
  },
  answer: {
    alignItems: 'center',
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
    backgroundColor: colors.surface,
  },
  answerPressed: {
    backgroundColor: colors.bgSubtle,
  },
  answerLabel: {
    ...textStyles.button16Bold,
    color: colors.textPrimary,
  },
  later: {
    alignItems: 'center',
    paddingVertical: spacing[12],
  },
  laterLabel: {
    ...textStyles.body16Medium,
    color: colors.textSecondary,
  },
  error: {
    ...textStyles.caption12Medium,
    paddingTop: spacing[4],
    color: colors.statusError,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[12],
    paddingTop: spacing[12],
  },
  footerLabel: {
    ...textStyles.caption12Medium,
    color: colors.textMuted,
  },
  footerDivider: {
    width: 1,
    height: spacing[12],
    backgroundColor: colors.border,
  },
});
