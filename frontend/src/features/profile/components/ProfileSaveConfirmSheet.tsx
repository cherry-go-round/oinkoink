import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { BottomSheet } from '@/features/onboarding/components/BottomSheet';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ProfileChange } from '../types';

interface ProfileSaveConfirmSheetProps {
  changes: ProfileChange[];
  isSaving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * 저장 전 확인 시트(CHG-04). 바뀌는 항목의 이전 값 → 변경 값과, 저장 뒤 공고를 다시 열면 최신 정보로 결과를 확인한다는
 * 안내 한 줄을 보인다. 「영향 공고 n건」·「결과가 바뀌었어요」는 넣지 않는다(-591 11/11 결정: 진행 중 신청 수는
 * 실제 영향 공고 수가 아니고, 이전·새 결과를 안정적으로 비교할 값이 아직 없다).
 */
export function ProfileSaveConfirmSheet({
  changes,
  isSaving,
  onCancel,
  onConfirm,
}: ProfileSaveConfirmSheetProps) {
  return (
    <BottomSheet title="이대로 저장할까요?" onClose={onCancel}>
      <View style={styles.changes}>
        {changes.map((change) => (
          <View key={change.id} style={styles.change}>
            <Text style={styles.changeLabel}>{change.label}</Text>
            <Text style={styles.changeValue}>{`${change.before} → ${change.after}`}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.notice}>
        내 정보를 수정하면 신청 가능 여부가 달라질 수 있어요. 저장 후 공고를 다시 열면 최신 정보로
        결과를 확인할 수 있어요.
      </Text>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="취소" variant="light" size="medium" onPress={onCancel} />
        </View>
        <View style={styles.action}>
          <Button label="저장" size="medium" isDisabled={isSaving} onPress={onConfirm} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  changes: {
    gap: spacing[8],
  },
  change: {
    gap: spacing[4],
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  changeLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  changeValue: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  notice: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  action: {
    flex: 1,
  },
});
