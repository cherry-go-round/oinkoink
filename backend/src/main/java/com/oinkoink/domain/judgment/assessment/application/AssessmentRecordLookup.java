package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;

import org.springframework.stereotype.Component;

import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;

/**
 * {@code assessmentId}로 본인 판정 기록과 그 안의 신청 구분 결과를 찾는다(-251). A3·A4·A7이 같이 쓴다. 읽기만 한다.
 */
@Component
public class AssessmentRecordLookup {

    private final AssessmentRecordRepository recordRepository;
    private final AssessmentRecordMapper recordMapper;

    public AssessmentRecordLookup(AssessmentRecordRepository recordRepository, AssessmentRecordMapper recordMapper) {
        this.recordRepository = recordRepository;
        this.recordMapper = recordMapper;
    }

    /**
     * 모양이 틀리거나, 기록이 없거나, 본인 기록이 아니거나, 그 기록에 신청 구분이 없으면 모두 같은 404다
     * (남의 기록이 있는지 드러내지 않는다).
     *
     * @throws AssessmentRecordNotFoundException 찾지 못함
     */
    public FoundAssessment getAssessment(long memberId, String assessmentId) {
        AssessmentId id = AssessmentId.parse(assessmentId)
            .orElseThrow(() -> new AssessmentRecordNotFoundException(assessmentId));
        AssessmentRecord record = recordRepository.findById(id.recordId())
            .filter(found -> found.getMemberId() == memberId)
            .orElseThrow(() -> new AssessmentRecordNotFoundException(assessmentId));
        JudgmentDetailResponse response = recordMapper.toResponse(record);
        Track track = (response.tracks() == null ? List.<Track>of() : response.tracks()).stream()
            .filter(candidate -> id.trackId().equals(candidate.applyTrackId()))
            .findFirst()
            .orElseThrow(() -> new AssessmentRecordNotFoundException(assessmentId));
        return new FoundAssessment(id, record, response, recordMapper.readRequest(record), track);
    }

    /**
     * @param request 기록을 만든 판정 요청. 세대원 관계를 되돌릴 때 쓴다
     */
    public record FoundAssessment(
        AssessmentId id,
        AssessmentRecord record,
        JudgmentDetailResponse response,
        JudgmentDetailRequest request,
        Track track) {
    }
}
