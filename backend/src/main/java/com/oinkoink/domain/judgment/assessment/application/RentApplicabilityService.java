package com.oinkoink.domain.judgment.assessment.application;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.NullMarked;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Applies;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.notice.detail.application.RentApplicabilityPort;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.MissingField;

/**
 * 임대조건 행이 회원에게 해당하는지(A17 {@code condition.appliesToMe}, -299). 공고 모듈의 계약 {@link RentApplicabilityPort}를
 * 구현한다.
 *
 * <p>판정 API를 부르지 않고 저장된 판정 기록만 읽는다. 그 회원의 기록 중 요청한 공고 버전·규칙 차수로 만든 가장 최근
 * 기록을 쓴다. 그 뒤 프로필을 고쳐 A1이 재판정을 요구해도 다시 판정하기 전까지는 이 기록의 값이다(계획서 열린 질문 9).
 */
@Service
@Transactional(readOnly = true)
public class RentApplicabilityService implements RentApplicabilityPort {

    private static final String RENT_CONDITION = "RENT_CONDITION";

    private final AssessmentRecordRepository recordRepository;
    private final AssessmentRecordMapper recordMapper;

    public RentApplicabilityService(AssessmentRecordRepository recordRepository,
        AssessmentRecordMapper recordMapper) {
        this.recordRepository = recordRepository;
        this.recordMapper = recordMapper;
    }

    @Override
    @NullMarked
    public Map<String, Applicability> findApplicability(long memberId, long noticeVersionId, int ruleRevision) {
        return recordRepository
            .findFirstByMemberIdAndNoticeVersionIdAndRuleRevisionOrderByAssessedAtDescAssessmentRecordIdDesc(
                memberId, noticeVersionId, ruleRevision)
            .map(this::readApplicability)
            .orElseGet(Map::of);
    }

    private Map<String, Applicability> readApplicability(AssessmentRecord record) {
        JudgmentDetailResponse response = recordMapper.toResponse(record);
        Map<String, String> relations = ConditionAssembler.findRelations(recordMapper.readRequest(record));
        Map<String, Applicability> result = new LinkedHashMap<>();
        List<Applies> applies = response.applies() == null ? List.of() : response.applies();
        for (Applies item : applies) {
            if (RENT_CONDITION.equals(item.object())) {
                List<String> fields = item.missingFields() == null ? List.of() : item.missingFields();
                List<MissingField> missingFields = ConditionAssembler.splitMissingFields(fields, relations).stream()
                    .map(field -> new MissingField(field.field(), field.relation()))
                    .toList();
                result.put(item.id(), new Applicability(item.applies(), missingFields));
            }
        }
        return result;
    }
}
