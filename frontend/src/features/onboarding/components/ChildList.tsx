import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatDotDate } from '@/utils/date';
import { getFullAge, isFutureDate } from '@/utils/dateInput';

import type { ChildEntry } from '../types';
import { ChildAddSheet } from './ChildAddSheet';

interface ChildListProps {
  today: string;
  value: ChildEntry[];
  onChange: (children: ChildEntry[]) => void;
}

/** 자녀 목록 + '자녀 추가'(Figma `ON 4-1-1`). 태아도 같은 목록에 들어가고 날짜로 구분한다. */
export function ChildList({ today, value, onChange }: ChildListProps) {
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  function handleAdd(child: Omit<ChildEntry, 'id'>) {
    const id = `child-${Date.now()}-${value.length}`;
    onChange([...value, { ...child, id }]);
    setIsSheetOpen(false);
  }

  return (
    <View style={styles.container}>
      {value.map((child, index) => (
        <ChildCard
          key={child.id}
          order={index + 1}
          child={child}
          today={today}
          onRemove={() => onChange(value.filter((item) => item.id !== child.id))}
        />
      ))}
      <Button label="+ 자녀 추가" variant="light" onPress={() => setIsSheetOpen(true)} />
      {isSheetOpen && (
        <ChildAddSheet today={today} onAdd={handleAdd} onClose={() => setIsSheetOpen(false)} />
      )}
    </View>
  );
}

interface ChildCardProps {
  order: number;
  child: ChildEntry;
  today: string;
  onRemove: () => void;
}

function ChildCard({ order, child, today, onRemove }: ChildCardProps) {
  const isFetus = isFutureDate(child.date, today);
  const title = `자녀 ${order} · ${isFetus ? '태아' : formatDotDate(child.date)}`;
  const detail = isFetus
    ? `출산 예정 · ${formatDotDate(child.date)}`
    : `${child.isSameHousehold ? '같은 세대' : '다른 세대'} · 만 ${getFullAge(child.date, today)}세`;

  return (
    <View style={styles.card}>
      <View style={styles.cardText}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardDetail}>{detail}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`자녀 ${order} 빼기`}
        hitSlop={spacing[8]}
        onPress={onRemove}
      >
        <Text style={styles.remove}>삭제</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingHorizontal: spacing[16],
    paddingVertical: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  cardText: {
    flex: 1,
    gap: spacing[4],
  },
  cardTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  cardDetail: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  remove: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
});
