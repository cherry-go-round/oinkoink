import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// archived: 계약 완료 신청을 이력으로 옮긴 뒤(Figma `339:580`)
// ended: 미선정·취소·포기로 신청을 끝낸 뒤(Figma `338:374`)
const MESSAGES = {
  archived: {
    title: '진행 중인 신청이 없어요',
    description: '계약 완료 기록은 신청 관리의\n종료 목록에서 확인할 수 있어요.',
  },
  ended: {
    title: '진행 중인 신청이 없어요.',
    description: '신청 관리의 종료 목록에서\n기록을 확인하거나 수정할 수 있어요.',
  },
} as const;

export type EmptyApplicationReason = keyof typeof MESSAGES;

interface EmptyApplicationCardProps {
  reason: EmptyApplicationReason;
}

/** 진행 중인 신청이 없을 때. 읽기만 하는 정보라 연회색(color/bg/subtle). */
export function EmptyApplicationCard({ reason }: EmptyApplicationCardProps) {
  const message = MESSAGES[reason];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{message.title}</Text>
      <Text style={styles.description}>{message.description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
