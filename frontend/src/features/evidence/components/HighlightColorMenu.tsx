import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, menuShadow } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HighlightColorKey } from '../hooks/useHighlightColor';

const COLOR_OPTIONS: { key: HighlightColorKey; label: string; icon: number }[] = [
  { key: 'yellow', label: '노랑', icon: require('@/assets/icons/highlight-yellow.svg') },
  { key: 'orange', label: '주황', icon: require('@/assets/icons/highlight-orange.svg') },
  { key: 'green', label: '녹색', icon: require('@/assets/icons/highlight-green.svg') },
];

interface HighlightColorMenuProps {
  selectedColorKey: HighlightColorKey;
  onSelect: (colorKey: HighlightColorKey) => void;
  onClose: () => void;
}

/**
 * 형광펜 색 선택 팝오버(`700:909`). 원문 뷰어 상단 형광펜 버튼 아래 오른쪽에 뜨고, 바깥을 누르면 닫힌다(`706:733`).
 */
export function HighlightColorMenu({
  selectedColorKey,
  onSelect,
  onClose,
}: HighlightColorMenuProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable
        accessibilityLabel="형광펜 색 선택 닫기"
        style={styles.backdrop}
        onPress={onClose}
      />
      <View style={[styles.menu, { top: insets.top + sizes.topAppBarHeight - spacing[4] }]}>
        <Text style={styles.title}>형광펜 색</Text>
        {COLOR_OPTIONS.map((option) => {
          const isSelected = option.key === selectedColorKey;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(option.key)}
              style={[styles.option, isSelected && styles.selectedOption]}
            >
              <Image source={option.icon} style={styles.dot} />
              <Text style={styles.label}>{option.label}</Text>
              {isSelected && (
                <Image source={require('@/assets/icons/menu-check.svg')} style={styles.check} />
              )}
            </Pressable>
          );
        })}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  menu: {
    position: 'absolute',
    right: spacing[16],
    width: sizes.colorMenuWidth,
    gap: fineSpacing[2],
    padding: spacing[8],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
    backgroundColor: colors.surface,
    boxShadow: menuShadow,
  },
  title: {
    ...textStyles.caption12Regular,
    paddingVertical: spacing[4],
    paddingLeft: spacing[12],
    color: colors.textSecondary,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    width: sizes.colorMenuRowWidth,
    height: sizes.colorMenuRowHeight,
    paddingHorizontal: spacing[12],
    borderRadius: radius[8],
  },
  selectedOption: {
    backgroundColor: colors.bgSubtle,
  },
  dot: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
  label: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  check: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
});
