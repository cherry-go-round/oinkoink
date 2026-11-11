import { Image } from 'expo-image';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HouseLike } from '../types';
import { getHouseTitle } from '../worldCup';

interface SavedHouseSheetProps {
  noticeTitle: string | null;
  house: HouseLike;
  /** 「접수 마감 D-12」. F6 항목을 받지 못했으면 null */
  deadlineText: string | null;
  /** 공고 신청 페이지(A14 `applyUrl`)가 있을 때만 「바로 신청하러 가기」를 보인다 */
  onApplyPress: (() => void) | null;
  onApplicationsPress: () => void;
  onBrowsePress: () => void;
}

/**
 * 04-3 저장 완료(Figma 09 `1776:879`). 「저장했어요」, 공고·주택·「저장됨」·접수 마감, 다음에 할 일
 * (바로 신청하러 가기 · 신청 관리에서 보기), 「다른 공고 더 둘러보기」. 버튼은 시트가 닫힌 뒤 화면을 옮긴다.
 */
export function SavedHouseSheet({
  noticeTitle,
  house,
  deadlineText,
  onApplyPress,
  onApplicationsPress,
  onBrowsePress,
}: SavedHouseSheetProps) {
  const insets = useSafeAreaInsets();
  // 화면을 옮기는 버튼은 시트를 먼저 닫은 뒤 옮긴다(열린 시트가 다음 화면 위에 남지 않게). 막·뒤로 가기로 닫으면 둘러보기다.
  // 시트가 닫힘 애니메이션을 시작할 때의 onClose를 부르므로, 고른 버튼은 상태가 아니라 ref로 넘긴다.
  const isApplicationsNextRef = useRef(false);

  function handleClose() {
    if (isApplicationsNextRef.current) {
      onApplicationsPress();
    } else {
      onBrowsePress();
    }
  }

  return (
    <SheetModal
      onClose={handleClose}
      backdropLabel="닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[16] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.check}>
              <Image source={require('@/assets/icons/step-check.svg')} style={styles.checkIcon} />
            </View>
            <Text style={styles.title}>저장했어요</Text>
          </View>
          <View style={styles.summary}>
            {noticeTitle ? <Text style={styles.noticeTitle}>{noticeTitle}</Text> : null}
            <Text style={styles.houseTitle}>{getHouseTitle(house)}</Text>
            <View style={styles.statusRow}>
              <Badge label="저장됨" />
              {deadlineText ? <Text style={styles.deadline}>{deadlineText}</Text> : null}
            </View>
          </View>
          <Text style={styles.sectionTitle}>다음에 할 일</Text>
          {onApplyPress ? (
            <Pressable
              accessibilityRole="button"
              onPress={onApplyPress}
              style={[styles.action, styles.primaryAction]}
            >
              <View style={styles.actionCopy}>
                <Text style={[styles.actionTitle, styles.primaryText]}>바로 신청하러 가기</Text>
                <Text style={[styles.actionCaption, styles.primaryCaption]}>
                  공고의 신청 페이지를 열어요
                </Text>
              </View>
              <Text style={[styles.chevron, styles.primaryText]}>›</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              isApplicationsNextRef.current = true;
              close();
            }}
            style={styles.action}
          >
            <View style={styles.actionCopy}>
              <Text style={styles.actionTitle}>신청 관리에서 보기</Text>
              <Text style={styles.actionCaption}>
                신청 관리 탭의 진행 중 목록에 「저장됨」으로 들어갔어요
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={close} style={styles.textButton}>
            <Text style={styles.textButtonLabel}>다른 공고 더 둘러보기</Text>
          </Pressable>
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
    gap: spacing[12],
    marginTop: spacing[8],
  },
  check: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likeBadge,
    height: sizes.likeBadge,
    borderRadius: radius.full,
    backgroundColor: colors.textAccent,
  },
  checkIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
    tintColor: colors.textInverse,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  summary: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  noticeTitle: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  houseTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  deadline: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  sectionTitle: {
    ...textStyles.body14Bold,
    marginTop: spacing[4],
    color: colors.textPrimary,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
    backgroundColor: colors.surface,
  },
  primaryAction: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  actionCopy: {
    flex: 1,
    gap: fineSpacing[2],
  },
  actionTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  actionCaption: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  primaryText: {
    color: colors.textInverse,
  },
  primaryCaption: {
    color: colors.textInverse,
    opacity: 0.8,
  },
  chevron: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  textButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.likeTouch,
  },
  textButtonLabel: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
});
