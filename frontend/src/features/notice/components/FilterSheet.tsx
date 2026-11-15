import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getRegionLabel } from '@/utils/region/region';

import { clearDetailFilters, toggleValueInSelection } from '../filters';
import { useNoticeCount } from '../hooks/useNoticeCount';
import {
  AGENCY_LABELS,
  APPLICANT_TYPE_LABELS,
  FILTER_MULTI_SELECT_HINT,
  SUPPLY_TYPE_LABELS,
} from '../labels';
import type { NoticeFilters, NoticeStatusTab } from '../types';
import { FilterChoiceChips } from './FilterChoiceChips';

interface FilterSheetProps {
  /** 건수를 셀 목록 탭 */
  statusTab: NoticeStatusTab;
  /** 「스크랩만 보기」가 켜져 있으면 건수를 세지 않는다(A13은 전체 공고를 센다, -797) */
  isScrapOnly: boolean;
  initialFilters: NoticeFilters;
  onApply: (filters: NoticeFilters) => void;
  onRegionChangePress: () => void;
  onClose: () => void;
  /** 이 시트 위에 띄울 시트(관심 지역 시트). iOS는 Modal을 형제로 두 개 띄우지 못해 안에 넣는다. */
  children?: ReactNode;
}

/**
 * 전체 필터 시트(Figma `358:111`·`358:279`). 열 때마다 새로 그려지므로 닫으면 고르던 내용은 버려진다.
 * '공고 n건 보기'를 눌러야 목록에 반영된다. 건수는 고를 때마다 A13으로 받는다.
 * 선택지는 labels의 전체 코드를 항상 보여 주고, 공고가 없는 값은 건수 0으로 알린다.
 * 지역은 시트 안에서 고르지 않는다. 바꾸면 바로 저장되는 관심 지역이라 매번 initialFilters.regions를 따른다.
 */
export function FilterSheet({
  statusTab,
  isScrapOnly,
  initialFilters,
  onApply,
  onRegionChangePress,
  onClose,
  children,
}: FilterSheetProps) {
  const insets = useSafeAreaInsets();
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  // 시트를 연 뒤 관심 지역을 바꿔도 요약·건수·적용 값이 바뀐 지역을 쓰게 한다(-647).
  const currentFilters: NoticeFilters = { ...draftFilters, regions: initialFilters.regions };
  const { data: count } = useNoticeCount(statusTab, currentFilters, !isScrapOnly);

  const regionSummary = currentFilters.regions.map(getRegionLabel).join(' · ');

  return (
    <Modal animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          { paddingTop: spacing[16] + insets.top, paddingBottom: spacing[24] + insets.bottom },
        ]}
      >
        <View style={styles.header}>
          <Text style={styles.title}>전체 필터</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            hitSlop={spacing[8]}
            onPress={onClose}
            style={styles.closeButton}
          >
            <Icon name="x" size={24} color={colors.textSecondary} />
          </Pressable>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          <FilterGroup title="지역" description="관심 지역 기준">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="관심 지역 변경"
              onPress={onRegionChangePress}
              style={styles.regionRow}
            >
              <Text style={styles.regionLabel}>{regionSummary}</Text>
              <LinkLabel label="변경" style={styles.regionAction} />
            </Pressable>
          </FilterGroup>

          <FilterGroup title="신청대상" description={FILTER_MULTI_SELECT_HINT}>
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
          </FilterGroup>

          <FilterGroup title="공급유형" description={FILTER_MULTI_SELECT_HINT}>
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
          </FilterGroup>

          <FilterGroup title="공급주체" description={FILTER_MULTI_SELECT_HINT}>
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
          </FilterGroup>
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.resetButton}>
            <Button
              label="초기화"
              variant="light"
              onPress={() => setDraftFilters((previous) => clearDetailFilters(previous))}
            />
          </View>
          <View style={styles.applyButton}>
            <Button
              // 세는 중에는 숫자를 비워 둔다.
              label={count !== null ? `공고 ${count}건 보기` : '공고 보기'}
              onPress={() => onApply(currentFilters)}
            />
          </View>
        </View>
      </View>
      {children}
    </Modal>
  );
}

interface FilterGroupProps {
  title: string;
  description: string;
  children: ReactNode;
}

function FilterGroup({ title, description, children }: FilterGroupProps) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHeader}>
        <Text style={styles.groupTitle}>{title}</Text>
        <Text style={styles.groupDescription}>{description}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing[16],
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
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
  body: {
    flex: 1,
  },
  bodyContent: {
    gap: spacing[16],
  },
  group: {
    gap: spacing[8],
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  groupTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  groupDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    paddingVertical: spacing[12],
    paddingLeft: spacing[16],
    paddingRight: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  regionLabel: {
    ...textStyles.body14Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  regionAction: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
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
