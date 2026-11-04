import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// 원 단위 최대 자릿수(999억 원 미만). 잘못 친 큰 수를 막는다.
const MAX_DIGITS = 11;
const WON_PER_MAN = 10000;

interface AmountFieldProps {
  label: string;
  /** 원 단위 금액. 아직 안 쳤으면 null */
  value: number | null;
  onChange: (value: number | null) => void;
}

/** 원 단위 금액 입력(Figma Amount Input / 금액 밑줄형 `197:65`). 아래에 만 원 단위로 환산해 보여 준다. */
export function AmountField({ label, value, onChange }: AmountFieldProps) {
  function handleChangeText(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
    onChange(digits === '' ? null : Number(digits));
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.entry}>
        <Text style={styles.prefix}>월</Text>
        <TextInput
          value={value === null ? '' : value.toLocaleString('ko-KR')}
          onChangeText={handleChangeText}
          placeholder="금액 입력"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          accessibilityLabel={`${label} (원)`}
          style={styles.input}
        />
        <Text style={styles.unit}>원</Text>
        {value !== null && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="금액 지우기"
            hitSlop={spacing[8]}
            onPress={() => onChange(null)}
          >
            <Image source={require('@/assets/icons/amount-clear.svg')} style={styles.clear} />
          </Pressable>
        )}
      </View>
      <View style={styles.underline} />
      <Text style={styles.formatted}>{value === null ? '' : formatManWon(value)}</Text>
    </View>
  );
}

/** 예: 2,000,000 → '200만원', 2,500,000 → '250만원', 9,000 → '9,000원' */
function formatManWon(won: number): string {
  if (won < WON_PER_MAN) {
    return `${won.toLocaleString('ko-KR')}원`;
  }
  const man = Math.floor(won / WON_PER_MAN);
  const rest = won % WON_PER_MAN;
  return rest === 0
    ? `${man.toLocaleString('ko-KR')}만원`
    : `${man.toLocaleString('ko-KR')}만 ${rest.toLocaleString('ko-KR')}원`;
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: spacing[8],
  },
  label: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    height: sizes.amountEntryHeight,
  },
  prefix: {
    ...textStyles.body16Regular,
    width: sizes.amountPrefixWidth,
    color: colors.textPrimary,
  },
  // Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 줄 높이를 뺀다.
  // 웹 input은 기본 너비가 있어 minWidth 0을 주지 않으면 단위·지우기 버튼을 밀어낸다.
  input: {
    fontFamily: textStyles.title22Bold.fontFamily,
    fontSize: textStyles.title22Bold.fontSize,
    letterSpacing: textStyles.title22Bold.letterSpacing,
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    color: colors.textPrimary,
  },
  unit: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  clear: {
    width: sizes.amountClear,
    height: sizes.amountClear,
  },
  underline: {
    height: sizes.amountUnderline,
    backgroundColor: colors.textAccent,
  },
  formatted: {
    ...textStyles.body14Regular,
    color: colors.textAccent,
    textAlign: 'right',
  },
});
