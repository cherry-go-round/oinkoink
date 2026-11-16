import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/apiError';
import { Button } from '@/components/Button';
import { fieldTextStyle } from '@/components/form/FieldBox';
import { Icon } from '@/components/Icon';
import { SearchField } from '@/components/SearchField';
import { SheetModal } from '@/components/SheetModal';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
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

/** 검색어를 치다 멈춘 뒤 찾기까지 */
const SEARCH_DELAY_MS = 300;
/**
 * 검색 결과는 위에서 이만큼만 보인다(카카오 정확도 순, Figma `2911:2312`). 서버는 10개까지 주지만
 * 다 그리면 세로 800 폰에서 시트(최대 90%)를 넘어 시트 안이 스크롤된다(-843).
 */
const VISIBLE_RESULT_LIMIT = 4;

interface PlaceAddSheetProps {
  /** 이미 쓴 칩 이름. 같은 이름은 고를 수 없다. 수정이면 그 장소의 이름은 빼고 넘긴다 */
  usedLabels: string[];
  /** 고칠 장소(-637). 있으면 「장소 수정」으로 이름·위치를 채워 열고, 저장은 U8이다 */
  editingPlace?: MemberPlace | null;
  /** 수정에서 「삭제」를 눌렀다. 시트가 닫힌 뒤 지우기 확인을 띄운다 */
  onDeleteRequest?: () => void;
  onSave: (request: PlaceSaveRequest) => Promise<MemberPlace>;
  isSaving: boolean;
  onSaved: (place: MemberPlace) => void;
  onClose: () => void;
}

/**
 * 내 장소 추가·수정 시트(U10 찾기 → U7·U8 저장, -627·-637, Figma 제안 A·B·C `2181:442` -746).
 * 이름 칩을 고르고, 위치를 찾아 라디오 카드로 하나 고른 뒤 저장한다.
 * 수정이면 지금 이름·위치로 열리고, 위치는 「변경」을 누르면 찾기칸이 나온다. 아래 「삭제」 · 「저장」.
 */
export function PlaceAddSheet({
  usedLabels,
  editingPlace = null,
  onDeleteRequest,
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
  const [isChangingLocation, setIsChangingLocation] = useState(editingPlace == null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const search = usePlaceSearch(submittedQuery);
  const keyboardHeight = useKeyboardHeight();

  // 치는 동안 0.3초 멈추면 찾는다(검색 키를 누르면 바로).
  useEffect(() => {
    const timer = setTimeout(() => setSubmittedQuery(queryText), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [queryText]);

  const isEditing = editingPlace != null;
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
      backdropLabel={isEditing ? '장소 수정 닫기' : '장소 추가 닫기'}
      // 키보드가 올라오면 시트를 키보드 위로 띄운다(폰 키보드와 겹치지 않게)
      sheetStyle={[
        styles.sheet,
        {
          paddingBottom:
            keyboardHeight > 0 ? keyboardHeight + spacing[12] : spacing[20] + insets.bottom,
        },
      ]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{isEditing ? '장소 수정' : '장소 추가'}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              hitSlop={spacing[8]}
              onPress={close}
              style={styles.closeButton}
            >
              <Icon name="x" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <View style={styles.group}>
              <Text style={styles.groupTitle}>이름</Text>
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
                      <Text
                        style={[
                          isSelected ? styles.selectedChipLabel : styles.chipLabel,
                          isUsed && styles.usedChipLabel,
                        ]}
                      >
                        {/* 이미 있는 이름은 글자 그대로 흐리게만 둔다. 「저장됨」은 주택 저장 배지와 헷갈려 붙이지 않는다(-781) */}
                        {option}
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
                <View style={styles.labelBox}>
                  <TextInput
                    value={customLabel}
                    onChangeText={setCustomLabel}
                    maxLength={PLACE_LABEL_MAX_LENGTH}
                    autoFocus
                    placeholder="예: 본가, 헬스장"
                    placeholderTextColor={colors.textMuted}
                    returnKeyType="done"
                    accessibilityLabel="장소 이름"
                    style={styles.labelInput}
                  />
                  <Text style={styles.labelCount}>
                    {`${customLabel.length}/${PLACE_LABEL_MAX_LENGTH}`}
                  </Text>
                </View>
              ) : null}
              {isLabelUsed ? <Text style={styles.error}>이미 쓰고 있는 이름이에요.</Text> : null}
            </View>

            <View style={styles.group}>
              <Text style={styles.groupTitle}>위치</Text>
              {isChangingLocation ? (
                <>
                  <View style={styles.searchField}>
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
                  </View>
                  {search.isLoading ? <Text style={styles.meta}>찾고 있어요…</Text> : null}
                  {search.error ? <Text style={styles.error}>지금은 검색할 수 없어요.</Text> : null}
                  {search.data && search.data.length === 0 ? (
                    <Text style={styles.meta}>찾은 장소가 없어요. 다른 이름으로 찾아 보세요.</Text>
                  ) : null}
                  {search.data?.slice(0, VISIBLE_RESULT_LIMIT).map((place) => (
                    <PlaceResultRow
                      key={`${place.name}-${place.latitude}-${place.longitude}`}
                      name={place.name}
                      detail={[place.category, place.address].filter(Boolean).join(' · ')}
                      isSelected={candidate != null && isSamePlace(place, candidate)}
                      onPress={() => setCandidate(place)}
                    />
                  ))}
                </>
              ) : candidate ? (
                <View style={styles.currentPlace}>
                  <View style={styles.currentPlaceText}>
                    <Text style={styles.currentPlaceName} numberOfLines={1}>
                      {candidate.name}
                    </Text>
                    {candidate.address ? (
                      <Text style={styles.meta} numberOfLines={1}>
                        {candidate.address}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="위치 변경"
                    hitSlop={spacing[12]}
                    onPress={() => setIsChangingLocation(true)}
                  >
                    <Text style={styles.changeLabel}>변경</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </ScrollView>
          {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
          {isEditing && onDeleteRequest ? (
            <View style={styles.buttonRow}>
              <View style={styles.deleteButton}>
                <Button
                  label="삭제"
                  variant="light"
                  onPress={() => {
                    onDeleteRequest();
                    close();
                  }}
                />
              </View>
              <View style={styles.saveButton}>
                <Button label="저장" isDisabled={!canSave} onPress={() => handleSave(close)} />
              </View>
            </View>
          ) : (
            <Button label="저장" isDisabled={!canSave} onPress={() => handleSave(close)} />
          )}
        </>
      )}
    </SheetModal>
  );
}

interface PlaceResultRowProps {
  name: string;
  detail: string;
  isSelected: boolean;
  onPress: () => void;
}

/**
 * 찾은 장소 하나(Figma 제안 B, 앱 Selectable Row 규칙). 고른 줄만 하늘 바탕 + 굵은 남색 이름 + 오른쪽 ✓이고,
 * 고르지 않은 줄에는 표시가 없다.
 */
function PlaceResultRow({ name, detail, isSelected, onPress }: PlaceResultRowProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[styles.result, isSelected && styles.selectedResult]}
    >
      <View style={styles.resultText}>
        <Text
          style={[styles.resultName, isSelected && styles.selectedResultName]}
          numberOfLines={1}
        >
          {name}
        </Text>
        {detail ? (
          <Text style={styles.resultDetail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {isSelected ? <Icon name="check" size={20} color={colors.textAccent} /> : null}
    </Pressable>
  );
}

/** 같은 장소인지는 좌표로 본다(검색 결과에는 id가 없다) */
function isSamePlace(a: PlaceCandidate, b: PlaceCandidate): boolean {
  return a.latitude === b.latitude && a.longitude === b.longitude;
}

const styles = StyleSheet.create({
  // Figma 제안 시트(「신청 유형 바꾸기」 시트와 같은 짜임): 사이 20, 위 8, 좌우 20
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '90%',
    gap: spacing[20],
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
    gap: spacing[8],
  },
  // 고르는 시트 제목은 Title/18(확정 메모 「바텀시트 제목」)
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
  form: {
    gap: spacing[24],
  },
  group: {
    gap: fineSpacing[10],
  },
  groupTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
  },
  // 출퇴근 칸 장소 칩과 같은 모양: 연파랑, 고르면 남색
  chip: {
    justifyContent: 'center',
    height: sizes.chipHeight,
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  selectedChip: {
    backgroundColor: colors.textAccent,
  },
  usedChip: {
    backgroundColor: colors.bgSubtle,
  },
  chipLabel: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  selectedChipLabel: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
  usedChipLabel: {
    color: colors.iconInactive,
  },
  // 직접 입력 칸(Figma 제안 D): 아래 위치 검색창과 같은 연회색 둥근 칸 44, 테두리 없음, 오른쪽 글자 수
  labelBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    height: sizes.searchFieldHeight,
    paddingHorizontal: spacing[16],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  labelCount: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  // Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 줄 높이를 뺀다(아이디 입력과 같음)
  labelInput: {
    fontFamily: fieldTextStyle.fontFamily,
    fontSize: fieldTextStyle.fontSize,
    letterSpacing: fieldTextStyle.letterSpacing,
    color: fieldTextStyle.color,
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
  },
  // 공용 검색창은 flex: 1이라 세로 스크롤 안에서 높이가 눌린다. 가로 줄 높이 44로 감싼다
  searchField: {
    flexDirection: 'row',
    height: sizes.searchFieldHeight,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  selectedResult: {
    backgroundColor: colors.surfaceSelected,
  },
  resultText: {
    flex: 1,
    gap: fineSpacing[2],
  },
  resultName: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  selectedResultName: {
    color: colors.textAccent,
  },
  resultDetail: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  // 수정: 지금 위치 카드 + 「변경」(Figma 제안 C)
  currentPlace: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  currentPlaceText: {
    flex: 1,
    gap: fineSpacing[2],
  },
  currentPlaceName: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  changeLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  error: {
    ...textStyles.caption12Regular,
    color: colors.statusError,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  deleteButton: {
    width: sizes.placeDeleteButtonWidth,
  },
  saveButton: {
    flex: 1,
  },
});
