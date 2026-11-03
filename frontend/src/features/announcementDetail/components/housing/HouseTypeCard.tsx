import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getAreaText,
  getRentAmountText,
  getRentConditionText,
  getRentRowTitle,
  getRentStatusNote,
} from '../../labels';
import type { RentConditionRow } from '../../types';

interface HouseTypeCardProps {
  row: RentConditionRow;
  /** 모집호수 앞에 붙이는 신청 유형 이름. 예: '청년' */
  applicantTypeLabel: string | null;
  /** 이 행의 공고문 근거(A8 RENT_CONDITION)를 연다. 근거가 없으면 링크를 숨긴다 */
  onEvidencePress: () => void;
}

/**
 * 임대조건 한 장(Figma `396:326`, A17 행 하나): 주택형 · 면적 · 적용 대상 · 모집호수 · 보증금 · 월 임대료.
 * 값이 없으면 상태 문구(공고 미기재 등)와 안내 줄을 보여 준다. 면적·모집호수를 모르면 그 줄을 뺀다.
 * 평면도 칸은 1차 범위 밖이라 두지 않는다. 근거가 있으면 「공고문에서 보기」로 근거 시트를 연다.
 */
export function HouseTypeCard({ row, applicantTypeLabel, onEvidencePress }: HouseTypeCardProps) {
  const { units } = row;
  const myRecruitText =
    units && units.track !== null ? `${applicantTypeLabel ?? '내 유형'} ${units.track}호` : null;
  const totalRecruitText = units && units.total !== null ? `전체 ${units.total}호` : null;
  const notes = [
    getRentStatusNote(row.valueStatus),
    row.marketRateRatio?.sourceText ?? null,
    row.amountBasisNote,
  ].filter((note): note is string => note !== null);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.code}>{getRentRowTitle(row)}</Text>
        {row.exclusiveAreaM2 !== null ? (
          <Text style={styles.area}>{getAreaText(row.exclusiveAreaM2)}</Text>
        ) : null}
      </View>
      <View style={styles.rows}>
        {row.condition ? (
          <View style={styles.row}>
            <Text style={styles.label}>적용 대상</Text>
            <Text style={styles.value}>{getRentConditionText(row.condition)}</Text>
          </View>
        ) : null}
        {myRecruitText || totalRecruitText ? (
          <View style={styles.row}>
            <Text style={styles.label}>모집호수</Text>
            <View style={styles.valueColumn}>
              <Text style={styles.value}>{myRecruitText ?? totalRecruitText}</Text>
              {myRecruitText && totalRecruitText ? (
                <Text style={styles.subValue}>{totalRecruitText}</Text>
              ) : null}
            </View>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text style={styles.label}>보증금</Text>
          <Text style={styles.value}>{getRentAmountText(row.valueStatus, row.deposit)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>월 임대료</Text>
          <Text style={styles.value}>{getRentAmountText(row.valueStatus, row.monthlyRent)}</Text>
        </View>
        {notes.map((note) => (
          <Text key={note} style={styles.note}>
            {note}
          </Text>
        ))}
        {row.evidenceCount > 0 ? (
          <Pressable accessibilityRole="link" onPress={onEvidencePress} hitSlop={spacing[8]}>
            <Text style={styles.link}>공고문에서 보기 ›</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  code: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  area: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  rows: {
    gap: fineSpacing[6],
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[12],
  },
  label: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  valueColumn: {
    alignItems: 'flex-end',
  },
  value: {
    ...textStyles.caption12Bold,
    color: colors.textPrimary,
  },
  subValue: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
