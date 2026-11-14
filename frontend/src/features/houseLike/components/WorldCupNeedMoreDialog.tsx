import { useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Tossface } from '@/components/Tossface';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { DECIDE_HOUSE_LABEL, getWorldCupNeedMoreCopy } from '../likeEntry';
import type { HouseLike } from '../types';
import { getHouseName, getHouseSummaryLine } from '../worldCup';

/** 🏆 크기(Figma 05-2 확정 `2311:21057`) */
const TROPHY_SIZE = 48;

/** 글자 버튼 누름(확정 메모 ⑩): 0.96배, 120ms */
const TEXT_BUTTON_PRESSED_SCALE = 0.96;
const TEXT_BUTTON_PRESS_DURATION = 120;

interface WorldCupNeedMoreDialogProps {
  /** 찜 개수. 0 또는 1 */
  likeCount: number;
  /** 찜 1개일 때 그 주택. 0개면 null */
  likedHouse: HouseLike | null;
  /**
   * 「이 주택으로 정하기」 글자 버튼. 찜 1개이고 신청 기록이 없는 공고에서만 준다.
   * 없으면 버튼을 두지 않는다(비교하러 들어온 사람을 막지 않되, 입구를 억지로 만들지도 않는다)
   */
  onDecidePress: (() => void) | null;
  /** F4를 부르는 중. 두 번 눌리지 않게 막는다 */
  isDeciding: boolean;
  onClose: () => void;
}

/**
 * 찜이 2개 미만일 때 월드컵 띠를 누르면 뜨는 가운데 팝업(Figma 05-2 확정 `2311:20926`·`2368:5199`, -769).
 * 🏆 · 제목 · 설명 · (찜 1개면) 찜한 주택 한 줄 · 버튼. 버튼·뒤 화면을 누르면 닫혀 주택 탭에 그대로 있는다.
 * 찜 1개에는 주 버튼 아래 글자 버튼 「이 주택으로 정하기」를 둔다(11/14, 사이 8).
 */
export function WorldCupNeedMoreDialog({
  likeCount,
  likedHouse,
  onDecidePress,
  isDeciding,
  onClose,
}: WorldCupNeedMoreDialogProps) {
  const copy = getWorldCupNeedMoreCopy(likeCount);
  const isReduceMotion = useReduceMotion();
  const [decideScale] = useState(() => new Animated.Value(1));

  function animateDecideScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(decideScale, {
      toValue,
      duration: TEXT_BUTTON_PRESS_DURATION,
      useNativeDriver: true,
    }).start();
  }

  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="닫기" style={styles.overlay} onPress={onClose} />
      <View style={styles.centered} pointerEvents="box-none">
        <View style={styles.dialog} accessibilityViewIsModal>
          <View style={styles.trophy}>
            <Tossface name="trophy" size={TROPHY_SIZE} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>{copy.title}</Text>
            <Text style={styles.description}>{copy.description}</Text>
          </View>
          {likedHouse ? (
            <View style={styles.house}>
              <Text style={styles.houseName} numberOfLines={1}>
                {getHouseName(likedHouse)}
              </Text>
              <Text style={styles.houseMeta} numberOfLines={1}>
                {getHouseSummaryLine(likedHouse)}
              </Text>
            </View>
          ) : null}
          <View style={styles.actions}>
            <Button label={copy.buttonLabel} onPress={onClose} />
            {onDecidePress ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: isDeciding }}
                disabled={isDeciding}
                hitSlop={spacing[12]}
                onPress={onDecidePress}
                onPressIn={() => animateDecideScale(TEXT_BUTTON_PRESSED_SCALE)}
                onPressOut={() => animateDecideScale(1)}
              >
                <Animated.Text
                  style={[styles.decideLabel, { transform: [{ scale: decideScale }] }]}
                >
                  {DECIDE_HOUSE_LABEL}
                </Animated.Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[32],
  },
  // 위 28 · 좌우 아래 20, 모서리 24, 사이 16
  dialog: {
    alignSelf: 'stretch',
    gap: spacing[16],
    paddingTop: fineSpacing[14] * 2,
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[20],
    borderRadius: radius[24],
    backgroundColor: colors.surface,
  },
  trophy: {
    alignItems: 'center',
  },
  copy: {
    gap: fineSpacing[6],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  house: {
    gap: fineSpacing[2],
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  houseName: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  houseMeta: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  // 주 버튼과 글자 버튼 사이 8(시안 `2396:2`)
  actions: {
    gap: spacing[8],
  },
  decideLabel: {
    ...textStyles.body14Regular,
    color: colors.textAccent,
    textAlign: 'center',
  },
});
