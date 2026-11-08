import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// 토스트가 보이는 시간
const TOAST_DURATION_MS = 2000;

interface ToastProps {
  message: string;
  /** 하단 버튼 위로 띄울 거리 */
  bottomOffset: number;
  onHide: () => void;
}

/** 화면 아래 잠깐 뜨는 안내(Figma `752:1522` 토스트). 2초 뒤 사라진다. */
export function Toast({ message, bottomOffset, onHide }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onHide, TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [message, onHide]);

  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.container, { bottom: bottomOffset }]}
    >
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: spacing[20],
    right: spacing[20],
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.toastBackground,
  },
  message: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
});
