import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import type { RequestState } from '@/api/queryState';
import { Button } from '@/components/Button';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getAutoTransferText, getTrackName, getTrackSummary } from '../labels';
import type {
  AssessmentResponse,
  AssessmentTrack,
  ConditionsResponse,
  LinkAction,
  RankingResponse,
  SelectionMethodTrack,
} from '../types';
import { AssessmentStatePanel } from './AssessmentStatePanel';
import { JourneyArea } from './JourneyArea';
import { TrackCard } from './TrackCard';
import { TrackIdentificationBlock } from './TrackIdentificationBlock';

interface MyAssessmentSectionProps {
  analysis: AssessmentResponse | null;
  /** 판정 요청이 실패했으면 이 자리만 다시 시도로 바꾼다 */
  analysisError: Error | null;
  selectedTrack: AssessmentTrack | null;
  conditionsRequest: RequestState<ConditionsResponse>;
  rankingRequest: RequestState<RankingResponse>;
  /** 보는 신청 구분의 선정 방식 */
  selectedMethod: SelectionMethodTrack | null;
  /** 판정이 없을 때 보여 줄 선정 방식 */
  noticeMethod: SelectionMethodTrack | null;
  /** 추가 질문 입구 카드. 판정이 끝났을 때만 그린다 */
  questionEntryCard: ReactNode;
  onTrackCardLayout: (event: LayoutChangeEvent) => void;
  onTrackChangePress: () => void;
  onInputPress: (linkAction: LinkAction | null) => void;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
  onDirectCheckChange: (conditionId: string, checked: boolean) => void;
  onNoticeOpenPress: () => void;
  onAnalysisRetryPress: () => void;
}

/**
 * 「내 분석」 영역의 판정 내용. 판정 요청이 실패하면 공고 요약은 두고 이 자리만 다시 시도로 바꾼다(COM-04).
 * JUDGED에서는 결과를 그대로, 정정·실패 중에는 흐린 이전 결과로 보인다.
 */
export function MyAssessmentSection({
  analysis,
  analysisError,
  selectedTrack,
  conditionsRequest,
  rankingRequest,
  selectedMethod,
  noticeMethod,
  questionEntryCard,
  onTrackCardLayout,
  onTrackChangePress,
  onInputPress,
  onEvidencePress,
  onDirectCheckChange,
  onNoticeOpenPress,
  onAnalysisRetryPress,
}: MyAssessmentSectionProps) {
  // 결과 영역. JUDGED에서는 그대로, 정정·실패 중에는 흐린 이전 결과로 쓴다.
  const resultArea =
    analysis && selectedTrack ? (
      <View style={styles.analysisSections}>
        <View onLayout={onTrackCardLayout}>
          <TrackCard
            trackName={getTrackName(selectedTrack)}
            summary={getTrackSummary(selectedTrack)}
            autoTransferText={getAutoTransferText(selectedTrack, analysis.tracks)}
            onChangePress={onTrackChangePress}
          />
        </View>
        {analysis.assessmentState === 'JUDGED' ? questionEntryCard : null}
        <JourneyArea
          track={selectedTrack}
          conditions={conditionsRequest.data}
          isConditionsFailed={conditionsRequest.error !== null}
          onConditionsRetryPress={conditionsRequest.reload}
          ranking={rankingRequest.data}
          isRankingFailed={rankingRequest.error !== null}
          onRankingRetryPress={rankingRequest.reload}
          method={selectedMethod}
          onConditionInputPress={(condition) => onInputPress(condition.linkAction)}
          onPointsInputPress={(item) => onInputPress(item.linkAction)}
          onEvidencePress={onEvidencePress}
          onDirectCheckChange={(condition, checked) =>
            onDirectCheckChange(condition.conditionId, checked)
          }
          onNoticeOpen={onNoticeOpenPress}
          identificationContent={
            selectedTrack.idStatus === 'MATCH' ? undefined : (
              <TrackIdentificationBlock
                track={selectedTrack}
                onInputPress={() => onInputPress(selectedTrack.trackResult.linkAction)}
                onEvidencePress={onEvidencePress}
              />
            )
          }
        />
      </View>
    ) : null;

  if (!analysis) {
    return analysisError ? (
      <View style={styles.analysisRetry}>
        {/* TODO(S15P31A303-342): 판정 영역 실패 처리를 정하면 공통 오류 컴포넌트로 바꾼다. */}
        <Text style={styles.message}>판정 결과를 불러오지 못했어요.</Text>
        <Button label="다시 시도" size="small" onPress={onAnalysisRetryPress} />
      </View>
    ) : (
      <ActivityIndicator color={colors.textAccent} />
    );
  }
  if (analysis.assessmentState === 'JUDGED') {
    return resultArea;
  }
  return (
    <AssessmentStatePanel
      analysis={analysis}
      selectionMethod={noticeMethod}
      previousResult={resultArea}
      onRetryPress={onAnalysisRetryPress}
      onNoticeOpenPress={onNoticeOpenPress}
    />
  );
}

const styles = StyleSheet.create({
  message: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  analysisSections: {
    gap: spacing[32],
  },
  analysisRetry: {
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[24],
  },
});
