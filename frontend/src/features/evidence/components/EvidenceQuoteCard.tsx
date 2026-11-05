import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getEvidenceSourceLabel } from '../location';
import type { EvidenceItem } from '../types';
import { EvidenceQuoteText } from './EvidenceQuoteText';

interface EvidenceQuoteCardProps {
  item: EvidenceItem;
}

/** 원문 인용 카드(`525:597`). 문서·쪽·섹션과 인용문. 긴 인용문은 줄바꿈된다. */
export function EvidenceQuoteCard({ item }: EvidenceQuoteCardProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.source}>{getEvidenceSourceLabel(item)}</Text>
      <EvidenceQuoteText quote={item.quote} style={styles.quote} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  source: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  quote: {
    ...textStyles.body14Regular,
    color: colors.textPrimary,
  },
});
