import { useState } from 'react';
import { Modal, Platform, Pressable, StatusBar, StyleSheet, View } from 'react-native';

import { ChoiceRow } from '@/components/ChoiceRow';
import { colors, popoverShadow } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';

import type { ProgressEndKey, ProgressOption } from '../types';

/** 진행 단계 수정 버튼의 화면 위치. measureInWindow 결과. */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

const END_OPTIONS: { key: ProgressEndKey; label: string }[] = [
  { key: 'notSelected', label: '미선정' },
  { key: 'canceled', label: '취소·포기' },
];

// Android에서는 measureInWindow가 상태 표시줄 아래를 0으로 재고, statusBarTranslucent Modal은
// 화면 맨 위를 0으로 그린다. 그 차이(에뮬레이터 Pixel 8 기준 약 50dp)만큼 내려 준다.
const ANDROID_WINDOW_OFFSET = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;

interface ProgressEditMenuProps {
  anchor: MenuAnchor;
  options: ProgressOption[];
  selectedKey: string;
  onSelect: (key: string) => void;
  onClose: () => void;
}

/**
 * 진행 단계 수정 팝오버(Figma `325:92` 등). 버튼 아래 오른쪽 끝에 맞춰 뜨고,
 * 아래 공간이 모자라면 버튼 위로 뜬다. 바깥을 누르면 닫힌다.
 */
export function ProgressEditMenu({
  anchor,
  options,
  selectedKey,
  onSelect,
  onClose,
}: ProgressEditMenuProps) {
  const [screenHeight, setScreenHeight] = useState<number | null>(null);

  const rowCount = options.length + END_OPTIONS.length;
  const menuHeight = spacing[8] * 2 + rowCount * sizes.choiceRowCompactHeight + 1;
  const anchorTop = anchor.y + ANDROID_WINDOW_OFFSET;
  const belowTop = anchorTop + anchor.height + spacing[4];
  const top =
    screenHeight === null || belowTop + menuHeight <= screenHeight
      ? belowTop
      : anchorTop - menuHeight - spacing[4];
  const left = Math.max(spacing[8], anchor.x + anchor.width - sizes.popoverWidth);

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable
        accessibilityLabel="진행 단계 수정 닫기"
        style={StyleSheet.absoluteFill}
        onLayout={(event) => setScreenHeight(event.nativeEvent.layout.height)}
        onPress={onClose}
      />
      {screenHeight !== null && (
        <View accessibilityRole="menu" style={[styles.menu, { top, left }]}>
          {options.map((option) => (
            <ChoiceRow
              key={option.key}
              variant="menu"
              label={option.label}
              isSelected={option.key === selectedKey}
              onPress={() => onSelect(option.key)}
            />
          ))}
          <View style={styles.divider} />
          {END_OPTIONS.map((option) => (
            <ChoiceRow
              key={option.key}
              variant="menu"
              label={option.label}
              isSelected={false}
              onPress={() => onSelect(option.key)}
            />
          ))}
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: sizes.popoverWidth,
    padding: spacing[8],
    borderRadius: radius[14],
    backgroundColor: colors.surface,
    boxShadow: popoverShadow,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
});
