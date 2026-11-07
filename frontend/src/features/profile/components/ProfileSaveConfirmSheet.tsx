import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { BottomSheet } from '@/features/onboarding/components/BottomSheet';
import { InfoCard } from '@/features/onboarding/components/InfoCard';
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

/** 저장 전 확인 시트(CHG-04). v1은 진행 중 신청이 없어 영향 공고 수를 보이지 않는다. */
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
      <InfoCard
        title="결과가 달라질 수 있어요"
        body="공고 결과는 다시 볼 때 최신 정보로 확인해요. 앱 정보를 고쳐도 공급기관의 실제 심사 결과는 바뀌지 않아요."
      />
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
    ...textStyles.body13Regular,
    color: colors.textSecondary,
  },
  changeValue: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  action: {
    flex: 1,
  },
});
