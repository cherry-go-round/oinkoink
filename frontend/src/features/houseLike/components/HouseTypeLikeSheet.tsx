import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HouseTypeOption } from '../likeEntry';

interface HouseTypeLikeSheetProps {
  options: HouseTypeOption[];
  /** 찜한 주택형 */
  likedHouseTypes: readonly string[];
  /** 찜하려다 F2가 404였던 주택형 */
  unavailableHouseTypes: readonly string[];
  /** 찜하기·풀기를 기다리는 주택형 */
  pendingHouseType: string | null;
  onHouseTypePress: (houseType: string) => void;
  onClose: () => void;
}

/**
 * 02-1 주택형 고르기 시트(Figma 09 `1776:358`). 주택형이 2개 이상인 단지의 하트를 누르면 연다.
 * 줄을 누를 때마다 바로 찜·풀기를 하고, 하나라도 찜하면 단지 카드 하트가 채워진다.
 */
export function HouseTypeLikeSheet({
  options,
  likedHouseTypes,
  unavailableHouseTypes,
  pendingHouseType,
  onHouseTypePress,
  onClose,
}: HouseTypeLikeSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[24] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <Text style={styles.title}>어느 주택형을 찜할까요?</Text>
          <Text style={styles.description}>
            {`이 단지에서 내가 신청할 수 있는 주택형이 ${options.length}개예요.`}
          </Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {options.map((option) => {
              const isLiked = likedHouseTypes.includes(option.houseType);
              const isUnavailable = unavailableHouseTypes.includes(option.houseType);
              return (
                <Pressable
                  key={option.houseType}
                  accessibilityRole="button"
                  accessibilityLabel={`${option.houseType} ${isLiked ? '찜 풀기' : '찜하기'}`}
                  accessibilityState={{
                    selected: isLiked,
                    disabled: isUnavailable,
                    busy: pendingHouseType === option.houseType,
                  }}
                  disabled={isUnavailable || pendingHouseType !== null}
                  onPress={() => onHouseTypePress(option.houseType)}
                  style={[styles.row, isLiked && styles.likedRow]}
                >
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>{option.title}</Text>
                    {isUnavailable ? (
                      <Text style={styles.rowCaption}>찜할 수 없는 주택형</Text>
                    ) : option.rentText ? (
                      <Text style={styles.rowCaption}>{option.rentText}</Text>
                    ) : null}
                  </View>
                  <Image
                    source={
                      isLiked
                        ? require('@/assets/icons/heart-filled.svg')
                        : require('@/assets/icons/heart.svg')
                    }
                    style={[styles.heart, isUnavailable && styles.unavailableHeart]}
                  />
                </Pressable>
              );
            })}
          </ScrollView>
          <Text style={styles.note}>
            단지 카드는 하트 하나로 보여요. 주택형을 하나라도 찜하면 하트가 채워져요.
          </Text>
          <Button label="완료" size="medium" onPress={close} />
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
    maxHeight: '85%',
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
    ...textStyles.title18Bold,
    marginTop: spacing[8],
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: spacing[8],
    paddingBottom: spacing[4],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.bgSubtle,
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  likedRow: {
    borderColor: colors.textAccent,
    backgroundColor: colors.surfaceSelected,
  },
  rowCopy: {
    flex: 1,
    gap: fineSpacing[2],
  },
  rowTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  rowCaption: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  heart: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  unavailableHeart: {
    opacity: 0.4,
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
});
