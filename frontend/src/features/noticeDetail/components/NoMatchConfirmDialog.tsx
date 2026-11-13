import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface NoMatchConfirmDialogProps {
  trackName: string;
  /** 걸린 조건 이름. '학업 상태' */
  conditionName: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** 해당 아님 유형으로 바꾸기 전에 묻는 확인 창(명세 4.3 "해당 아님 경로를 선택하면 경고"). */
export function NoMatchConfirmDialog({
  trackName,
  conditionName,
  onConfirm,
  onCancel,
}: NoMatchConfirmDialogProps) {
  const description = conditionName
    ? `${conditionName} 조건을 충족하지 않아요.\n그래도 '${trackName}' 유형으로 볼까요?`
    : `그래도 '${trackName}' 유형으로 볼까요?`;

  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <Pressable accessibilityLabel="닫기" style={styles.overlay} onPress={onCancel} />
      <View style={styles.centered} pointerEvents="box-none">
        <View style={styles.dialog} accessibilityRole="alert">
          <Text style={styles.title}>이 유형은 신청 조건에 맞지 않아요</Text>
          <Text style={styles.description}>{description}</Text>
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button label="취소" variant="light" size="small" onPress={onCancel} />
            </View>
            <View style={styles.action}>
              <Button label="이 유형 보기" size="small" onPress={onConfirm} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing[24],
  },
  dialog: {
    gap: spacing[8],
    padding: spacing[24],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: fineSpacing[10],
  },
  action: {
    flex: 1,
  },
});
