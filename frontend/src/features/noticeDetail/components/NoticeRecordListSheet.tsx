import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MenuAnchor } from '@/components/ProgressEditMenu';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import { getHouseText } from '@/features/housingApplication/cardText';
import type { ApplicationListItem, ClosedReason } from '@/features/housingApplication/types';

import { getApplicationChipLook } from '../recordChip';
import { RecordChipButton } from './RecordChipButton';
import { RecordProgressMenu } from './RecordProgressMenu';

interface NoticeRecordListSheetProps {
  applications: ApplicationListItem[];
  onStatusChange: (applicationId: string, status: HousingApplicationStatus) => void;
  onTerminate: (applicationId: string, reason: ClosedReason) => void;
  onClose: () => void;
}

interface OpenMenu {
  application: ApplicationListItem;
  anchor: MenuAnchor;
}

/**
 * 이 공고의 신청 기록이 2건 이상일 때 칩을 누르면 뜨는 시트(Figma 05 확정 `2876:2084` ②).
 * 기록마다 신청 유형과 주택형, 오른쪽에 단계 칩. 줄의 칩을 누르면 그 기록의 진행 단계 팝오버가 시트 위에 뜬다.
 * 「+ 이 공고 신청 기록 추가」는 -805에서 더한다.
 */
export function NoticeRecordListSheet({
  applications,
  onStatusChange,
  onTerminate,
  onClose,
}: NoticeRecordListSheetProps) {
  const insets = useSafeAreaInsets();
  const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="신청 기록 목록 닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[24] + insets.bottom }]}
    >
      <View style={styles.handle} />
      <Text style={styles.title}>{`이 공고의 신청 기록 ${applications.length}건`}</Text>
      <ScrollView>
        {applications.map((application, index) => (
          <RecordRow
            key={application.id}
            application={application}
            hasDivider={index > 0}
            isMenuOpen={openMenu?.application.id === application.id}
            onChipPress={(anchor) => setOpenMenu({ application, anchor })}
          />
        ))}
      </ScrollView>
      {openMenu !== null && (
        <RecordProgressMenu
          application={openMenu.application}
          anchor={openMenu.anchor}
          onStatusChange={onStatusChange}
          onTerminate={onTerminate}
          onClose={() => setOpenMenu(null)}
        />
      )}
    </SheetModal>
  );
}

interface RecordRowProps {
  application: ApplicationListItem;
  hasDivider: boolean;
  isMenuOpen: boolean;
  onChipPress: (anchor: MenuAnchor) => void;
}

/** 기록 한 줄. 위는 신청 유형(B2 `summary`), 아래는 주택형. 유형을 모르면 주택형만, 둘 다 없으면 「신청 기록」. */
function RecordRow({ application, hasDivider, isMenuOpen, onChipPress }: RecordRowProps) {
  const chipRef = useRef<View>(null);
  const houseText = application.house ? getHouseText(application.house.houseType) : null;
  const title = application.summary || houseText || '신청 기록';
  const caption = application.summary ? houseText : null;
  const look = getApplicationChipLook(application);

  function handleChipPress() {
    chipRef.current?.measureInWindow((x, y, width, height) => onChipPress({ x, y, width, height }));
  }

  return (
    <View style={[styles.row, hasDivider && styles.rowDivider]}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {caption ? <Text style={styles.rowCaption}>{caption}</Text> : null}
      </View>
      <RecordChipButton
        ref={chipRef}
        look={look}
        accessibilityLabel={`${title} ${look.label}, 진행 단계 바꾸기`}
        isExpanded={isMenuOpen}
        onPress={handleChipPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '80%',
    gap: spacing[12],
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
    backgroundColor: colors.divider,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[16],
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowText: {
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
});
