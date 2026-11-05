import { Image } from 'expo-image';
import type { RefObject } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface SearchFieldProps {
  value: string;
  onChangeText: (value: string) => void;
  /** 키보드의 「검색」을 눌렀을 때 */
  onSubmit: () => void;
  /** 지우기 버튼을 눌렀을 때. 검색어가 있을 때만 버튼이 보인다 */
  onClear: () => void;
  placeholder: string;
  autoFocus?: boolean;
  inputRef?: RefObject<TextInput | null>;
}

/**
 * 검색창(Figma Search Field `1291:78`). 연회색 바탕에 테두리 없이 돋보기·입력·지우기를 둔다.
 */
export function SearchField({
  value,
  onChangeText,
  onSubmit,
  onClear,
  placeholder,
  autoFocus = false,
  inputRef,
}: SearchFieldProps) {
  return (
    <View style={styles.container}>
      <Image source={require('@/assets/icons/search-field.svg')} style={styles.icon} />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={colors.iconInactive}
        returnKeyType="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel="검색어"
        style={styles.input}
      />
      {value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="검색어 지우기"
          hitSlop={spacing[8]}
          onPress={onClear}
        >
          <Image source={require('@/assets/icons/search-clear.svg')} style={styles.clear} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    height: sizes.searchFieldHeight,
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  icon: {
    width: sizes.searchFieldIcon,
    height: sizes.searchFieldIcon,
  },
  // Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 줄 높이를 뺀다(InterestRegionSheet와 같음).
  input: {
    fontFamily: textStyles.body16Regular.fontFamily,
    fontSize: textStyles.body16Regular.fontSize,
    letterSpacing: textStyles.body16Regular.letterSpacing,
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    color: colors.textPrimary,
  },
  clear: {
    width: sizes.searchFieldIcon,
    height: sizes.searchFieldIcon,
  },
});
