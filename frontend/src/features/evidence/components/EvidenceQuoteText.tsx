import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { colors } from '@/theme/colors';
import { textStyles } from '@/theme/typography';

import { splitEvidenceQuote } from '../location';

interface EvidenceQuoteTextProps {
  quote: string;
  style: StyleProp<TextStyle>;
  /** 이 줄 수에서 접는다. 없으면 모두 보여 준다 */
  numberOfLines?: number;
}

/** 근거 인용문. 표 자리는 회색 작은 안내 문구로 바꿔 보여 준다. */
export function EvidenceQuoteText({ quote, style, numberOfLines }: EvidenceQuoteTextProps) {
  const parts = splitEvidenceQuote(quote);
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {parts.map((part, index) => (
        <Text key={index} style={part.isTable ? styles.tableNotice : undefined}>
          {index > 0 ? '\n' : ''}
          {part.text}
        </Text>
      ))}
    </Text>
  );
}

const styles = StyleSheet.create({
  tableNotice: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
});
