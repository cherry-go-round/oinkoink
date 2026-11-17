import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { clearFilterGroup, toggleValueInSelection, type FilterGroupKey } from '../filters';
import { useNoticeCount } from '../hooks/useNoticeCount';
import {
  AGENCY_LABELS,
  APPLICANT_TYPE_LABELS,
  FILTER_GROUP_TITLES,
  FILTER_MULTI_SELECT_HINT,
  SUPPLY_TYPE_LABELS,
} from '../labels';
import type { NoticeFilters, NoticeStatusTab } from '../types';
import { FilterChoiceChips } from './FilterChoiceChips';

interface FilterGroupSheetProps {
  group: FilterGroupKey;
  /** 건수를 셀 목록 탭 */
  statusTab: NoticeStatusTab;
  /** 「스크랩만 보기」가 켜져 있으면 건수를 세지 않는다(A13은 전체 공고를 센다, -797) */
  isScrapOnly: boolean;
  initialFilters: NoticeFilters;
  onApply: (filters: NoticeFilters) => void;
  onClose: () => void;
}

/**
 * 칩별 필터 시트(Figma 11/12 `2059:775`, -708). 누른 칩의 항목만 담고, 핸들을 끌어 내려 닫을 수 있다.
 * 열 때 지금 필터로 시작하는 임시 선택이라, 바깥을 누르거나 내려서 닫으면 바꾼 값은 버린다.
 * 「공고 n건 보기」로만 적용하고, 「초기화」는 이 항목 선택만 비운다. 건수는 고를 때마다 A13으로 다시 센다.
 */
export function FilterGroupSheet({
  group,
  statusTab,
  isScrapOnly,
  initialFilters,
  onApply,
  onClose,
}: FilterGroupSheetProps) {
  const insets = useSafeAreaInsets();
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const { data: count } = useNoticeCount(statusTab, draftFilters, !isScrapOnly);

  function renderChoices() {
    switch (group) {
      case 'applicant':
        return (
          <FilterChoiceChips
            labels={APPLICANT_TYPE_LABELS}
            selected={draftFilters.applicantTypes}
            onToggle={(value) =>
              setDraftFilters((previous) => ({
                ...previous,
                applicantTypes: toggleValueInSelection(previous.applicantTypes, value),
              }))
            }
          />
        );
      case 'supply':
        return (
          <FilterChoiceChips
            labels={SUPPLY_TYPE_LABELS}
            selected={draftFilters.supplyTypes}
            onToggle={(value) =>
              setDraftFilters((previous) => ({
                ...previous,
                supplyTypes: toggleValueInSelection(previous.supplyTypes, value),
              }))
            }
          />
        );
      case 'agency':
        return (
          <FilterChoiceChips
            labels={AGENCY_LABELS}
            selected={draftFilters.agencies}
            onToggle={(value) =>
              setDraftFilters((previous) => ({
                ...previous,
                agencies: toggleValueInSelection(previous.agencies, value),
              }))
            }
          />
        );
    }
  }

  return (
    <SheetModal
      isDraggable
      onClose={onClose}
      backdropLabel={`${FILTER_GROUP_TITLES[group]} 필터 닫기`}
      sheetStyle={[styles.sheet, { paddingBottom: spacing[16] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.group}>
            <View style={styles.header}>
              <Text style={styles.title}>{FILTER_GROUP_TITLES[group]}</Text>
              <Text style={styles.hint}>{FILTER_MULTI_SELECT_HINT}</Text>
            </View>
            {renderChoices()}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            hitSlop={spacing[8]}
            onPress={close}
            style={styles.closeButton}
          >
            <Icon name="x" size={sizes.closeIcon} color={colors.textSecondary} />
          </Pressable>
          <View style={styles.footer}>
            <View style={styles.resetButton}>
              <Button
                label="초기화"
                variant="light"
                onPress={() => setDraftFilters((previous) => clearFilterGroup(previous, group))}
              />
            </View>
            <View style={styles.applyButton}>
              <Button
                label={count !== null ? `공고 ${count}건 보기` : '공고 보기'}
                onPress={() => onApply(draftFilters)}
              />
            </View>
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
    gap: spacing[24],
    paddingTop: sizes.sheetDragZoneHeight,
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[20],
    borderTopRightRadius: radius[20],
    backgroundColor: colors.surface,
  },
  group: {
    gap: spacing[8],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    // 오른쪽 위 닫기 버튼과 겹치지 않게 비운다.
    paddingRight: sizes.closeIcon + spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  hint: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  // Figma: 시트 오른쪽 20, 위 26에 24 크기 X.
  closeButton: {
    position: 'absolute',
    top: sizes.sheetCloseTop,
    right: spacing[20],
    zIndex: 2,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  resetButton: {
    width: sizes.sheetResetButtonWidth,
  },
  applyButton: {
    flex: 1,
  },
});
