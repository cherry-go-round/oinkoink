import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/apiError';
import { Button } from '@/components/Button';
import { SearchField } from '@/components/SearchField';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  DEFAULT_PLACE_LABELS,
  getInitialPlaceForm,
  PLACE_LABEL_MAX_LENGTH,
} from '../commuteDisplay';
import { usePlaceSearch } from '../hooks/usePlaceSearch';
import type { MemberPlace, PlaceCandidate, PlaceSaveRequest } from '../types';

/** 처음 저장할 때 보이는 고지(명세 U6~U10 「개인정보 고지」) */
const PRIVACY_NOTICE =
  '입력한 장소는 출퇴근 시간 계산에만 쓰고, 경로를 찾을 때 좌표만 TMAP에 보내요. 편집에서 언제든 고치거나 지울 수 있어요.';

interface PlaceAddSheetProps {
  /** 이미 쓴 칩 이름. 같은 이름은 고를 수 없다. 고치기면 그 장소의 이름은 빼고 넘긴다 */
  usedLabels: string[];
  /** 고칠 장소(-637). 있으면 이름·위치를 채워 열고, 저장은 U8이다 */
  editingPlace?: MemberPlace | null;
  /** 고치기에서 「이 장소 지우기」를 눌렀다. 시트가 닫힌 뒤 지우기 확인을 띄운다 */
  onDeleteRequest?: () => void;
  /** 저장한 장소가 하나도 없으면 고지를 보인다 */
  isFirstPlace: boolean;
  onSave: (request: PlaceSaveRequest) => Promise<MemberPlace>;
  isSaving: boolean;
  onSaved: (place: MemberPlace) => void;
  onClose: () => void;
}

/**
 * 내 장소 추가·고치기 시트(U10 찾기 → U7·U8 저장, -627·-637). 칩 이름을 고르고, 이름으로 장소를 찾아 하나를 고른 뒤 저장한다.
 * 처음 저장이면 저장 버튼 위에 개인정보 고지를 보이고 「확인하고 저장」으로 바꾼다.
 * 고치기면 지금 이름·위치가 골라진 채로 열리고, 아래에 「이 장소 지우기」가 있다.
 */
export function PlaceAddSheet({
  usedLabels,
  editingPlace = null,
  onDeleteRequest,
  isFirstPlace,
  onSave,
  isSaving,
  onSaved,
  onClose,
}: PlaceAddSheetProps) {
  const insets = useSafeAreaInsets();
  const [initialForm] = useState(() => getInitialPlaceForm(usedLabels, editingPlace));
  const [presetLabel, setPresetLabel] = useState<string | null>(initialForm.presetLabel);
  const [customLabel, setCustomLabel] = useState(initialForm.customLabel);
  const [queryText, setQueryText] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [candidate, setCandidate] = useState<PlaceCandidate | null>(initialForm.candidate);
  const [saveError, setSaveError] = useState<string | null>(null);
  const search = usePlaceSearch(submittedQuery);

  const label = (presetLabel ?? customLabel).trim();
  const isLabelUsed = usedLabels.includes(label);
  const canSave = label.length > 0 && !isLabelUsed && candidate != null && !isSaving;

  async function handleSave(close: () => void) {
    if (!candidate || !canSave) {
      return;
    }
    setSaveError(null);
    try {
      const place = await onSave({
        label,
        name: candidate.name,
        address: candidate.address,
        latitude: candidate.latitude,
        longitude: candidate.longitude,
      });
      onSaved(place);
      close();
    } catch (error) {
      setSaveError(
        error instanceof ApiError && error.status === 409
          ? error.message
          : '저장하지 못했어요. 다시 시도해 주세요.',
      );
    }
  }

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="장소 추가 닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[24] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{editingPlace ? '장소 고치기' : '장소 추가'}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              onPress={close}
              style={styles.closeButton}
            >
              <Text style={styles.closeLabel}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.sectionTitle}>이름</Text>
            <View style={styles.labelRow}>
              {DEFAULT_PLACE_LABELS.map((option) => {
                const isUsed = usedLabels.includes(option);
                const isSelected = presetLabel === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected, disabled: isUsed }}
                    disabled={isUsed}
                    onPress={() => setPresetLabel(option)}
                    style={[
                      styles.chip,
                      isSelected && styles.selectedChip,
                      isUsed && styles.usedChip,
                    ]}
                  >
                    <Text style={isSelected ? styles.selectedChipLabel : styles.chipLabel}>
                      {isUsed ? `${option}(저장됨)` : option}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: presetLabel == null }}
                onPress={() => setPresetLabel(null)}
                style={[styles.chip, presetLabel == null && styles.selectedChip]}
              >
                <Text style={presetLabel == null ? styles.selectedChipLabel : styles.chipLabel}>
                  직접 입력
                </Text>
              </Pressable>
            </View>
            {presetLabel == null ? (
              <TextInput
                value={customLabel}
                onChangeText={setCustomLabel}
                maxLength={PLACE_LABEL_MAX_LENGTH}
                placeholder="예: 본가, 헬스장"
                placeholderTextColor={colors.iconInactive}
                style={styles.input}
                accessibilityLabel="장소 이름"
              />
            ) : null}
            {isLabelUsed ? <Text style={styles.error}>이미 쓰고 있는 이름이에요.</Text> : null}

            <Text style={styles.sectionTitle}>위치</Text>
            <SearchField
              value={queryText}
              onChangeText={setQueryText}
              onSubmit={() => setSubmittedQuery(queryText)}
              onClear={() => {
                setQueryText('');
                setSubmittedQuery('');
              }}
              placeholder="회사·학교·역 이름으로 찾기"
            />
            {candidate && !search.data?.some((place) => isSamePlace(place, candidate)) ? (
              <View style={[styles.result, styles.selectedResult]}>
                <Text style={styles.resultName}>{candidate.name}</Text>
                <Text style={styles.meta}>
                  {['지금 고른 위치', candidate.address].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ) : null}
            {search.isLoading ? <Text style={styles.meta}>찾고 있어요…</Text> : null}
            {search.error ? <Text style={styles.error}>지금은 검색할 수 없어요.</Text> : null}
            {search.data && search.data.length === 0 ? (
              <Text style={styles.meta}>찾은 장소가 없어요. 다른 이름으로 찾아 보세요.</Text>
            ) : null}
            {search.data?.map((place) => {
              const isSelected = candidate != null && isSamePlace(place, candidate);
              return (
                <Pressable
                  key={`${place.name}-${place.latitude}-${place.longitude}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setCandidate(place)}
                  style={[styles.result, isSelected && styles.selectedResult]}
                >
                  <Text style={styles.resultName}>{place.name}</Text>
                  <Text style={styles.meta}>
                    {[place.category, place.address].filter(Boolean).join(' · ')}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {isFirstPlace ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{PRIVACY_NOTICE}</Text>
            </View>
          ) : null}
          {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
          <Button
            label={isFirstPlace ? '확인하고 저장' : '저장'}
            size="medium"
            isDisabled={!canSave}
            onPress={() => handleSave(close)}
          />
          {editingPlace && onDeleteRequest ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onDeleteRequest();
                close();
              }}
              hitSlop={spacing[8]}
              style={styles.deleteButton}
            >
              <Text style={styles.deleteLabel}>이 장소 지우기</Text>
            </Pressable>
          ) : null}
        </>
      )}
    </SheetModal>
  );
}

/** 같은 장소인지는 좌표로 본다(검색 결과에는 id가 없다) */
function isSamePlace(a: PlaceCandidate, b: PlaceCandidate): boolean {
  return a.latitude === b.latitude && a.longitude === b.longitude;
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '90%',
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing[8],
  },
  title: {
    ...textStyles.title18Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.closeButton,
    height: sizes.closeButton,
  },
  closeLabel: {
    ...textStyles.symbol22Regular,
    color: colors.textSecondary,
  },
  body: {
    gap: spacing[8],
    paddingBottom: spacing[8],
  },
  sectionTitle: {
    ...textStyles.body14Bold,
    marginTop: spacing[4],
    color: colors.textPrimary,
  },
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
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
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  usedChip: {
    backgroundColor: colors.actionDisabled,
  },
  chipLabel: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  selectedChipLabel: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
  input: {
    ...textStyles.body16Regular,
    height: sizes.searchFieldHeight,
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
    color: colors.textPrimary,
  },
  result: {
    gap: fineSpacing[2],
    padding: spacing[12],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
  },
  selectedResult: {
    borderColor: colors.textAccent,
    backgroundColor: colors.surfaceSelected,
  },
  resultName: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  error: {
    ...textStyles.caption12Regular,
    color: colors.statusError,
  },
  notice: {
    padding: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  noticeText: {
    ...textStyles.caption12Regular,
    color: colors.textPrimary,
  },
  deleteButton: {
    alignSelf: 'center',
  },
  deleteLabel: {
    ...textStyles.body14Medium,
    color: colors.statusError,
  },
});
