import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { colors } from '@/theme/colors';
import { formatDateInput } from '@/utils/dateInput';

import { FieldBox, fieldTextStyle } from './FieldBox';

interface DateFieldProps {
  label: string;
  /** 'YYYY.MM.DD' 모양의 입력 글자 */
  text: string;
  onChangeText: (text: string) => void;
  message?: string | null;
}

/** 날짜 입력칸. 숫자만 받아 'YYYY.MM.DD'로 점을 찍는다. 날짜 검사는 쓰는 쪽이 한다. */
export function DateField({ label, text, onChangeText, message }: DateFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <FieldBox label={label} isFocused={isFocused} message={message}>
      <TextInput
        value={text}
        onChangeText={(next) => onChangeText(formatDateInput(next))}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder="숫자 8자리 (예: 20000101)"
        placeholderTextColor={colors.textMuted}
        keyboardType="number-pad"
        maxLength={10}
        accessibilityLabel={label}
        style={styles.input}
      />
    </FieldBox>
  );
}

const styles = StyleSheet.create({
  // Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 줄 높이를 뺀다.
  input: {
    fontFamily: fieldTextStyle.fontFamily,
    fontSize: fieldTextStyle.fontSize,
    letterSpacing: fieldTextStyle.letterSpacing,
    color: fieldTextStyle.color,
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
  },
});
