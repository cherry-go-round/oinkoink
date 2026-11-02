package com.oinkoink.domain.judgment.application;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.application.AssessmentRecordLookup.FoundAssessment;
import com.oinkoink.domain.judgment.application.dto.response.RankingResponse;

/**
 * 선택 신청 구분의 예상 순위·가점(A4, -356, 명세 A4). 저장된 판정 기록만 읽고 판정 API를 부르지 않는다.
 *
 * <p>가점({@code points})은 엔진이 가점을 계산하고 계약이 항목 단위로 바뀐 뒤(-275 할 일 7) 채운다. 그때까지 null이다.
 */
@Service
public class AssessmentRankingService {

    private final AssessmentRecordLookup recordLookup;

    public AssessmentRankingService(AssessmentRecordLookup recordLookup) {
        this.recordLookup = recordLookup;
    }

    /**
     * @throws AssessmentRecordNotFoundException 없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분
     */
    public RankingResponse getRanking(long memberId, String assessmentId) {
        FoundAssessment found = recordLookup.getAssessment(memberId, assessmentId);
        return new RankingResponse(found.id().format(),
            RankingAssembler.createRank(found.track(), found.request()), null);
    }
}
