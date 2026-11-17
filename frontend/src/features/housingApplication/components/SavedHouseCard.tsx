import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import type { MenuAnchor } from '@/components/ProgressEditMenu';
import { openSavedHouseNextStep } from '@/features/houseLike/navigation';
import type { SavedHouseItem } from '@/features/houseLike/types';
import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getAsOfDate } from '@/utils/date';

import { useSavedHouseCardDetail } from '../hooks/useSavedHouseCardDetail';
import {
  getSavedHouseMainAction,
  getSavedHouseName,
  getSavedHouseReceiptLine,
  getSavedHouseRentText,
} from '../savedHouseCard';
import { AgencyLogo } from './AgencyLogo';
import { SavedHouseMenu, type SavedHouseMenuAction } from './SavedHouseMenu';

interface SavedHouseCardProps {
  item: SavedHouseItem;
  /** F6 `asOf`. D-day 기준 */
  asOf: string;
  /** ⋮ 「목록에서 삭제」. 화면이 확인 창을 띄운다 */
  onRemovePress: (item: SavedHouseItem) => void;
  /** 신청 페이지를 열지 못했을 때 */
  onOpenError: (message: string) => void;
}

/**
 * 신청 관리 「신청 전」 카드(Figma 08 세 탭 확정 `2478:2854`, -795). 신청 기록이 아직 없는 공고의 신청할 주택(F6)이다.
 * 공고명·⋮ / 신청할 주택(주택 줄·금액) / 접수 기간·D-day / 접수 상태별 주요 버튼.
 * 카드 어디를 눌러도 공고 상세로 간다. 주택 줄은 따로 누르지 않고, 주택 상세는 ⋮ 「주택 상세 보기」로 간다.
 */
export function SavedHouseCard({ item, asOf, onRemovePress, onOpenError }: SavedHouseCardProps) {
  const moreButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const detail = useSavedHouseCardDetail(item.noticeId, item.recruitUnitId, item.houseType);
  const rentText = getSavedHouseRentText(detail.like);
  const receiptLine = getSavedHouseReceiptLine(item, asOf, detail.receipt, getAsOfDate(asOf));
  const mainAction = getSavedHouseMainAction(detail.receipt, detail.applyUrl !== null);

  function openNotice(tab?: 'houses' | 'schedule') {
    router.push({
      pathname: '/announcements/[id]',
      params: { id: item.noticeId, ...(tab ? { tab } : {}) },
    });
  }

  function openMenu() {
    moreButtonRef.current?.measureInWindow((x, y, width, height) => {
      setMenuAnchor({ x, y, width, height });
    });
  }

  function handleMenuSelect(action: SavedHouseMenuAction) {
    setMenuAnchor(null);
    switch (action) {
      case 'NOTICE':
        openNotice();
        return;
      case 'HOUSE':
        router.push({
          pathname: '/announcements/[id]/houses/[unitId]',
          params: { id: item.noticeId, unitId: item.recruitUnitId },
        });
        return;
      case 'CHANGE':
        // 주택 탭에서 다른 주택을 「이 주택으로 정하기」로 바꾼다(F4)
        openNotice('houses');
        return;
      case 'REMOVE':
        onRemovePress(item);
        return;
    }
  }

  return (
    // 카드 어디를 눌러도 공고 상세. 안에 ⋮·주요 버튼이 있어 카드는 접근성 요소로 묶지 않고 공고명을 링크로 둔다.
    <Pressable accessible={false} onPress={() => openNotice()} style={styles.container}>
      <View style={styles.titleRow}>
        <AgencyLogo agency={item.agency} />
        <Text
          accessibilityRole="link"
          accessibilityHint="공고 상세로 이동"
          onPress={() => openNotice()}
          style={styles.title}
          numberOfLines={1}
        >
          {item.noticeTitle}
        </Text>
        {item.corrected && <Badge label="정정" tone="error" />}
        <Pressable
          ref={moreButtonRef}
          accessibilityRole="button"
          accessibilityLabel="더보기"
          accessibilityState={{ expanded: menuAnchor !== null }}
          hitSlop={spacing[12]}
          onPress={openMenu}
        >
          <Icon name="ellipsis-vertical" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.house}>
        <Text style={styles.houseLabel}>신청할 주택</Text>
        <Text style={styles.houseName} numberOfLines={1}>
          {getSavedHouseName(detail.like, item.houseType)}
        </Text>
        {rentText !== null && <Text style={styles.rent}>{rentText}</Text>}
      </View>

      <Text style={styles.receipt}>
        {receiptLine.period !== null && `${receiptLine.period} · `}
        <Text
          style={[
            styles.receiptStatus,
            receiptLine.tone === 'urgent' && styles.receiptUrgent,
            receiptLine.tone === 'muted' && styles.receiptMuted,
          ]}
        >
          {receiptLine.status}
        </Text>
      </Text>

      {mainAction !== null && (
        <Button
          label={mainAction.label}
          variant={mainAction.variant}
          size="card"
          onPress={() =>
            openSavedHouseNextStep(mainAction.kind, item.noticeId, detail.applyUrl, onOpenError)
          }
        />
      )}

      {menuAnchor !== null && (
        <SavedHouseMenu
          anchor={menuAnchor}
          onSelect={handleMenuSelect}
          onClose={() => setMenuAnchor(null)}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Figma 흰 카드 + 그림자(모서리 20). 진행 중·종료 카드와 같다.
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textAccent,
  },
  house: {
    gap: fineSpacing[2],
  },
  houseLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  houseName: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  rent: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  receipt: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  receiptStatus: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  receiptUrgent: {
    color: colors.statusError,
  },
  receiptMuted: {
    color: colors.textSecondary,
  },
});
