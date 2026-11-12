import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ContractCompletePopupProps {
  /** 확인하거나 바깥을 눌러 닫을 때. 신청을 종료 목록으로 보관하고 홈 카드에서 뺀다 */
  onConfirm: () => void;
}

/**
 * 계약 완료 확인 팝업(Figma 홈 확정 `1992:1464`). 버튼은 「확인」 하나이고, 바깥을 눌러 닫아도 같은 동작이다.
 * 홈에 머물고 카드만 빠지므로 토스트는 띄우지 않는다(11/11 결정).
 */
export function ContractCompletePopup({ onConfirm }: ContractCompletePopupProps) {
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onConfirm}>
      <Pressable accessibilityLabel="닫기" style={styles.dim} onPress={onConfirm} />
      <View style={styles.centered} pointerEvents="box-none">
        <View style={styles.popup} accessibilityViewIsModal>
          <Image
            source={require('@/assets/images/mascot/pig-contract-celebrate.png')}
            contentFit="contain"
            style={styles.mascot}
            accessibilityIgnoresInvertColors
          />
          <Text style={styles.title} accessibilityRole="header">
            계약 완료를 축하드려요!
          </Text>
          <Text style={styles.description}>
            {
              '이 신청은 신청 관리의 종료 목록에 보관할게요.\n종료 목록에서 언제든 다시 볼 수 있어요.'
            }
          </Text>
          <View style={styles.button}>
            <Button label="확인" onPress={onConfirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.popupDim,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: sizes.popupSideInset,
  },
  popup: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: spacing[8],
    paddingTop: spacing[24],
    paddingBottom: spacing[20],
    paddingHorizontal: spacing[20],
    borderRadius: radius[24],
    backgroundColor: colors.surface,
  },
  mascot: {
    width: sizes.celebrateMascot,
    height: sizes.celebrateMascot,
  },
  title: {
    ...textStyles.title18Bold,
    textAlign: 'center',
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  button: {
    alignSelf: 'stretch',
    paddingTop: spacing[12],
  },
});
