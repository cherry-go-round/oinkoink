import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// Figma 시트 손잡이 크기(40×4). 색은 colors.sheetHandleStatic
const HANDLE_WIDTH = 40;
// Figma 시트 아래 여백(28px)
const SHEET_BOTTOM_PADDING = 28;

interface BottomSheetProps {
  title: string;
  /** 바깥을 누르거나 뒤로 가기를 누르면 닫는다. */
  onClose: () => void;
  /** 입력칸이 있으면 켠다. 키보드가 뜨면 시트를 키보드 위로 올린다(`SheetModal` 참고). */
  avoidsKeyboard?: boolean;
  children: ReactNode;
}

/**
 * 손잡이·제목이 있는 기본 바텀시트(Figma `ON 4-1-1a` Bottom Sheet). 손잡이 + 제목 + 내용.
 * 뒤 막과 올라오는 움직임은 `SheetModal`이 맡고, 이 컴포넌트는 그 위에 손잡이·제목·여백을 붙인다.
 */
export function BottomSheet({
  title,
  onClose,
  avoidsKeyboard = false,
  children,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel={`${title} 닫기`}
      sheetStyle={[styles.sheet, { paddingBottom: SHEET_BOTTOM_PADDING + insets.bottom }]}
      avoidsKeyboard={avoidsKeyboard}
    >
      <View style={styles.handle} />
      <Text style={styles.title}>{title}</Text>
      {children}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: colors.sheetHandleStatic,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
});
