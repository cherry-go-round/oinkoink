import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HouseTypeOption } from '../likeEntry';

/** 찜한 줄 바탕이 바뀌는 시간(Figma 동작 주석 ⑫) */
const ROW_FADE_DURATION = 150;

interface HouseTypeLikeSheetProps {
  options: HouseTypeOption[];
  /** 시트를 열 때 찜해 둔 주택형 */
  likedHouseTypes: readonly string[];
  /** 저장한 주택의 주택형. 시트에서 풀 때 「저장도 풀려요」를 먼저 묻는다 */
  savedHouseTypes: readonly string[];
  /** 찜하려다 F2가 404였던 주택형 */
  unavailableHouseTypes: readonly string[];
  /** 닫힌 뒤 부른다. 「완료」로 닫았으면 시트 안에서 고른 찜 목록, 쓸어 닫기·뒤 화면이면 null(바꾼 것을 버림) */
  onClose: (draftHouseTypes: string[] | null) => void;
}

/**
 * 주택형 찜 시트(Figma 주택 상세 확정 L·M, -751). 주택형이 2개 이상인 단지 카드의 하트를 누르면 연다.
 * 제목 없이 손잡이 · 주택형 목록 · 「완료」다. 줄을 누르면 시트 안에서만 찜·풀기를 바꾸고, 「완료」를 눌러야
 * 화면이 저장한다(카드 하트도 그때 채워진다). 저장한 주택을 풀 때는 누르는 자리에서 먼저 묻는다.
 */
export function HouseTypeLikeSheet({
  options,
  likedHouseTypes,
  savedHouseTypes,
  unavailableHouseTypes,
  onClose,
}: HouseTypeLikeSheetProps) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<string[]>(() => [...likedHouseTypes]);
  const [unlikeSavedType, setUnlikeSavedType] = useState<string | null>(null);
  // 「완료」로 닫았는지. 닫힘 애니메이션이 끝난 뒤 onClose에서 읽는다.
  const isDoneRef = useRef(false);

  function toggle(houseType: string) {
    if (draft.includes(houseType)) {
      if (savedHouseTypes.includes(houseType)) {
        setUnlikeSavedType(houseType);
        return;
      }
      setDraft((current) => current.filter((item) => item !== houseType));
      return;
    }
    setDraft((current) => [...current, houseType]);
  }

  return (
    <SheetModal
      onClose={() => onClose(isDoneRef.current ? draft : null)}
      backdropLabel="주택형 찜 닫기"
      isDraggable
      sheetStyle={[styles.sheet, { paddingBottom: spacing[20] + insets.bottom }]}
    >
      {(close) => (
        <>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {options.map((option) => (
              <HouseTypeRow
                key={option.houseType}
                option={option}
                isLiked={draft.includes(option.houseType)}
                isAvailable={
                  option.isAvailable && !unavailableHouseTypes.includes(option.houseType)
                }
                onPress={() => toggle(option.houseType)}
              />
            ))}
          </ScrollView>
          <Button
            label="완료"
            onPress={() => {
              isDoneRef.current = true;
              close();
            }}
          />
          {unlikeSavedType ? (
            <DeleteConfirmDialog
              title="찜을 풀까요?"
              description="저장한 주택이에요. 찜을 풀면 저장도 함께 풀려요."
              confirmLabel="찜 풀기"
              onConfirm={() => {
                setDraft((current) => current.filter((item) => item !== unlikeSavedType));
                setUnlikeSavedType(null);
              }}
              onCancel={() => setUnlikeSavedType(null)}
            />
          ) : null}
        </>
      )}
    </SheetModal>
  );
}

interface HouseTypeRowProps {
  option: HouseTypeOption;
  isLiked: boolean;
  isAvailable: boolean;
  onPress: () => void;
}

/** 주택형 한 줄. 찜하면 하늘 바탕(0.15초 페이드) + 남색 이름 + 채운 하트. 찜할 수 없으면 흐리게, 하트 없음 */
function HouseTypeRow({ option, isLiked, isAvailable, onPress }: HouseTypeRowProps) {
  const [likedProgress] = useState(() => new Animated.Value(isLiked ? 1 : 0));

  useEffect(() => {
    Animated.timing(likedProgress, {
      toValue: isLiked ? 1 : 0,
      duration: ROW_FADE_DURATION,
      useNativeDriver: false,
    }).start();
  }, [isLiked, likedProgress]);

  const backgroundColor = likedProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.bgSubtle, colors.surfaceSelected],
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${option.houseType} ${isLiked ? '찜 풀기' : '찜하기'}`}
      accessibilityState={{ selected: isLiked, disabled: !isAvailable }}
      disabled={!isAvailable}
      onPress={onPress}
    >
      <Animated.View
        style={[styles.row, { backgroundColor }, !isAvailable && styles.unavailableRow]}
      >
        <View style={styles.rowCopy}>
          <Text style={[styles.rowTitle, isLiked && styles.likedRowTitle]}>
            {option.houseType}
            {option.pyeongText ? (
              <Text style={styles.rowPyeong}>{` · ${option.pyeongText}`}</Text>
            ) : null}
          </Text>
          {!isAvailable ? (
            <Text style={styles.rowCaption}>내 조건으로는 신청할 수 없어요</Text>
          ) : option.rentText ? (
            <Text style={styles.rowCaption}>{option.rentText}</Text>
          ) : null}
        </View>
        {isAvailable ? (
          <View style={styles.heartBox}>
            <Image
              source={
                isLiked
                  ? require('@/assets/icons/heart-filled.svg')
                  : require('@/assets/icons/heart.svg')
              }
              style={styles.heart}
            />
          </View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Figma L·M: 손잡이(SheetModal 끄는 띠, 위 8 + 4) 아래 20에서 목록 · 「완료」, 사이 20, 좌우 20
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '85%',
    gap: spacing[20],
    paddingTop: spacing[32],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: spacing[8],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingLeft: spacing[16],
    paddingRight: spacing[12],
    borderRadius: radius[12],
  },
  unavailableRow: {
    opacity: 0.6,
  },
  rowCopy: {
    flex: 1,
    gap: fineSpacing[2],
  },
  rowTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  likedRowTitle: {
    color: colors.textAccent,
  },
  rowPyeong: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  rowCaption: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  heartBox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likeRowHeartBox,
    height: sizes.likeRowHeartBox,
  },
  heart: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
});
