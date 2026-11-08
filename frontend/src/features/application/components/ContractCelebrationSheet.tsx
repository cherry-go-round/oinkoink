import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ContractCelebrationSheetProps {
  /** 계약을 마친 공고 이름 */
  noticeTitle: string;
  /** 확인을 누르고 시트가 닫힌 뒤 부른다. 화면은 종료 탭으로 간다 */
  onConfirm: () => void;
}

/**
 * 계약 완료 축하 시트(Figma 07 `1586:2674`). 진행 단계 수정에서 계약 완료를 골라 종료로 옮긴 뒤 한 번 뜬다.
 */
export function ContractCelebrationSheet({
  noticeTitle,
  onConfirm,
}: ContractCelebrationSheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <SheetModal
      backdropLabel="축하 시트 닫기"
      onClose={onConfirm}
      sheetStyle={[styles.sheet, { paddingBottom: insets.bottom + spacing[16] }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <Image
            source={require('@/assets/images/mascot/pig-contract-celebrate.png')}
            style={styles.mascot}
            contentFit="contain"
          />
          <Text style={styles.title}>계약 완료를 축하드려요!</Text>
          <Text style={styles.message}>
            {`${noticeTitle} 계약을 마쳤어요.\n이 신청은 종료 탭으로 옮겼어요.`}
          </Text>
          <View style={styles.button}>
            <Button label="확인" size="medium" onPress={close} />
          </View>
        </>
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: spacing[12],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  handle: {
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  mascot: {
    width: sizes.celebrationSheetMascot,
    height: sizes.celebrationSheetMascot,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  message: {
    ...textStyles.body14Regular,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  button: {
    alignSelf: 'stretch',
    marginTop: spacing[8],
  },
});
