import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useMyPlaces } from '../hooks/useMyPlaces';
import type { CommuteOrigin, MemberPlace } from '../types';
import { CommuteRouteCard } from './CommuteRouteCard';
import { PlaceAddSheet } from './PlaceAddSheet';

interface CommutePanelProps {
  /** 경로 출발점(고른 단지 좌표) */
  origin: CommuteOrigin;
}

/**
 * 생활정보 「출퇴근」 칩을 고르면 보이는 칸(-627). 저장한 장소가 없으면 장소 추가를 권하고, 있으면 장소 칩과
 * 고른 장소까지의 경로 카드를 보인다. 고른 장소의 「편집」에서 이름·위치를 고치거나 지운다(-637).
 * 장소 칩을 길게 눌러도 지울 수 있다.
 */
export function CommutePanel({ origin }: CommutePanelProps) {
  const {
    data: places,
    error,
    isLoading,
    reload,
    createPlace,
    isCreating,
    updatePlace,
    isUpdating,
    deletePlace,
  } = useMyPlaces();
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [editingPlace, setEditingPlace] = useState<MemberPlace | null>(null);
  const [deletingPlace, setDeletingPlace] = useState<MemberPlace | null>(null);
  // 고치기 시트에서 「이 장소 지우기」를 누르면, 시트가 다 닫힌 뒤에 지우기 확인을 띄운다(모달 두 개가 겹치지 않게)
  const deleteAfterCloseRef = useRef<MemberPlace | null>(null);

  if (isLoading) {
    return <Text style={styles.meta}>내 장소를 불러오고 있어요…</Text>;
  }
  if (error || !places) {
    return (
      <View style={styles.message}>
        <Text style={styles.meta}>내 장소를 불러오지 못했어요.</Text>
        <Pressable accessibilityRole="button" onPress={reload} hitSlop={spacing[8]}>
          <Text style={styles.link}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }

  const selectedPlace =
    places.find((place) => place.placeId === selectedPlaceId) ?? places[0] ?? null;
  const addSheet = isAdding ? (
    <PlaceAddSheet
      usedLabels={places.map((place) => place.label)}
      isFirstPlace={places.length === 0}
      onSave={createPlace}
      isSaving={isCreating}
      onSaved={(place) => setSelectedPlaceId(place.placeId)}
      onClose={() => setIsAdding(false)}
    />
  ) : editingPlace ? (
    <PlaceAddSheet
      usedLabels={places
        .filter((place) => place.placeId !== editingPlace.placeId)
        .map((place) => place.label)}
      editingPlace={editingPlace}
      onDeleteRequest={() => {
        deleteAfterCloseRef.current = editingPlace;
      }}
      isFirstPlace={false}
      onSave={(request) => updatePlace(editingPlace.placeId, request)}
      isSaving={isUpdating}
      onSaved={(place) => setSelectedPlaceId(place.placeId)}
      onClose={() => {
        setEditingPlace(null);
        setDeletingPlace(deleteAfterCloseRef.current);
        deleteAfterCloseRef.current = null;
      }}
    />
  ) : null;

  if (places.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>회사·학교 위치를 넣으면 대중교통 시간을 알려 드려요</Text>
        <Text style={styles.meta}>저장한 장소는 다른 단지에서도 그대로 쓸 수 있어요.</Text>
        <Button label="장소 추가" size="small" onPress={() => setIsAdding(true)} />
        {addSheet}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {places.map((place) => {
          const isSelected = place.placeId === selectedPlace?.placeId;
          return (
            <Pressable
              key={place.placeId}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityHint="길게 누르면 지울 수 있어요"
              onPress={() => setSelectedPlaceId(place.placeId)}
              onLongPress={() => setDeletingPlace(place)}
              style={[styles.chip, isSelected && styles.selectedChip]}
            >
              <Text style={isSelected ? styles.selectedChipLabel : styles.chipLabel}>
                {place.label}
              </Text>
            </Pressable>
          );
        })}
        {places.length < 5 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setIsAdding(true)}
            style={styles.chip}
          >
            <Text style={styles.chipLabel}>+ 장소 추가</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {selectedPlace ? (
        <>
          <View style={styles.placeRow}>
            <Text style={[styles.meta, styles.placeText]} numberOfLines={1}>
              {`${selectedPlace.name}${selectedPlace.address ? ` · ${selectedPlace.address}` : ''}`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${selectedPlace.label} 장소 편집`}
              onPress={() => setEditingPlace(selectedPlace)}
              hitSlop={spacing[8]}
            >
              <Text style={styles.editLabel}>편집</Text>
            </Pressable>
          </View>
          <CommuteRouteCard place={selectedPlace} origin={origin} />
        </>
      ) : null}
      <Text style={styles.provider}>대중교통 정보: TMAP · 다음 평일 오전 8시 출발 기준</Text>
      {addSheet}
      {deletingPlace ? (
        <DeleteConfirmDialog
          title={`「${deletingPlace.label}」 장소를 지울까요?`}
          description="지우면 이 장소까지의 출퇴근 시간이 보이지 않아요."
          confirmLabel="지우기"
          onConfirm={() => {
            const placeId = deletingPlace.placeId;
            setDeletingPlace(null);
            if (selectedPlaceId === placeId) {
              setSelectedPlaceId(null);
            }
            deletePlace(placeId).catch(() => reload());
          }}
          onCancel={() => setDeletingPlace(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  chips: {
    gap: spacing[8],
    paddingVertical: fineSpacing[2],
  },
  chip: {
    justifyContent: 'center',
    height: sizes.chipHeight,
    paddingHorizontal: fineSpacing[14],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  selectedChip: {
    borderColor: colors.textPrimary,
    backgroundColor: colors.textPrimary,
  },
  chipLabel: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  selectedChipLabel: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
  empty: {
    gap: spacing[8],
  },
  emptyTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  message: {
    gap: fineSpacing[6],
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  placeText: {
    flex: 1,
  },
  editLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  link: {
    ...textStyles.body14Medium,
    color: colors.textAccent,
  },
  provider: {
    ...textStyles.caption11Medium,
    color: colors.textMuted,
  },
});
