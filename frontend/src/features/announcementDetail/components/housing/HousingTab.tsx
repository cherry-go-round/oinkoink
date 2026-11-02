import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HousingUnitList } from '../../types';
import { HousingUnitCard } from './HousingUnitCard';

interface HousingTabProps {
  list: HousingUnitList;
  /** 기준이 되는 신청 유형 이름. 예: '청년'. 모르면 null */
  applicantTypeLabel: string | null;
  onUnitPress: (unitId: string) => void;
}

/**
 * 주택 탭(Figma `385:167`·`391:450`). 보는 신청 유형에 배정된 주택(단지) 목록.
 * 지도 보기는 1차 범위 밖이라 목록만 보여 준다(11/02 결정).
 */
export function HousingTab({ list, applicantTypeLabel, onUnitPress }: HousingTabProps) {
  const basisText = `전체 ${list.totalUnitCount}곳 중 ${applicantTypeLabel ?? '전체'} 기준`;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{`내가 신청할 수 있는 주택 ${list.units.length}곳`}</Text>
        <Text style={styles.basis}>{basisText}</Text>
      </View>
      {list.units.length === 0 ? (
        <Text style={styles.empty}>현재 선택한 신청 유형에 배정된 주택이 없어요.</Text>
      ) : (
        <View style={styles.list}>
          {list.units.map((unit) => (
            <HousingUnitCard key={unit.id} unit={unit} onPress={() => onUnitPress(unit.id)} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[20],
  },
  header: {
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  basis: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing[12],
  },
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
});
