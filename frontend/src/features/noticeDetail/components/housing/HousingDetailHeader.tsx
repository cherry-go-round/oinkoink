import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface HousingDetailHeaderProps {
  name: string;
  /** 지역·주소 한 줄. 없으면 줄을 뺀다 */
  regionLabel: string | null;
  /** 요약 알약 글자. 예: ['행복주택 · 청년', '총 120호', '주택형 3개'] */
  pills: string[];
}

/** 주택 상세 헤더(Figma 주택 상세 확정 `2167:5198`): 이름 · 지역 · 요약 알약. */
export function HousingDetailHeader({ name, regionLabel, pills }: HousingDetailHeaderProps) {
  return (
    <View style={styles.header}>
      <Text style={styles.name}>{name}</Text>
      {regionLabel ? <Text style={styles.region}>{regionLabel}</Text> : null}
      {pills.length > 0 ? (
        <View style={styles.pills}>
          {pills.map((pill) => (
            <View key={pill} style={styles.pill}>
              <Text style={styles.pillLabel}>{pill}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing[4],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
  },
  name: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  region: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: fineSpacing[6],
    paddingTop: spacing[8],
  },
  pill: {
    paddingHorizontal: fineSpacing[10],
    paddingVertical: spacing[4],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  pillLabel: {
    ...textStyles.caption12Medium,
    color: colors.textPrimary,
  },
});
