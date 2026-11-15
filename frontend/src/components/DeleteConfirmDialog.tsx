import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface DeleteConfirmDialogProps {
  title: string;
  /** 제목만으로 충분하면 생략한다(신청 전 목록에서 삭제, -795) */
  description?: string;
  /** 설명 아래 작은 안내 한 줄. 신청 기록 삭제는 「마지막 기록이면 빈 목록이 보여요…」를 둔다 */
  note?: string;
  /** 확인 버튼 이름. 기본 「삭제」. 로그아웃 확인은 「로그아웃」 */
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * 삭제 확인 창(Figma `1169:4895`). 추가 질문 목록 항목과 신청 기록 삭제(`986:2323`)가 같이 쓴다.
 * 내 정보 탭 로그아웃 확인(Figma 08 `1768:13508`)도 같은 모양이라 버튼 이름만 바꿔 쓴다.
 */
export function DeleteConfirmDialog({
  title,
  description,
  note,
  confirmLabel = '삭제',
  onConfirm,
  onCancel,
}: DeleteConfirmDialogProps) {
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <Pressable accessibilityLabel="닫기" style={styles.overlay} onPress={onCancel} />
      <View style={styles.centered} pointerEvents="box-none">
        <View style={styles.dialog}>
          <Text style={styles.title}>{title}</Text>
          {description && <Text style={styles.description}>{description}</Text>}
          {note && <Text style={styles.note}>{note}</Text>}
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button label="취소" variant="light" size="medium" onPress={onCancel} />
            </View>
            <View style={styles.button}>
              <Button label={confirmLabel} size="medium" onPress={onConfirm} />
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[32],
  },
  dialog: {
    alignSelf: 'stretch',
    gap: spacing[12],
    padding: spacing[24],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[4],
  },
  button: {
    flex: 1,
  },
});
