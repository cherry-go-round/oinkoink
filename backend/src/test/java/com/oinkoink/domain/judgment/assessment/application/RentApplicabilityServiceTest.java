package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Applies;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeStatus;
import com.oinkoink.domain.notice.detail.application.RentApplicabilityPort.Applicability;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.MissingField;

import tools.jackson.databind.json.JsonMapper;

/**
 * A17 임대조건 해당 여부(-299·-386): 판정 기록의 applies 중 임대조건만, 모르는 칸은 세대원 관계로 나눈다.
 */
class RentApplicabilityServiceTest {

    private final AssessmentRecordRepository repository = mock(AssessmentRecordRepository.class);
    private final AssessmentRecordMapper mapper = mock(AssessmentRecordMapper.class);
    private final RentApplicabilityService service = new RentApplicabilityService(repository, mapper);

    @Test
    void readsRentConditionAppliesOfLatestRecordOfThatVersion() {
        AssessmentRecord record = mock(AssessmentRecord.class);
        when(repository.findFirstByMemberIdAndNoticeVersionIdAndRuleRevisionOrderByAssessedAtDescAssessmentRecordIdDesc(
            7L, 10L, 0)).thenReturn(Optional.of(record));
        when(mapper.toResponse(record)).thenReturn(new JudgmentDetailResponse(NoticeStatus.JUDGED, null, null,
            List.of(), List.of(), List.of(
                new Applies("RENT_CONDITION", "RC-1", "TRUE", List.of()),
                new Applies("RENT_CONDITION", "RC-2", "UNKNOWN", List.of("M1.monthly_income", "car_value")),
                new Applies("SCHEDULE_ITEM", "SI-1", "FALSE", List.of())),
            null));
        when(mapper.readRequest(record))
            .thenReturn(request(new Member("M1", "PARENT", Map.of(), List.of(), List.of())));

        Map<String, Applicability> result = service.findApplicability(7L, 10L, 0);

        assertThat(result).containsOnlyKeys("RC-1", "RC-2");
        assertThat(result.get("RC-1")).isEqualTo(new Applicability("TRUE", List.of()));
        assertThat(result.get("RC-2").missingFields()).containsExactly(
            new MissingField("monthly_income", "PARENT"), new MissingField("car_value", null));
    }

    @Test
    void noRecordOfThatVersionMeansUnknownForEveryRow() {
        when(repository.findFirstByMemberIdAndNoticeVersionIdAndRuleRevisionOrderByAssessedAtDescAssessmentRecordIdDesc(
            7L, 10L, 0)).thenReturn(Optional.empty());

        assertThat(service.findApplicability(7L, 10L, 0)).isEmpty();
    }

    @Test
    void engineAppliesReachAppliesToMe() {
        // 임대조건 행은 Python 엔진(0.3.0)이 실제로 낸 값이다(행복주택 MT-02 본인 소득 미입력, 제주 U4-01 2순위).
        // 일정 행(SI-1)은 임대조건만 고르는지 보려고 넣은 값이다
        String json = """
            {"status": "JUDGED", "tracks": [], "fields_to_ask": [], "applies": [
              {"object": "RENT_CONDITION", "id": "RC-SH428-02", "applies": "UNKNOWN",
               "missing_fields": ["monthly_income"]},
              {"object": "RENT_CONDITION", "id": "RC-SH428-03", "applies": "UNKNOWN",
               "missing_fields": ["monthly_income"]},
              {"object": "RENT_CONDITION", "id": "RC-M08-rank23", "applies": "TRUE", "missing_fields": []},
              {"object": "SCHEDULE_ITEM", "id": "SI-1", "applies": "FALSE", "missing_fields": []}]}
            """;
        JsonMapper jsonMapper = JudgmentJsonMapper.create();
        AssessmentRecord record = mock(AssessmentRecord.class);
        when(repository.findFirstByMemberIdAndNoticeVersionIdAndRuleRevisionOrderByAssessedAtDescAssessmentRecordIdDesc(
            7L, 10L, 0)).thenReturn(Optional.of(record));
        when(mapper.toResponse(record)).thenReturn(jsonMapper.readValue(json, JudgmentDetailResponse.class));
        when(mapper.readRequest(record)).thenReturn(request());

        Map<String, Applicability> result = service.findApplicability(7L, 10L, 0);

        assertThat(result).containsOnlyKeys("RC-SH428-02", "RC-SH428-03", "RC-M08-rank23");
        assertThat(result.get("RC-SH428-02"))
            .isEqualTo(new Applicability("UNKNOWN", List.of(new MissingField("monthly_income", null))));
        assertThat(result.get("RC-M08-rank23")).isEqualTo(new Applicability("TRUE", List.of()));
    }

    private static JudgmentDetailRequest request(Member... members) {
        Person person = new Person(7, Map.of(), List.of(), List.of(), List.of(members),
            new History("NONE", List.of()), null);
        return new JudgmentDetailRequest("req-1", LocalDate.of(2026, 10, 2), "NV-1", null, null, List.of(),
            List.of(), Map.of(), NoticeAnswers.empty(), person, null);
    }
}
