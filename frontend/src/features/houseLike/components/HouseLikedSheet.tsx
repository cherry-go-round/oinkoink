import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getLikedPopupCopy, LIKED_POPUP_CLOSE_LABEL } from '../likeEntry';

interface HouseLikedSheetProps {
  /** F2 응답 `likeCount` */
  likeCount: number;
  /** 기본 버튼(이상형 월드컵 하기). 시트가 닫힌 뒤 부른다. 찜이 2개 미만이면 버튼이 없어 부르지 않는다 */
  onNextPress: () => void;
  onClose: () => void;
}

/**
 * 03·03-1 찜 직후 시트(Figma 09 `1776:522`, 찜 1개는 05-2 확정 `2311:21215`).
 * 찜 1개면 월드컵 버튼 없이 「계속 둘러보기」가 기본 버튼이다(-769). 하트를 누른 직후라 하트 아이콘은 두지 않는다(11/14).
 */
export function HouseLikedSheet({ likeCount, onNextPress, onClose }: HouseLikedSheetProps) {
  const insets = useSafeAreaInsets();
  const copy = getLikedPopupCopy(likeCount);

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[16] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.description}>{copy.description}</Text>
          <View style={styles.actions}>
            {copy.primaryLabel ? (
              <>
                <Button
                  label={copy.primaryLabel}
                  size="medium"
                  onPress={() => {
                    close();
                    onNextPress();
                  }}
                />
                <Pressable accessibilityRole="button" onPress={close} style={styles.textButton}>
                  <Text style={styles.textButtonLabel}>{LIKED_POPUP_CLOSE_LABEL}</Text>
                </Pressable>
              </>
            ) : (
              <Button label={LIKED_POPUP_CLOSE_LABEL} size="medium" onPress={close} />
            )}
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
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  handle: {
    alignSelf: 'center',
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  actions: {
    gap: spacing[4],
    marginTop: spacing[8],
  },
  textButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.likeTouch,
  },
  textButtonLabel: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
});
