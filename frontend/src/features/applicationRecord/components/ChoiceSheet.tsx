import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoiceRow } from '@/components/ChoiceRow';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export interface SheetChoice {
  key: string;
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

interface ChoiceSheetProps {
  title: string;
  description?: string;
  choices: SheetChoice[];
  onClose: () => void;
}

/** 하나를 고르면 닫히는 선택 시트(Figma `1032:2590`). */
export function ChoiceSheet({ title, description, choices, onClose }: ChoiceSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel={`${title} 선택 닫기`}
      sheetStyle={[styles.sheet, { paddingBottom: spacing[24] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <View style={styles.heading}>
            <Text style={styles.title}>{title}</Text>
            {description ? <Text style={styles.description}>{description}</Text> : null}
          </View>
          <ScrollView contentContainerStyle={styles.list}>
            {choices.map((choice) => (
              <ChoiceRow
                key={choice.key}
                label={choice.label}
                isSelected={choice.isSelected}
                onPress={() => {
                  choice.onPress();
                  close();
                }}
              />
            ))}
          </ScrollView>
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
    maxHeight: '80%',
    gap: spacing[12],
    paddingTop: spacing[12],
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
    backgroundColor: colors.divider,
  },
  heading: {
    gap: spacing[4],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing[8],
  },
});
