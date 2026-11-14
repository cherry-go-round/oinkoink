import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Toast } from '@/components/Toast';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ConfirmationAnswer, ConfirmationQuestion } from '../questions';
import type { StatusConfirmationHide } from '../types';

// 모션 시간(Figma 08 「메모 · 07-5 팝업 모션」)
const DIM_IN_MS = 140;
const POPUP_IN_MS = 200;
const CLOSE_MS = 140;
/** 질문 전환: 지금 내용이 나가는 시간과 다음 내용이 들어오는 시간. 합 180ms(11/14 결정) */
const SWITCH_HALF_MS = 90;
const SWITCH_SHIFT = 14;
const POPUP_START_SCALE = 0.97;
const POPUP_END_SCALE = 0.98;

const SAVE_ERROR_MESSAGE = '저장하지 못했어요. 다시 눌러 주세요';

/** 팝업이 닫힐 때 넘기는 결과. */
export interface StatusConfirmationCloseResult {
  /** 하나라도 저장(B4·B5)했는지. 저장했으면 홈에서 토스트를 띄운다 */
  hasSaved: boolean;
  /** 「제출하지 않았어요」·「계약하지 않았어요」(STATUS_SHEET)를 골랐으면 그 신청 id */
  applicationIdToOpen: string | null;
}

interface StatusConfirmationPopupProps {
  questions: ConfirmationQuestion[];
  /** 상태(B4)·제출(B5)로 저장하는 답을 저장한다. 실패하면 reject */
  onSaveAnswer: (question: ConfirmationQuestion, answer: ConfirmationAnswer) => Promise<void>;
  /** 이 건을 오늘 하루·계속 숨긴다(B19). 실패하면 reject */
  onHide: (question: ConfirmationQuestion, hide: StatusConfirmationHide) => Promise<void>;
  /** 닫힘 애니메이션이 끝난 뒤 부른다 */
  onClose: (result: StatusConfirmationCloseResult) => void;
}

/**
 * 07-5 지난 일정 결과 확인 가운데 팝업(Figma 08 `PRE-04·APP 07-5 … · 확정 (11/14 새 버전 · 가운데 팝업)`).
 * 여러 건이면 같은 팝업 안에서 내용만 바꿔 한 건씩 묻는다. 답하거나 숨기면 다음 건으로 넘어간다.
 * ×가 없고 배경을 눌러도 닫히지 않는다. 안드로이드 뒤로 가기는 저장 없이 남은 건까지 닫는다.
 */
export function StatusConfirmationPopup({
  questions,
  onSaveAnswer,
  onHide,
  onClose,
}: StatusConfirmationPopupProps) {
  const insets = useSafeAreaInsets();
  const isReduceMotion = useReduceMotion();
  // 열려 있는 동안 목록이 바뀌어 순서가 흔들리지 않게 처음 받은 목록을 쓴다.
  const [list] = useState(questions);
  const [index, setIndex] = useState(0);
  /** 누른 답의 B18 코드. 저장이 끝날 때까지 그 답만 남색, 나머지는 비활성 */
  const [pressedAnswer, setPressedAnswer] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const hasSaved = useRef(false);
  const isClosing = useRef(false);

  const [dimOpacity] = useState(() => new Animated.Value(0));
  const [popupOpacity] = useState(() => new Animated.Value(0));
  const [popupScale] = useState(() => new Animated.Value(POPUP_START_SCALE));
  const [contentOpacity] = useState(() => new Animated.Value(1));
  const [contentShift] = useState(() => new Animated.Value(0));
  const [contentHeight] = useState(() => new Animated.Value(0));
  const measuredHeight = useRef<number | null>(null);
  /** 내용 높이를 한 번 잰 뒤부터 팝업 높이를 contentHeight로 맞춘다 */
  const [hasMeasured, setHasMeasured] = useState(false);

  const question = list[index];

  useEffect(() => {
    Animated.parallel([
      Animated.timing(dimOpacity, {
        toValue: 1,
        duration: DIM_IN_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(popupOpacity, {
        toValue: 1,
        duration: POPUP_IN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(popupScale, {
        toValue: 1,
        duration: isReduceMotion ? 0 : POPUP_IN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
    // 처음 한 번만 등장한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(
    (applicationIdToOpen: string | null) => {
      if (isClosing.current) {
        return;
      }
      isClosing.current = true;
      Animated.parallel([
        Animated.timing(dimOpacity, {
          toValue: 0,
          duration: CLOSE_MS,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(popupOpacity, {
          toValue: 0,
          duration: CLOSE_MS,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(popupScale, {
          toValue: isReduceMotion ? 1 : POPUP_END_SCALE,
          duration: CLOSE_MS,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => onClose({ hasSaved: hasSaved.current, applicationIdToOpen }));
    },
    [dimOpacity, isReduceMotion, onClose, popupOpacity, popupScale],
  );

  /** 다음 건으로 바꾼다. 마지막 건이면 닫는다. */
  function goNext() {
    setErrorMessage(null);
    if (index + 1 >= list.length) {
      close(null);
      return;
    }
    const shift = isReduceMotion ? 0 : SWITCH_SHIFT;
    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 0,
        duration: SWITCH_HALF_MS,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(contentShift, {
        toValue: -shift,
        duration: SWITCH_HALF_MS,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      contentShift.setValue(shift);
      setPressedAnswer(null);
      setIndex(index + 1);
      Animated.parallel([
        Animated.timing(contentOpacity, {
          toValue: 1,
          duration: SWITCH_HALF_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(contentShift, {
          toValue: 0,
          duration: SWITCH_HALF_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    });
  }

  /** 저장·숨김을 실행한다. 성공하면 다음 건, 실패하면 버튼을 되돌리고 토스트. */
  async function runAction(action: () => Promise<void>, isSave: boolean) {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await action();
      if (isSave) {
        hasSaved.current = true;
      }
      goNext();
    } catch {
      setPressedAnswer(null);
      setErrorMessage(SAVE_ERROR_MESSAGE);
    } finally {
      setIsBusy(false);
    }
  }

  function handleAnswerPress(answer: ConfirmationAnswer) {
    if (isBusy || isClosing.current) {
      return;
    }
    if (answer.option.save === 'STATUS_SHEET') {
      close(question.item.applicationId);
      return;
    }
    setPressedAnswer(answer.option.answer);
    runAction(() => onSaveAnswer(question, answer), true);
  }

  function handleHidePress(hide: StatusConfirmationHide) {
    if (isBusy || isClosing.current) {
      return;
    }
    runAction(() => onHide(question, hide), false);
  }

  function handleBackPress() {
    if (isBusy) {
      return;
    }
    close(null);
  }

  /** 내용 높이가 바뀌면 팝업 높이를 부드럽게 맞춘다. 처음 잰 높이는 바로 쓴다. */
  function handleContentLayout(event: LayoutChangeEvent) {
    const height = event.nativeEvent.layout.height;
    if (measuredHeight.current === height) {
      return;
    }
    const isFirst = measuredHeight.current === null;
    measuredHeight.current = height;
    if (isFirst || isReduceMotion) {
      contentHeight.setValue(height);
      setHasMeasured(true);
      return;
    }
    Animated.timing(contentHeight, {
      toValue: height,
      duration: SWITCH_HALF_MS * 2,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }

  const hideErrorMessage = useCallback(() => setErrorMessage(null), []);

  return (
    <Modal transparent animationType="none" statusBarTranslucent onRequestClose={handleBackPress}>
      {/* 배경은 눌러도 닫히지 않는다(11/14 확정). */}
      <Animated.View style={[styles.dim, { opacity: dimOpacity }]} />
      <View style={styles.centered} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          style={[styles.popup, { opacity: popupOpacity, transform: [{ scale: popupScale }] }]}
        >
          <Animated.View style={[styles.contentFrame, { height: hasMeasured ? contentHeight : 0 }]}>
            <Animated.View
              onLayout={handleContentLayout}
              style={[
                styles.content,
                { opacity: contentOpacity, transform: [{ translateX: contentShift }] },
              ]}
            >
              {list.length > 1 ? (
                <Text style={styles.progress}>{`${index + 1}/${list.length}`}</Text>
              ) : null}
              <Text style={styles.title} accessibilityRole="header">
                {question.title}
              </Text>
              <View style={styles.info}>
                <Text style={styles.notice}>{question.item.title}</Text>
                <Text style={styles.schedule}>{question.scheduleText}</Text>
              </View>
              <View style={styles.answers}>
                {question.answers.map((answer) => {
                  const isPressed = pressedAnswer === answer.option.answer;
                  return (
                    <Button
                      key={answer.option.answer}
                      label={answer.label}
                      size="medium"
                      variant={isPressed ? 'dark' : 'light'}
                      isDisabled={pressedAnswer !== null && !isPressed}
                      onPress={() => handleAnswerPress(answer)}
                    />
                  );
                })}
              </View>
              <View style={[styles.footer, isBusy && styles.footerBusy]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isBusy }}
                  disabled={isBusy}
                  hitSlop={spacing[8]}
                  onPress={() => handleHidePress('TODAY')}
                >
                  <Text style={styles.footerLabel}>오늘은 그만 보기</Text>
                </Pressable>
                <View style={styles.footerDivider} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isBusy }}
                  disabled={isBusy}
                  hitSlop={spacing[8]}
                  onPress={() => handleHidePress('PERMANENT')}
                >
                  <Text style={styles.footerLabel}>이 일정은 다시 묻지 않기</Text>
                </Pressable>
              </View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </View>
      {errorMessage ? (
        <Toast
          message={errorMessage}
          bottomOffset={insets.bottom + spacing[24]}
          onHide={hideErrorMessage}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.popupDim,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: sizes.popupSideInset,
  },
  popup: {
    paddingTop: spacing[28],
    paddingBottom: spacing[20],
    paddingHorizontal: spacing[24],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
  },
  contentFrame: {
    overflow: 'hidden',
  },
  content: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  progress: {
    ...textStyles.body14Medium,
    paddingBottom: spacing[4],
    color: colors.textSecondary,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  info: {
    gap: fineSpacing[2],
    paddingTop: spacing[8],
    paddingBottom: spacing[24],
  },
  notice: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  schedule: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  answers: {
    gap: spacing[8],
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[12],
    paddingTop: spacing[16],
  },
  footerBusy: {
    opacity: 0.4,
  },
  footerLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  footerDivider: {
    width: 1,
    height: fineSpacing[10],
    backgroundColor: colors.border,
  },
});
