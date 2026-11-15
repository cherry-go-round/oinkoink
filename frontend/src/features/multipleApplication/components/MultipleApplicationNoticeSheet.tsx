import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { LinkLabel } from '@/components/LinkLabel';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getNoticeSheetContent, type NoticeBar } from '../cardBar';

// Figma 시트 아래 여백(34)과 정보 상자 왼쪽 이름 칸 너비(128, `2657:4843`)
const SHEET_BOTTOM_PADDING = 34;
const INFO_LABEL_WIDTH = 128;

interface MultipleApplicationNoticeSheetProps {
  bar: NoticeBar;
  /** 「확인한 공고문 ›」. 근거 시트(A8)를 연다 */
  onSourcePress: (bar: NoticeBar) => void;
  onClose: () => void;
}

/**
 * 중복신청 안내 시트(Figma 08 세 탭 확정 `2657:4769`, -795). 진행 중 카드의 붉은 바를 누르면 뜬다.
 * 「중복 신청 영향」 같은 말 대신 어떤 유형의 공고를 언제까지 신청할 수 없는지 그대로 말한다. 읽고 닫는 화면이라 버튼은 「닫기」.
 */
export function MultipleApplicationNoticeSheet({
  bar,
  onSourcePress,
  onClose,
}: MultipleApplicationNoticeSheetProps) {
  const insets = useSafeAreaInsets();
  const content = getNoticeSheetContent(bar.notice);
  const rows = [
    { label: '신청할 수 없는 유형', value: content.typeText },
    { label: '다시 신청할 수 있는 때', value: content.reopenText },
  ].filter((row): row is { label: string; value: string } => row.value !== null);

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="중복신청 안내 닫기"
      sheetStyle={[styles.sheet, { paddingBottom: SHEET_BOTTOM_PADDING + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Image
              source={require('@/assets/icons/alert-triangle-filled.svg')}
              style={styles.alertIcon}
              accessible={false}
            />
            <Text accessibilityRole="header" style={styles.title}>
              {content.title}
            </Text>
          </View>
          <Text style={styles.body}>
            {content.body.map((part, index) => (
              <Text key={index} style={part.isBold ? styles.bodyBold : undefined}>
                {part.text}
              </Text>
            ))}
          </Text>
          <View style={styles.info}>
            {rows.map((row) => (
              <View key={row.label} style={styles.infoRow}>
                <Text style={styles.infoLabel}>{row.label}</Text>
                <Text style={styles.infoValue}>{row.value}</Text>
              </View>
            ))}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>확인한 공고문</Text>
              <Pressable
                accessibilityRole="link"
                hitSlop={spacing[8]}
                onPress={() => onSourcePress(bar)}
                style={styles.infoLink}
              >
                <LinkLabel label={content.sourceText} style={styles.infoLinkLabel} />
              </Pressable>
            </View>
            {content.regionNote !== null && (
              <Text style={styles.regionNote}>{content.regionNote}</Text>
            )}
          </View>
          <Button label="닫기" onPress={close} />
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
    gap: spacing[16],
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
    borderRadius: radius[2],
    backgroundColor: colors.sheetHandle,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  alertIcon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  title: {
    ...textStyles.title18Bold,
    flex: 1,
    color: colors.textAccent,
  },
  body: {
    ...textStyles.body14Regular,
    color: colors.textPrimary,
  },
  bodyBold: {
    ...textStyles.body14Bold,
  },
  info: {
    gap: spacing[16],
    paddingVertical: fineSpacing[18],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  infoRow: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  infoLabel: {
    ...textStyles.caption12Regular,
    width: INFO_LABEL_WIDTH,
    color: colors.textSecondary,
  },
  infoValue: {
    ...textStyles.caption12Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  infoLink: {
    flex: 1,
  },
  infoLinkLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  regionNote: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
