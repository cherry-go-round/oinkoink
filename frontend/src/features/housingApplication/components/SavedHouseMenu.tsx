import { useState } from 'react';
import { Animated, Modal, Platform, Pressable, StatusBar, StyleSheet, Text } from 'react-native';

import type { MenuAnchor } from '@/components/ProgressEditMenu';
import { usePopoverMotion } from '@/hooks/usePopoverMotion';
import { colors, moreMenuShadow } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// ProgressEditMenu와 같은 이유: Android에서 measureInWindow와 Modal의 위쪽 기준이 상태 표시줄만큼 다르다.
const ANDROID_WINDOW_OFFSET = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;
const MENU_PADDING = fineSpacing[6];

export type SavedHouseMenuAction = 'NOTICE' | 'HOUSE' | 'CHANGE' | 'REMOVE';

const ITEMS: { action: SavedHouseMenuAction; label: string }[] = [
  { action: 'NOTICE', label: '공고 보기' },
  { action: 'HOUSE', label: '주택 상세 보기' },
  { action: 'CHANGE', label: '신청할 주택 변경' },
  { action: 'REMOVE', label: '목록에서 삭제' },
];

interface SavedHouseMenuProps {
  anchor: MenuAnchor;
  onSelect: (action: SavedHouseMenuAction) => void;
  onClose: () => void;
}

/**
 * 신청 전 카드 ⋮ 메뉴(Figma 08 세 탭 확정 `2524:3126`, -795). ⋮ 바로 아래에 오른쪽 끝을 맞춰 뜨고,
 * 아래 공간이 모자라면 위로 뜬다. 뒤를 어둡게 하지 않고 바깥을 누르면 닫힌다.
 */
export function SavedHouseMenu({ anchor, onSelect, onClose }: SavedHouseMenuProps) {
  const [screenHeight, setScreenHeight] = useState<number | null>(null);
  const motion = usePopoverMotion();
  const menuHeight = MENU_PADDING * 2 + ITEMS.length * sizes.moreMenuRowHeight;
  const anchorTop = anchor.y + ANDROID_WINDOW_OFFSET;
  const belowTop = anchorTop + anchor.height + spacing[4];
  const isBelow = screenHeight === null || belowTop + menuHeight <= screenHeight;
  const top = isBelow ? belowTop : anchorTop - menuHeight - spacing[4];
  const left = Math.max(spacing[8], anchor.x + anchor.width - sizes.moreMenuWidth);
  // 닫기·고르기는 120ms 페이드 아웃 뒤에 한다(Figma 08 세 탭 확정 주석 ②).
  const close = () => motion.closeThen(onClose);

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <Pressable
        accessibilityLabel="메뉴 닫기"
        style={StyleSheet.absoluteFill}
        onLayout={(event) => setScreenHeight(event.nativeEvent.layout.height)}
        onPress={close}
      />
      {screenHeight !== null && (
        // ⋮에 붙은 모서리(아래로 뜨면 위 오른쪽, 위로 뜨면 아래 오른쪽)에서 커진다.
        <Animated.View
          accessibilityRole="menu"
          style={[
            styles.menu,
            { top, left, transformOrigin: isBelow ? 'top right' : 'bottom right' },
            motion.style,
          ]}
        >
          {ITEMS.map((item) => (
            <Pressable
              key={item.action}
              accessibilityRole="menuitem"
              onPress={() => motion.closeThen(() => onSelect(item.action))}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <Text style={item.action === 'REMOVE' ? styles.removeLabel : styles.label}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </Animated.View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: sizes.moreMenuWidth,
    padding: MENU_PADDING,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
    boxShadow: moreMenuShadow,
  },
  row: {
    justifyContent: 'center',
    height: sizes.moreMenuRowHeight,
    paddingLeft: fineSpacing[14],
    borderRadius: radius[10],
  },
  rowPressed: {
    backgroundColor: colors.bgSubtle,
  },
  label: {
    ...textStyles.body16Medium,
    color: colors.textPrimary,
  },
  removeLabel: {
    ...textStyles.body16Medium,
    color: colors.statusError,
  },
});
