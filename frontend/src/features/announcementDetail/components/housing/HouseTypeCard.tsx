import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getAreaText, getRentValueNote, getRentValueText } from '../../labels';
import type { HouseTypeCondition } from '../../types';

interface HouseTypeCardProps {
  houseType: HouseTypeCondition;
  /** 모집호수 앞에 붙이는 신청 유형 이름. 예: '청년' */
  applicantTypeLabel: string | null;
}

/**
 * 주택형 한 장(Figma `396:326`): 주택형 · 면적 · 모집호수 · 보증금 · 월 임대료.
 * 값이 없으면 상태 문구(공고 미기재 등)와 안내 줄을 보여 준다. 평면도 칸은 1차 범위 밖이라 두지 않는다.
 */
export function HouseTypeCard({ houseType, applicantTypeLabel }: HouseTypeCardProps) {
  const myRecruitText =
    houseType.myRecruitCount !== null
      ? `${applicantTypeLabel ?? '내 유형'} ${houseType.myRecruitCount}호`
      : '미확인';
  // 보증금·월 임대료가 같은 상태면 안내는 한 번만
  const notes = [getRentValueNote(houseType.deposit), getRentValueNote(houseType.rent)].filter(
    (note, index, all): note is string => note !== null && all.indexOf(note) === index,
  );

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.code}>{houseType.code}</Text>
        <Text style={styles.area}>{getAreaText(houseType.exclusiveArea)}</Text>
      </View>
      <View style={styles.rows}>
        <View style={styles.row}>
          <Text style={styles.label}>모집호수</Text>
          <View style={styles.valueColumn}>
            <Text style={styles.value}>{myRecruitText}</Text>
            {houseType.totalRecruitCount !== null ? (
              <Text style={styles.subValue}>{`전체 ${houseType.totalRecruitCount}호`}</Text>
            ) : null}
          </View>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>보증금</Text>
          <Text style={styles.value}>{getRentValueText(houseType.deposit)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>월 임대료</Text>
          <Text style={styles.value}>{getRentValueText(houseType.rent)}</Text>
        </View>
        {notes.map((note) => (
          <Text key={note} style={styles.note}>
            {note}
          </Text>
        ))}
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
});
