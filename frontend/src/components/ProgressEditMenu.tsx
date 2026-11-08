import { useState } from 'react';
import { Modal, Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';

import { ChoiceRow } from '@/components/ChoiceRow';
import { colors, popoverShadow } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  TERMINATION_OPTIONS,
  type HousingApplicationStatus,
  type ProgressOption,
  type TerminationReason,
} from '@/utils/statusFlow';

/** 진행 단계 수정 버튼의 화면 위치. measureInWindow 결과. */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Android에서는 measureInWindow가 상태 표시줄 아래를 0으로 재고, statusBarTranslucent Modal은
// 화면 맨 위를 0으로 그린다. 그 차이(에뮬레이터 Pixel 8 기준 약 50dp)만큼 내려 준다.
const ANDROID_WINDOW_OFFSET = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;

interface ProgressEditMenuProps {
  anchor: MenuAnchor;
  options: ProgressOption[];
  selectedStatus: HousingApplicationStatus;
  onStatusSelect: (status: HousingApplicationStatus) => void;
  /** 미선정·취소·포기 */
  onTerminate: (reason: TerminationReason) => void;
  onClose: () => void;
  /** 선택지 아래 한 줄 안내. 신청 상세는 「잘못 고른 상태는 그냥 바꾸면 돼요」를 둔다 */
  footnote?: string;
}

/** 안내 한 줄의 높이(위 여백 + 두 줄). 팝오버를 위로 띄울지 정할 때 쓴다. */
const FOOTNOTE_HEIGHT = spacing[8] + (textStyles.caption12Regular.lineHeight ?? 0) * 2;

/**
 * 진행 단계 수정 팝오버(Figma `325:92` 등). 버튼 아래 오른쪽 끝에 맞춰 뜨고,
 * 아래 공간이 모자라면 버튼 위로 뜬다. 바깥을 누르면 닫힌다.
 */
export function ProgressEditMenu({
  anchor,
  options,
  selectedStatus,
  onStatusSelect,
  onTerminate,
  onClose,
  footnote,
}: ProgressEditMenuProps) {
  const [screenHeight, setScreenHeight] = useState<number | null>(null);

  const rowCount = options.length + TERMINATION_OPTIONS.length;
  const menuHeight =
    spacing[8] * 2 + rowCount * sizes.choiceRowCompactHeight + 1 + (footnote ? FOOTNOTE_HEIGHT : 0);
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
              key={option.status}
              variant="menu"
              label={option.label}
              isSelected={option.status === selectedStatus}
              onPress={() => onStatusSelect(option.status)}
            />
          ))}
          <View style={styles.divider} />
          {TERMINATION_OPTIONS.map((option) => (
            <ChoiceRow
              key={option.reason}
              variant="menu"
              label={option.label}
              isSelected={false}
              onPress={() => onTerminate(option.reason)}
            />
          ))}
          {footnote && <Text style={styles.footnote}>{footnote}</Text>}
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
  footnote: {
    ...textStyles.caption12Regular,
    paddingTop: spacing[8],
    paddingHorizontal: spacing[8],
    color: colors.textSecondary,
  },
});
