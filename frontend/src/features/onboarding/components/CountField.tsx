import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';

import { colors } from '@/theme/colors';

import { FieldBox, fieldTextStyle } from './FieldBox';

// 횟수 최대 자릿수. 청약 인정 납입 횟수는 세 자리를 넘지 않는다.
const MAX_DIGITS = 3;

interface CountFieldProps {
  label: string;
  unit: string;
  /** 아직 안 쳤으면 null */
  value: number | null;
  onChange: (value: number | null) => void;
  /** 없으면 세 자리. 추가 질문의 일수처럼 더 큰 값을 받을 때 준다 */
  maxDigits?: number;
  message?: string | null;
}

/** 단위가 붙는 숫자 입력칸(Figma `ON 8-1-1` 인정 납입 횟수 '24회'). */
export function CountField({
  label,
  unit,
  value,
  onChange,
  maxDigits = MAX_DIGITS,
  message,
}: CountFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  function handleChangeText(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, maxDigits);
    onChange(digits === '' ? null : Number(digits));
  }

  return (
    <FieldBox label={label} isFocused={isFocused} message={message}>
      <TextInput
        value={value === null ? '' : String(value)}
        onChangeText={handleChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder="숫자만 입력"
        placeholderTextColor={colors.textMuted}
        keyboardType="number-pad"
        accessibilityLabel={`${label} (${unit})`}
        style={styles.input}
      />
      <Text style={styles.unit}>{unit}</Text>
    </FieldBox>
  );
}

const styles = StyleSheet.create({
  // Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 줄 높이를 뺀다.
  // 웹 input은 기본 너비가 있어 minWidth 0을 주지 않으면 단위를 밀어낸다.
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
  unit: {
    ...fieldTextStyle,
  },
});
