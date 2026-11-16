import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { LinkLabel } from '@/components/LinkLabel';
import { SheetModal } from '@/components/SheetModal';
import { Tossface } from '@/components/Tossface';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import { getNoticeSheetContent, type NoticeBar, type NoticeTimelineStep } from '../cardBar';
import type { MultipleApplicationNoticePlace } from '../types';

// Figma 시트 아래 여백(34)
const SHEET_BOTTOM_PADDING = 34;

interface MultipleApplicationNoticeSheetProps {
  bar: NoticeBar;
  /** 카드 기록의 진행 단계. 예비입주자·당첨 상태 문장을 가른다 */
  status: HousingApplicationStatus | undefined;
  /** 문장 기준. 카드는 그 기록이, 공고 상세 내 분석(-846)은 지금 보는 공고가 주어다. 기본은 카드 */
  place?: MultipleApplicationNoticePlace;
  /** 「공고문에서 확인하기 ›」. 조항이 있는 공고의 원문 뷰어를 바로 연다 */
  onSourcePress: (bar: NoticeBar) => void;
  onClose: () => void;
}

/**
 * 중복신청 안내 시트(Figma 08 `2680:4750`, -795). 진행 중 카드의 붉은 바를 누르면 뜬다.
 * 막히는 때(❎) → 다시 신청할 수 있는 때(✅)를 순서대로 보인다. 읽고 닫는 화면이라 버튼은 「닫기」.
 */
export function MultipleApplicationNoticeSheet({
  bar,
  status,
  place = 'card',
  onSourcePress,
  onClose,
}: MultipleApplicationNoticeSheetProps) {
  const insets = useSafeAreaInsets();
  const content = getNoticeSheetContent(bar.notice, status, place);

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="중복신청 안내 닫기"
      sheetStyle={[styles.sheet, { paddingBottom: SHEET_BOTTOM_PADDING + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <Text accessibilityRole="header" style={styles.title}>
            {content.title}
          </Text>
          {content.body !== null && <Text style={styles.body}>{content.body}</Text>}
          {content.steps.length > 0 && (
            <View>
              {content.steps.map((step, index) => (
                <TimelineStep
                  key={step.kind}
                  step={step}
                  isLast={index === content.steps.length - 1}
                />
              ))}
            </View>
          )}
          {content.regionNote !== null && (
            <Text style={styles.regionNote}>{content.regionNote}</Text>
          )}
          <Pressable
            accessibilityRole="link"
            hitSlop={spacing[8]}
            onPress={() => onSourcePress(bar)}
            style={styles.sourceLink}
          >
            <LinkLabel label="공고문에서 확인하기" style={styles.sourceLinkLabel} />
          </Pressable>
          <Button label="닫기" onPress={close} />
        </>
      )}
    </SheetModal>
  );
}

/** 타임라인 한 단계. 왼쪽 아이콘 아래로 다음 단계까지 선을 잇는다. */
function TimelineStep({ step, isLast }: { step: NoticeTimelineStep; isLast: boolean }) {
  return (
    <View style={styles.step}>
      <View style={styles.marker}>
        <Tossface
          name={step.kind === 'BLOCKED' ? 'cross-mark-button' : 'check-mark-button'}
          size={24}
        />
        {!isLast && <View style={styles.connector} />}
      </View>
      <View style={[styles.stepTexts, !isLast && styles.stepTextsSpaced]}>
        <Text style={styles.stepHeading}>{step.heading}</Text>
        <Text style={styles.stepText}>{step.text}</Text>
      </View>
    </View>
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
  title: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  body: {
    ...textStyles.body14Regular,
    color: colors.textPrimary,
  },
  step: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  marker: {
    alignItems: 'center',
    gap: spacing[4],
  },
  connector: {
    flex: 1,
    width: fineSpacing[2],
    marginBottom: fineSpacing[2],
    backgroundColor: colors.divider,
  },
  stepTexts: {
    flex: 1,
    gap: fineSpacing[2],
  },
  stepTextsSpaced: {
    paddingBottom: spacing[16],
  },
  stepHeading: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  stepText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  regionNote: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  sourceLink: {
    alignSelf: 'flex-start',
  },
  sourceLinkLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
});
