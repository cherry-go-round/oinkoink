package com.oinkoink.domain.judgment.application;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.domain.entity.AssessmentRecord;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Applies;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;

/**
 * 임대조건 행이 회원에게 해당하는지(A17 {@code condition.appliesToMe}, -299). 공고 모듈이 부르는 공개 계약이다.
 *
 * <p>판정 API를 부르지 않고 저장된 판정 기록만 읽는다. 그 회원의 기록 중 요청한 공고 버전·규칙 차수로 만든 가장 최근
 * 기록을 쓴다. 그 뒤 프로필을 고쳐 A1이 재판정을 요구해도 다시 판정하기 전까지는 이 기록의 값이다(계획서 열린 질문 9).
 */
@Service
@Transactional(readOnly = true)
public class RentApplicabilityService {

    private static final String RENT_CONDITION = "RENT_CONDITION";

    private final AssessmentRecordRepository recordRepository;
    private final AssessmentRecordMapper recordMapper;

    public RentApplicabilityService(AssessmentRecordRepository recordRepository,
        AssessmentRecordMapper recordMapper) {
        this.recordRepository = recordRepository;
        this.recordMapper = recordMapper;
    }

    /**
     * @return 임대조건 id(추출 계약 id) → 해당 여부. 판정 기록이 없으면 빈 맵이고, 화면은 모든 행을 「모름」(null)으로 본다
     */
    public Map<String, RentApplicability> findRentApplicability(long memberId, long noticeVersionId,
        int ruleRevision) {
        return recordRepository
            .findFirstByMemberIdAndNoticeVersionIdAndRuleRevisionOrderByAssessedAtDescAssessmentRecordIdDesc(
                memberId, noticeVersionId, ruleRevision)
            .map(this::readApplicability)
            .orElseGet(Map::of);
    }

    private Map<String, RentApplicability> readApplicability(AssessmentRecord record) {
        JudgmentDetailResponse response = recordMapper.toResponse(record);
        Map<String, String> relations = ConditionAssembler.findRelations(recordMapper.readRequest(record));
        Map<String, RentApplicability> result = new LinkedHashMap<>();
        List<Applies> applies = response.applies() == null ? List.of() : response.applies();
        for (Applies item : applies) {
            if (RENT_CONDITION.equals(item.object())) {
                List<String> fields = item.missingFields() == null ? List.of() : item.missingFields();
                result.put(item.id(), new RentApplicability(item.applies(),
                    ConditionAssembler.splitMissingFields(fields, relations)));
            }
        }
        return result;
    }

    /**
     * @param appliesToMe TRUE·FALSE·UNKNOWN
     * @param missingFields UNKNOWN일 때 모르는 칸. 세대원 칸은 관계를 붙인다(A3과 같은 규칙)
     */
    public record RentApplicability(String appliesToMe, List<MissingField> missingFields) {
    }
}
