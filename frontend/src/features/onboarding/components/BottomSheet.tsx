import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// Figma 시트 손잡이 색(#D9DEE5)과 크기(40×4)
const HANDLE_COLOR = '#D9DEE5';
const HANDLE_WIDTH = 40;
// Figma 시트 아래 여백(28px)
const SHEET_BOTTOM_PADDING = 28;

interface BottomSheetProps {
  title: string;
  /** 바깥을 누르거나 뒤로 가기를 누르면 닫는다. */
  onClose: () => void;
  children: ReactNode;
}

/** 온보딩 바텀시트 틀(Figma `ON 4-1-1a` Bottom Sheet). 손잡이 + 제목 + 내용. */
export function BottomSheet({ title, onClose, children }: BottomSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable accessibilityLabel={`${title} 닫기`} style={styles.overlay} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: SHEET_BOTTOM_PADDING + insets.bottom }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>{title}</Text>
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '80%',
    gap: spacing[16],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[20],
    borderTopRightRadius: radius[20],
    backgroundColor: colors.surface,
  },
  handle: {
    alignSelf: 'center',
    width: HANDLE_WIDTH,
    height: sizes.sheetHandleHeight,
    borderRadius: radius[2],
    backgroundColor: HANDLE_COLOR,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
});
