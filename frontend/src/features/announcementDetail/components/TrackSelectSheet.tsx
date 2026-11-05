import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getTrackName, getTrackRowSummary } from '../labels';
import type { AnalysisTrack, TrackSelectSheetMode } from '../types';

interface TrackSelectSheetProps {
  mode: TrackSelectSheetMode;
  tracks: AnalysisTrack[];
  /** 처음 선택된 유형. change는 지금 보는 유형, first는 추천 유형, repick은 없음 */
  initialTrackId: string | null;
  /** '추천' 표시를 붙일 유형(앱이 내 조건으로 고른 유형) */
  recommendedTrackId: string | null;
  /** repick 설명에 쓰는 없어진 유형 이름 */
  removedTrackName?: string | null;
  onConfirm: (trackId: string) => void;
  onClose: () => void;
}

const COPY: Record<TrackSelectSheetMode, { title: string; button: string }> = {
  first: { title: '어떤 유형으로 분석해 볼까요?', button: '이 유형으로 분석하기' },
  change: { title: '신청 유형 바꾸기', button: '이 유형으로 변경하기' },
  repick: { title: '신청 유형을 다시 골라 주세요', button: '이 유형으로 분석하기' },
};

function getDescription(mode: TrackSelectSheetMode, removedTrackName?: string | null): string {
  switch (mode) {
    case 'first':
      return '유형에 따라 지원 자격과 예상 순위가 달라져요.\n선택한 유형은 내 분석에서 언제든 바꿀 수 있어요.';
    case 'change':
      return '유형을 바꾸면 지원 자격과 예상 순위도 새로 분석돼요.';
    case 'repick':
      return removedTrackName
        ? `정정 공고에서 '${removedTrackName}' 유형이 없어졌어요.\n남은 유형 중에서 골라 주세요.`
        : '정정 공고에서 내가 고른 유형이 없어졌어요.\n남은 유형 중에서 골라 주세요.';
  }
}

/**
 * 신청 유형 선택 바텀시트(Figma `739:869`·`752:1215`·`795:2065`).
 * 해당 아님 유형도 고를 수 있다(명세 4.3). 바꾸기 모드에서 지금 유형 그대로면 버튼이 비활성이다.
 */
export function TrackSelectSheet({
  mode,
  tracks,
  initialTrackId,
  recommendedTrackId,
  removedTrackName,
  onConfirm,
  onClose,
}: TrackSelectSheetProps) {
  const insets = useSafeAreaInsets();
  const [draftTrackId, setDraftTrackId] = useState(initialTrackId);
  const copy = COPY[mode];
  const isConfirmDisabled =
    draftTrackId === null || (mode === 'change' && draftTrackId === initialTrackId);

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[24] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{copy.title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              hitSlop={spacing[8]}
              onPress={close}
              style={styles.closeButton}
            >
              <Text style={styles.closeLabel}>×</Text>
            </Pressable>
          </View>
          <Text style={styles.description}>{getDescription(mode, removedTrackName)}</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {tracks.map((track) => {
              const isSelected = track.trackId === draftTrackId;
              return (
                <Pressable
                  key={track.trackId}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  onPress={() => setDraftTrackId(track.trackId)}
                  style={[styles.row, isSelected && styles.selectedRow]}
                >
                  <Image
                    source={
                      isSelected
                        ? require('@/assets/icons/choice-on.svg')
                        : require('@/assets/icons/choice-off.svg')
                    }
                    style={styles.radio}
                  />
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowName}>{getTrackName(track)}</Text>
                    <Text style={styles.rowSummary}>{getTrackRowSummary(track)}</Text>
                  </View>
                  {track.trackId === recommendedTrackId ? (
                    <Text style={styles.recommended}>추천</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Button
            label={copy.button}
            size="medium"
            isDisabled={isConfirmDisabled}
            onPress={() => draftTrackId && onConfirm(draftTrackId)}
          />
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
    maxHeight: '85%',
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
    gap: spacing[8],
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
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: spacing[8],
    paddingBottom: spacing[4],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  selectedRow: {
    backgroundColor: colors.surfaceSelected,
  },
  radio: {
    width: sizes.choiceDot,
    height: sizes.choiceDot,
  },
  rowCopy: {
    flex: 1,
    gap: fineSpacing[2],
  },
  rowName: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  rowSummary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  recommended: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
