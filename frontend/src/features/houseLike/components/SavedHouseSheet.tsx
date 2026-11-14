import { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetModal } from '@/components/SheetModal';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { SAVED_HOUSE_MANAGE_ACTION } from '../savedHouseSheet';
import type { SavedHouseNextKind, SavedHouseNextStep } from '../savedHouseSheet';
import type { HouseLike } from '../types';
import { getHouseTitle } from '../worldCup';

/** 글자 버튼 누름(확정 메모 ⑩): 0.96배, 120ms */
const TEXT_BUTTON_PRESSED_SCALE = 0.96;
const TEXT_BUTTON_PRESS_DURATION = 120;

interface SavedHouseSheetProps {
  noticeTitle: string | null;
  house: HouseLike;
  /** 요약 셋째 줄. 「접수 마감 D-12」·「접수 시작 D-8」·「접수 마감」. 모르면 null */
  receiptText: string | null;
  /** 「다음에 할 일」 첫 줄. 접수 중인데 공급기관 주소가 없으면 null이라 둘째 줄만 둔다 */
  nextStep: SavedHouseNextStep | null;
  onNextStepPress: (kind: SavedHouseNextKind) => void;
  onApplicationsPress: () => void;
  /** 글자 버튼 「다른 공고 더 둘러보기」 */
  onBrowsePress: () => void;
  /** 막·뒤로 가기로 닫았을 때. 글자 버튼과 달리 화면을 옮기지 않는다 */
  onDismiss: () => void;
}

/**
 * 04-3 정하기 완료 시트(Figma 05-2 확정 `2368:5446`·`2399:2`·`2399:65`, 11/14).
 * 「신청할 주택으로 정했어요」 → 공고·주택·접수 글자(평면) → 구분선 → 「다음에 할 일」 두 줄 → 「다른 공고 더 둘러보기」.
 * 정보는 평면으로 두고 누를 수 있는 줄만 면으로 띄운다. 첫 줄은 접수 상태로 갈린다(`getSavedHouseNextStep`).
 * 화면을 옮기는 줄은 시트를 먼저 닫은 뒤 옮긴다.
 */
export function SavedHouseSheet({
  noticeTitle,
  house,
  receiptText,
  nextStep,
  onNextStepPress,
  onApplicationsPress,
  onBrowsePress,
  onDismiss,
}: SavedHouseSheetProps) {
  const insets = useSafeAreaInsets();
  const isReduceMotion = useReduceMotion();
  // 글자 버튼 누름: 0.96로 120ms(확정 메모 ⑩). 주 버튼과 같은 리듬이다
  const [browseScale] = useState(() => new Animated.Value(1));

  function animateBrowseScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(browseScale, {
      toValue,
      duration: TEXT_BUTTON_PRESS_DURATION,
      useNativeDriver: true,
    }).start();
  }

  // 시트가 닫힘 애니메이션을 시작할 때 onClose를 부르므로, 고른 줄은 상태가 아니라 ref로 넘긴다.
  // 아무것도 고르지 않고 막·뒤로 가기로 닫았으면 화면을 옮기지 않는다.
  const nextRef = useRef<'APPLICATIONS' | 'BROWSE' | SavedHouseNextKind | null>(null);

  function handleClose() {
    const next = nextRef.current;
    if (next === 'APPLICATIONS') {
      onApplicationsPress();
    } else if (next === 'BROWSE') {
      onBrowsePress();
    } else if (next) {
      onNextStepPress(next);
    } else {
      onDismiss();
    }
  }

  return (
    <SheetModal
      onClose={handleClose}
      backdropLabel="닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[16] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <Text style={styles.title}>신청할 주택으로 정했어요</Text>
          <View style={styles.summary}>
            {noticeTitle ? <Text style={styles.noticeTitle}>{noticeTitle}</Text> : null}
            <Text style={styles.houseTitle}>{getHouseTitle(house)}</Text>
            {receiptText ? <Text style={styles.receipt}>{receiptText}</Text> : null}
          </View>
          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>다음에 할 일</Text>
          <View style={styles.rows}>
            {nextStep ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  // 앱 밖으로 나가는 줄은 시트를 닫지 않고 바로 연다(돌아오면 시트가 그대로 있다).
                  if (nextStep.isExternal) {
                    onNextStepPress(nextStep.kind);
                    return;
                  }
                  nextRef.current = nextStep.kind;
                  close();
                }}
                style={({ pressed }) => [
                  styles.action,
                  styles.primaryAction,
                  pressed && styles.primaryActionPressed,
                ]}
              >
                <View style={styles.actionCopy}>
                  <Text style={[styles.actionTitle, styles.primaryText]}>{nextStep.title}</Text>
                  <Text style={[styles.actionCaption, styles.primaryCaption]}>
                    {nextStep.caption}
                  </Text>
                </View>
                <Text style={[styles.actionMark, styles.primaryText]}>
                  {nextStep.isExternal ? '↗' : '›'}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                nextRef.current = 'APPLICATIONS';
                close();
              }}
              style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
            >
              <View style={styles.actionCopy}>
                <Text style={styles.actionTitle}>{SAVED_HOUSE_MANAGE_ACTION.title}</Text>
                <Text style={styles.actionCaption}>{SAVED_HOUSE_MANAGE_ACTION.caption}</Text>
              </View>
              <Text style={styles.actionMark}>›</Text>
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              nextRef.current = 'BROWSE';
              close();
            }}
            onPressIn={() => animateBrowseScale(TEXT_BUTTON_PRESSED_SCALE)}
            onPressOut={() => animateBrowseScale(1)}
            style={styles.textButton}
          >
            <Animated.Text
              style={[styles.textButtonLabel, { transform: [{ scale: browseScale }] }]}
            >
              다른 공고 더 둘러보기
            </Animated.Text>
          </Pressable>
        </>
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  handle: {
    alignSelf: 'center',
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  title: {
    ...textStyles.title22Bold,
    marginTop: spacing[16],
    color: colors.textPrimary,
  },
  // 요약은 제목과 같은 왼쪽 선에 평면으로 둔다(11/14: 회색 면은 누를 수 있는 줄에만)
  summary: {
    gap: spacing[4],
    marginTop: spacing[16],
  },
  noticeTitle: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  houseTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  receipt: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    marginTop: spacing[16],
    backgroundColor: colors.divider,
  },
  sectionTitle: {
    ...textStyles.body14Bold,
    marginTop: spacing[16],
    color: colors.textPrimary,
  },
  rows: {
    gap: spacing[16],
    marginTop: spacing[8],
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    // 시안 모서리는 14지만 Foundations에 없는 값이라 12를 쓴다
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  primaryAction: {
    backgroundColor: colors.textAccent,
  },
  // 누르는 동안 바탕만 한 단계 어둡게(확정 메모 ⑪)
  actionPressed: {
    backgroundColor: colors.surfaceSelected,
  },
  primaryActionPressed: {
    backgroundColor: colors.actionPressed,
  },
  actionCopy: {
    flex: 1,
    gap: fineSpacing[2],
  },
  actionTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  actionCaption: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  actionMark: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  primaryText: {
    color: colors.textInverse,
  },
  primaryCaption: {
    color: colors.textInverse,
    opacity: 0.8,
  },
  textButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.likeTouch,
    marginTop: spacing[16],
  },
  textButtonLabel: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
});
