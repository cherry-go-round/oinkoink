import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { Icon } from '@/components/Icon';
import { Tossface } from '@/components/Tossface';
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
 * 단지 위치 칸 아래 늘 펼쳐 두는 출퇴근 시간(-627, Figma 제안 D·E `2174:281`·`2174:361` -746). 저장한 장소가 없으면
 * 장소 추가를 권하고, 있으면 장소 칩과 고른 장소까지의 경로 카드를 보인다. 경로 카드의 「수정」에서 이름·위치를
 * 고치거나 지운다(-637).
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
        <View style={styles.emptyRow}>
          <Tossface name="briefcase" size={28} />
          <View style={styles.emptyText}>
            <Text style={styles.emptyTitle}>회사·학교를 넣으면 걸리는 시간을 알려 드려요</Text>
            <Text style={styles.meta}>저장한 장소는 다른 단지에서도 그대로 써요</Text>
          </View>
        </View>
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
              onPress={() => setSelectedPlaceId(place.placeId)}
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
            style={[styles.chip, styles.addChip]}
          >
            <Icon name="plus" size={16} color={colors.textPrimary} />
            <Text style={styles.chipLabel}>장소 추가</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {selectedPlace ? (
        <CommuteRouteCard
          place={selectedPlace}
          origin={origin}
          onEditPress={() => setEditingPlace(selectedPlace)}
        />
      ) : null}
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
    gap: spacing[12],
  },
  chips: {
    gap: spacing[8],
    paddingVertical: fineSpacing[2],
  },
  // 위 주변 시설 칩과 같은 모양: 연파랑, 고르면 남색(Figma 제안 E)
  chip: {
    justifyContent: 'center',
    height: sizes.chipHeight,
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  // 「장소 추가」: plus 16 + 글자(Figma 제안 E)
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingLeft: spacing[12],
  },
  selectedChip: {
    backgroundColor: colors.textAccent,
  },
  chipLabel: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  selectedChipLabel: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
  // 장소 없음(Figma 제안 D): 연회색 상자 안에 💼 그림 + 안내 + 장소 추가
  empty: {
    gap: fineSpacing[14],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
  },
  emptyText: {
    flex: 1,
    gap: fineSpacing[2],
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
  link: {
    ...textStyles.body14Medium,
    color: colors.textAccent,
  },
});
