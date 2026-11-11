import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getLikedPopupCopy } from '../likeEntry';

interface HouseLikedSheetProps {
  /** F2 응답 `likeCount` */
  likeCount: number;
  /** 기본 버튼(저장하기·이상형 월드컵 하기). 시트가 닫힌 뒤 부른다 */
  onNextPress: () => void;
  onClose: () => void;
}

/** 03·03-1 찜 직후 팝업(Figma 09 `1776:522`·`1776:639`). 「더 둘러볼게요」로 닫는다. */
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
          <View style={styles.badge}>
            <Image source={require('@/assets/icons/heart-filled.svg')} style={styles.heart} />
          </View>
          <Text style={styles.title}>찜했어요!</Text>
          <Text style={styles.description}>{copy.description}</Text>
          <View style={styles.actions}>
            <Button
              label={copy.primaryLabel}
              size="medium"
              onPress={() => {
                close();
                onNextPress();
              }}
            />
            <Pressable accessibilityRole="button" onPress={close} style={styles.textButton}>
              <Text style={styles.textButtonLabel}>더 둘러볼게요</Text>
            </Pressable>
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
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likePopupBadge,
    height: sizes.likePopupBadge,
    marginTop: spacing[12],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  heart: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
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
