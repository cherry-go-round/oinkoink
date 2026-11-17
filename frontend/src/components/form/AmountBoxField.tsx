import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatManWon } from '@/utils/amount';

import { FieldBox, fieldTextStyle } from './FieldBox';

// 원 단위 최대 자릿수(999억 원 미만). 잘못 친 큰 수를 막는다. `AmountField`와 같다.
const MAX_DIGITS = 11;

interface AmountBoxFieldProps {
  label: string;
  /** 원 단위 금액. 아직 안 쳤으면 null */
  value: number | null;
  onChange: (value: number | null) => void;
}

/**
 * 상자형 원 단위 금액 입력(-843, Figma 05 공고 상세 「추가 질문 소득 입력 칸 모양」 `2915:5216` 제안).
 * 추가 질문 시트의 날짜·횟수 칸과 같은 상자(`FieldBox`)에 「원」을 붙이고, 아래 오른쪽에 만 원 단위로 환산해 보여 준다.
 * 온보딩의 밑줄형 금액 칸은 `AmountField`다.
 */
export function AmountBoxField({ label, value, onChange }: AmountBoxFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  function handleChangeText(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
    onChange(digits === '' ? null : Number(digits));
  }

  return (
    <View style={styles.container}>
      <FieldBox label={label} isFocused={isFocused}>
        <TextInput
          value={value === null ? '' : value.toLocaleString('ko-KR')}
          onChangeText={handleChangeText}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder="금액 입력"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          accessibilityLabel={`${label} (원)`}
          style={styles.input}
        />
        <Text style={styles.unit}>원</Text>
      </FieldBox>
      {value !== null ? <Text style={styles.formatted}>{formatManWon(value)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: fineSpacing[6],
  },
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
  formatted: {
    ...textStyles.body14Regular,
    color: colors.textAccent,
    textAlign: 'right',
  },
});
