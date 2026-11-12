package com.oinkoink.domain.judgment.assessment.infrastructure;

import java.time.OffsetDateTime;
import java.util.List;

import org.springframework.stereotype.Component;

import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Applies;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Judged;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeStatus;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.NoticeAskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Rank;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * 판정 API 응답과 판정 기록 칼럼을 서로 바꾼다(-236). JSON은 판정 API 계약 모양(snake_case)이다.
 *
 * <ul>
 *     <li>assessment_context_json: judged, 공고 대표 결과(notice), 공고 단위 물을 칸, applies</li>
 *     <li>assessment_input_json: 판정 API에 보낸 요청 그대로(-270 D32)</li>
 *     <li>condition_assessment_results_json: 경로별 결과 전체(조건·사유 코드·근거 조항 id·표기 태그)</li>
 *     <li>rank_results_json / score_results_json: 경로별 순위 / 가점</li>
 * </ul>
 * 기록에서 되살린 응답은 새로 판정했을 때와 같은 모양이다. trace는 저장하지 않는다.
 */
@Component
public class AssessmentRecordMapper {

    private static final TypeReference<List<Track>> TRACKS = new TypeReference<>() {
    };

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    /**
     * 판정 API가 JUDGED로 답했고 공고 대표 결과가 있을 때만 부른다.
     */
    public AssessmentRecord toRecord(RecordTarget target, JudgmentDetailRequest request,
        JudgmentDetailResponse response, String reuseKey, OffsetDateTime assessedAt) {
        Judged judged = response.judged();
        List<Track> tracks = response.tracks() == null ? List.of() : response.tracks();
        StoredContext context = new StoredContext(judged, response.notice(), response.fieldsToAsk(),
            response.applies());
        return new AssessmentRecord(
            target.memberId(),
            target.noticeId(),
            target.noticeVersionId(),
            judged.ruleRevision(),
            target.inputVersion(),
            mapper.writeValueAsString(context),
            mapper.writeValueAsString(request),
            mapper.writeValueAsString(tracks),
            response.notice().result(),
            mapper.writeValueAsString(tracks.stream().map(t -> new TrackRank(t.applyTrackId(), t.rank())).toList()),
            mapper.writeValueAsString(
                tracks.stream().map(t -> new TrackPoints(t.applyTrackId(), t.points())).toList()),
            judged.engineVersion(),
            judged.schemaVersion(),
            reuseKey,
            assessedAt);
    }

    public JudgmentDetailResponse toResponse(AssessmentRecord record) {
        StoredContext context = mapper.readValue(record.getAssessmentContextJson(), StoredContext.class);
        List<Track> tracks = mapper.readValue(record.getConditionAssessmentResultsJson(), TRACKS);
        return new JudgmentDetailResponse(NoticeStatus.JUDGED, context.judged(), context.notice(), tracks,
            context.fieldsToAsk(), context.applies(), null);
    }

    /**
     * 기록을 만든 판정 요청. 세대원 관계로 물을 칸 이름을 붙일 때 쓴다(-280).
     */
    public JudgmentDetailRequest readRequest(AssessmentRecord record) {
        return mapper.readValue(record.getAssessmentInputJson(), JudgmentDetailRequest.class);
    }

    public Judged readJudged(AssessmentRecord record) {
        return mapper.readValue(record.getAssessmentContextJson(), StoredContext.class).judged();
    }

    /**
     * 기록이 가리키는 회원·공고. id는 DB 내부 BIGINT다.
     */
    public record RecordTarget(long memberId, long inputVersion, long noticeId, long noticeVersionId) {
    }

    record StoredContext(
        Judged judged,
        NoticeResult notice,
        List<NoticeAskField> fieldsToAsk,
        List<Applies> applies) {
    }

    record TrackRank(String applyTrackId, Rank rank) {
    }

    record TrackPoints(String applyTrackId, Points points) {
    }

}
