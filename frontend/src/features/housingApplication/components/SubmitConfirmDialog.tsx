import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface SubmitConfirmDialogProps {
  /** 다시 신청할 수 있게 되는 날('12월 14일'). 미정이면 null */
  releaseDateText: string | null;
  /** 「자세히 보기 ›」. 중복신청 안내 시트를 연다 */
  onDetailPress: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * 서류 제출 전 확인 창(Figma 08 `2634:4298`, -804).
 * 서류를 내면 다른 공고 신청이 막히는 기록에서 「제출하러 가기」를 누르면 뜬다.
 * 막아서는 창이 아니라 알려 주는 창이라 그대로 「제출하러 가기」로 넘어갈 수 있다.
 */
export function SubmitConfirmDialog({
  releaseDateText,
  onDetailPress,
  onConfirm,
  onCancel,
}: SubmitConfirmDialogProps) {
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <Pressable accessibilityLabel="닫기" style={styles.overlay} onPress={onCancel} />
      <View style={styles.centered} pointerEvents="box-none">
        <View style={styles.dialog}>
          <View style={styles.titleRow}>
            <Image
              source={require('@/assets/icons/alert-triangle-filled.svg')}
              style={styles.alertIcon}
            />
            <Text style={styles.title}>서류 제출 전 확인</Text>
          </View>
          <Text style={styles.description}>
            서류를 제출하면{' '}
            {releaseDateText === null ? (
              '결과 발표 전까지'
            ) : (
              <Text style={styles.strong}>{releaseDateText} 발표 전까지</Text>
            )}{' '}
            같은 유형의 다른 공고에 신청할 수 없어요.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="중복신청 안내 열기"
            hitSlop={spacing[8]}
            onPress={onDetailPress}
            style={styles.detailLink}
          >
            <LinkLabel label="자세히 보기" />
          </Pressable>
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button label="취소" variant="light" size="medium" onPress={onCancel} />
            </View>
            <View style={styles.confirmButton}>
              <Button label="제출하러 가기" size="medium" onPress={onConfirm} />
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  alertIcon: {
    width: sizes.alertIcon,
    height: sizes.alertIcon,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  strong: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  detailLink: {
    alignSelf: 'flex-start',
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[4],
  },
  button: {
    flex: 1,
  },
  confirmButton: {
    flex: 2,
  },
});
