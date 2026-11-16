import { useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SheetModal } from '@/components/SheetModal';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useStepSlide } from '@/hooks/useStepSlide';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HousePickComplex } from '../housePick';
import { DECIDE_HOUSE_LABEL, type HouseTypeOption } from '../likeEntry';

interface HousePickSheetProps {
  complexes: HousePickComplex[];
  foldedComplexes: HousePickComplex[];
  /** 접는 줄 글자. 예: 「청년 유형으로는 신청할 수 없는 주택」 */
  foldLabel: string;
  /** 단지의 주택형(금액·평·해당 여부). 주택형 찜 시트와 같은 계산이다 */
  loadHouseTypes: (complex: HousePickComplex) => Promise<HouseTypeOption[]>;
  /** 「이 주택으로 정하기」. 성공하면 true를 돌려주고 시트가 닫힌다. 실패 안내는 화면이 띄운다 */
  onDecide: (complex: HousePickComplex, houseType: string) => Promise<boolean>;
  /** 주택형을 불러오지 못했을 때 안내(토스트) */
  onMessage: (message: string) => void;
  onClose: () => void;
}

/**
 * 주택 탭 「신청할 주택 고르기」 시트(-841, Figma 05-2 확정 `2887:2156` ①·②). 시트 하나 안에서 단지 → 주택형 두 화면을
 * 바꾸고, 바뀔 때 본문이 옆으로 밀린다(24px + 페이드, 200ms, ‹는 반대). 「동작 줄이기」면 바로 바뀐다.
 * ② 화면에서 ‹·안드로이드 뒤로 가기는 단지 목록으로 돌아간다.
 */
export function HousePickSheet({
  complexes,
  foldedComplexes,
  foldLabel,
  loadHouseTypes,
  onDecide,
  onMessage,
  onClose,
}: HousePickSheetProps) {
  const insets = useSafeAreaInsets();
  const isReduceMotion = useReduceMotion();
  const [complex, setComplex] = useState<HousePickComplex | null>(null);
  const [options, setOptions] = useState<HouseTypeOption[] | null>(null);
  const [houseType, setHouseType] = useState<string | null>(null);
  const [isFoldOpen, setIsFoldOpen] = useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  // 마지막으로 누른 단지. 주택형을 받는 사이 다른 단지로 바꿨으면 늦게 온 응답을 버린다
  const loadingIdRef = useRef<string | null>(null);
  const slideStyle = useStepSlide(
    complex ? 'houseType' : 'complex',
    complex ? 1 : 0,
    isReduceMotion,
  );

  async function handleComplexPress(target: HousePickComplex) {
    const recruitUnitId = target.unit.recruitUnitId;
    loadingIdRef.current = recruitUnitId;
    setComplex(target);
    setOptions(null);
    setHouseType(null);
    try {
      const loaded = await loadHouseTypes(target);
      if (loadingIdRef.current === recruitUnitId) {
        setOptions(loaded);
      }
    } catch {
      if (loadingIdRef.current === recruitUnitId) {
        onMessage('주택형을 불러오지 못했어요. 다시 시도해 주세요.');
        goBack();
      }
    }
  }

  function goBack() {
    loadingIdRef.current = null;
    setComplex(null);
    setOptions(null);
    setHouseType(null);
  }

  async function handleDecide(close: () => void) {
    if (!complex || !houseType || isDeciding) {
      return;
    }
    setIsDeciding(true);
    const isDone = await onDecide(complex, houseType);
    setIsDeciding(false);
    if (isDone) {
      close();
    }
  }

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="신청할 주택 고르기 닫기"
      onBackPress={complex ? goBack : undefined}
      sheetStyle={[styles.sheet, { paddingBottom: spacing[20] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <Animated.View style={[styles.body, slideStyle]}>
            {complex ? (
              <>
                <View style={styles.header}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${complex.name}, 단지 목록으로`}
                    hitSlop={spacing[8]}
                    onPress={goBack}
                    style={styles.backRow}
                  >
                    <Icon name="chevron-left" size={sizes.closeIcon} color={colors.textPrimary} />
                    <Text style={styles.title} numberOfLines={1}>
                      {complex.name}
                    </Text>
                  </Pressable>
                  <Text style={styles.description}>주택형을 골라 주세요.</Text>
                </View>
                <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                  {(options ?? []).map((option) => (
                    <HouseTypeRow
                      key={option.houseType}
                      option={option}
                      isSelected={option.houseType === houseType}
                      onPress={() => setHouseType(option.houseType)}
                    />
                  ))}
                </ScrollView>
                <Button
                  label={DECIDE_HOUSE_LABEL}
                  isDisabled={!houseType || isDeciding}
                  onPress={() => void handleDecide(close)}
                />
              </>
            ) : (
              <>
                <View style={styles.header}>
                  <Text style={styles.title}>신청할 주택 고르기</Text>
                  <Text style={styles.description}>
                    먼저 단지를 고르고, 다음에 주택형을 골라요.
                  </Text>
                </View>
                <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                  {complexes.map((item) => (
                    <ComplexRow
                      key={item.unit.recruitUnitId}
                      complex={item}
                      onPress={() => void handleComplexPress(item)}
                    />
                  ))}
                  {foldedComplexes.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isFoldOpen }}
                      onPress={() => setIsFoldOpen((current) => !current)}
                      style={styles.foldRow}
                    >
                      <Text style={styles.foldLabel}>
                        {foldLabel} <Text style={styles.foldCount}>{foldedComplexes.length}</Text>
                      </Text>
                      <Icon
                        name={isFoldOpen ? 'chevron-up' : 'chevron-down'}
                        size={sizes.iconMedium}
                        color={colors.iconInactive}
                      />
                    </Pressable>
                  ) : null}
                  {isFoldOpen
                    ? foldedComplexes.map((item) => (
                        <ComplexRow key={item.unit.recruitUnitId} complex={item} onPress={null} />
                      ))
                    : null}
                </ScrollView>
              </>
            )}
          </Animated.View>
        </>
      )}
    </SheetModal>
  );
}

interface ComplexRowProps {
  complex: HousePickComplex;
  /** 누를 수 없는 줄(접힌 단지·주택형 없는 단지)은 null */
  onPress: (() => void) | null;
}

/** 단지 한 줄: 이름 + 「♥ 찜 N」, 아래 주택형·면적·호수, 오른쪽 ›. 누를 수 없으면 흐리게, › 없음 */
function ComplexRow({ complex, onPress }: ComplexRowProps) {
  const isPressable = onPress !== null && complex.isPickable;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !isPressable }}
      disabled={!isPressable}
      onPress={onPress ?? undefined}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.rowPressed,
        !isPressable && styles.disabledRow,
      ]}
    >
      <View style={styles.rowCopy}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {complex.name}
          </Text>
          {complex.likeCount > 0 ? (
            <Text style={styles.likeCount}>{`♥ 찜 ${complex.likeCount}`}</Text>
          ) : null}
        </View>
        {complex.metaText ? <Text style={styles.rowCaption}>{complex.metaText}</Text> : null}
      </View>
      {isPressable ? <Icon name="chevron-right" size={20} color={colors.iconInactive} /> : null}
    </Pressable>
  );
}

interface HouseTypeRowProps {
  option: HouseTypeOption;
  isSelected: boolean;
  onPress: () => void;
}

/**
 * 주택형 한 줄(Choice Row 꼴): 「26A · 8평」 + 금액 줄, 고른 줄만 하늘 바탕·굵은 남색·✓. 바탕·✓은 움직임 없이 바로 바뀐다.
 * 내게 해당하지 않는 주택형은 흐리게 두고 누르지 않는다(주택형 찜 시트와 같은 문구).
 */
function HouseTypeRow({ option, isSelected, onPress }: HouseTypeRowProps) {
  const label = option.pyeongText ? `${option.houseType} · ${option.pyeongText}` : option.houseType;
  const caption = option.isAvailable ? option.rentText : '내 조건으로는 신청할 수 없어요';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={caption ? `${label}, ${caption}` : label}
      accessibilityState={{ checked: isSelected, disabled: !option.isAvailable }}
      disabled={!option.isAvailable}
      onPress={onPress}
      style={[
        styles.row,
        styles.typeRow,
        isSelected && styles.selectedRow,
        !option.isAvailable && styles.disabledRow,
      ]}
    >
      <View style={styles.rowCopy}>
        <Text style={isSelected ? styles.selectedTypeLabel : styles.typeLabel}>{label}</Text>
        {caption ? <Text style={styles.rowCaption}>{caption}</Text> : null}
      </View>
      {isSelected ? <Icon name="check" size={20} color={colors.textAccent} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Figma ①·②: 손잡이(위 12) 아래 16 간격으로 제목 · 목록 · 버튼, 좌우 20
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '85%',
    paddingTop: spacing[12],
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
  body: {
    flexShrink: 1,
    gap: spacing[16],
    marginTop: spacing[16],
  },
  header: {
    gap: fineSpacing[6],
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  title: {
    ...textStyles.title22Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: spacing[8],
  },
  // 단지 줄: 연회색 면, 위아래 14 · 왼쪽 16 · 오른쪽 12, 모서리 12
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingLeft: spacing[16],
    paddingRight: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  rowPressed: {
    backgroundColor: colors.surfaceSelected,
  },
  disabledRow: {
    opacity: 0.6,
  },
  rowCopy: {
    flex: 1,
    gap: spacing[4],
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  // 시안 15 Bold → Foundations Body/14 Bold(-697)
  rowTitle: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  // 시안 12 SemiBold → Caption/12 Bold
  likeCount: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  rowCaption: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  // 주택형 줄은 오른쪽도 16
  typeRow: {
    paddingRight: spacing[16],
  },
  selectedRow: {
    backgroundColor: colors.surfaceSelected,
  },
  typeLabel: {
    ...textStyles.body16Medium,
    color: colors.textPrimary,
  },
  selectedTypeLabel: {
    ...textStyles.body16Bold,
    color: colors.textAccent,
  },
  // 접는 줄: 위 10 · 아래 4, 바탕 없음. 시안 13 Medium → Caption/12 Medium
  foldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingTop: fineSpacing[10],
    paddingBottom: spacing[4],
  },
  foldLabel: {
    ...textStyles.caption12Medium,
    flex: 1,
    color: colors.textSecondary,
  },
  foldCount: {
    color: colors.textMuted,
  },
});
