import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { hasPreviousResult } from '../labels';
import type { AssessmentResponse, SelectionMethodTrack } from '../types';
import { SelectionMethodSteps } from './ranking/SelectionMethodSteps';

// 이전 결과를 흐리게 보여 줄 때의 불투명도(Figma `773:1103` 35%).
const DIMMED_OPACITY = 0.35;

interface AssessmentStatePanelProps {
  analysis: AssessmentResponse;
  /** 판정이 없을 때 보여 줄 공고 선정 방식(A5). 없으면 영역을 숨긴다 */
  selectionMethod: SelectionMethodTrack | null;
  /** 이전 결과가 있을 때 흐리게 보여 줄 「내 분석」 결과 영역 */
  previousResult: ReactNode;
  onRetryPress: () => void;
  onNoticeOpenPress: () => void;
}

/**
 * 판정이 JUDGED가 아닐 때의 「내 분석」 영역(Figma `773:1103`).
 * 상태는 히어로 카드가 알려 주고, 여기서는 할 일 버튼과 이전 결과만 보여 준다.
 * '신청 불가'·'미충족' 같은 결과 문구는 흐린 이전 결과 안에만 남는다.
 */
export function AssessmentStatePanel({
  analysis,
  selectionMethod,
  previousResult,
  onRetryPress,
  onNoticeOpenPress,
}: AssessmentStatePanelProps) {
  const hasPrevious = hasPreviousResult(analysis);

  switch (analysis.assessmentState) {
    case 'UPDATING':
      if (!hasPrevious) {
        return <JourneySkeleton />;
      }
      return (
        <View style={styles.container}>
          {/* TODO(S15P31A303-214): 정정 요약 화면(09-1)이 생기면 연결한다. */}
          <Button label="정정 내용 보기" variant="light" size="small" />
          <DimmedResult caption="정정 전 공고 기준 결과예요.">{previousResult}</DimmedResult>
        </View>
      );
    case 'FAILED':
      return (
        <View style={styles.container}>
          {analysis.failureReason === 'ANALYSIS_FAILED' ? (
            // 공고 분석 실패는 다시 시도해도 결과가 같다.
            <Button
              label="공고 원문 보기"
              variant="light"
              size="small"
              onPress={onNoticeOpenPress}
            />
          ) : (
            <Button label="다시 시도" size="small" onPress={onRetryPress} />
          )}
          {hasPrevious ? (
            <DimmedResult caption="마지막으로 분석한 결과예요. 지금과 다를 수 있어요.">
              {previousResult}
            </DimmedResult>
          ) : null}
        </View>
      );
    case 'NOT_SUPPORTED':
      return (
        <View style={styles.container}>
          <Button label="공고 원문 보기" variant="light" size="small" onPress={onNoticeOpenPress} />
          {selectionMethod ? <SelectionMethodSteps method={selectionMethod} /> : null}
        </View>
      );
    case 'NOT_EVALUATED':
      return (
        <View style={styles.container}>
          {/* TODO: 내 정보 입력 화면이 생기면 연결한다. */}
          <Button label="내 정보 입력하기" size="small" />
          {selectionMethod ? <SelectionMethodSteps method={selectionMethod} /> : null}
        </View>
      );
    case 'JUDGED':
      return null;
  }
}

function DimmedResult({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <View style={styles.dimmedWrapper}>
      <Text style={styles.caption}>{caption}</Text>
      {/* 흐린 이전 결과는 누를 수 없다. */}
      <View pointerEvents="none" style={{ opacity: DIMMED_OPACITY }}>
        {children}
      </View>
    </View>
  );
}

// 처음 분석 중일 때의 선정 과정 뼈대.
function JourneySkeleton() {
  return (
    <View
      style={styles.container}
      accessibilityLabel="분석 결과를 불러오는 중"
      accessibilityRole="progressbar"
    >
      <Text style={styles.sectionTitle}>선정 과정</Text>
      {[0, 1, 2].map((index) => (
        <View key={index} style={styles.skeletonRow}>
          <View style={styles.skeletonDot} />
          <View style={styles.skeletonLines}>
            <View style={[styles.skeletonBar, styles.skeletonShort]} />
            <View style={[styles.skeletonBar, styles.skeletonMedium]} />
            <View style={styles.skeletonBox} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[16],
  },
  dimmedWrapper: {
    gap: spacing[12],
  },
  caption: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  skeletonDot: {
    width: spacing[24],
    height: spacing[24],
    borderRadius: radius.full,
    backgroundColor: colors.divider,
  },
  skeletonLines: {
    flex: 1,
    gap: spacing[8],
  },
  skeletonBar: {
    height: spacing[12],
    borderRadius: radius[6],
    backgroundColor: colors.divider,
  },
  skeletonShort: {
    width: '25%',
  },
  skeletonMedium: {
    width: '55%',
  },
  skeletonBox: {
    height: spacing[40] + spacing[24],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
});
