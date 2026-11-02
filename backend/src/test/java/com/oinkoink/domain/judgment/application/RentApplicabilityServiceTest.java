package com.oinkoink.domain.judgment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.application.RentApplicabilityService.RentApplicability;
import com.oinkoink.domain.judgment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.domain.entity.AssessmentRecord;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Applies;
import com.oinkoink.domain.judgment.infrastructure.client.dto.History;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Member;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeStatus;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Person;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;

/**
 * A17 임대조건 해당 여부(-299): 판정 기록의 applies 중 임대조건만, 모르는 칸은 세대원 관계로 나눈다.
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
        when(mapper.readRequest(record)).thenReturn(request(new Member("M1", "PARENT", Map.of(), List.of())));

        Map<String, RentApplicability> result = service.findRentApplicability(7L, 10L, 0);

        assertThat(result).containsOnlyKeys("RC-1", "RC-2");
        assertThat(result.get("RC-1")).isEqualTo(new RentApplicability("TRUE", List.of()));
        assertThat(result.get("RC-2").missingFields()).containsExactly(
            new MissingField("monthly_income", "PARENT"), new MissingField("car_value", null));
    }

    @Test
    void noRecordOfThatVersionMeansUnknownForEveryRow() {
        when(repository.findFirstByMemberIdAndNoticeVersionIdAndRuleRevisionOrderByAssessedAtDescAssessmentRecordIdDesc(
            7L, 10L, 0)).thenReturn(Optional.empty());

        assertThat(service.findRentApplicability(7L, 10L, 0)).isEmpty();
    }

    private static JudgmentDetailRequest request(Member... members) {
        Person person = new Person(7, Map.of(), List.of(), List.of(members), new History("NONE", List.of()));
        return new JudgmentDetailRequest("req-1", LocalDate.of(2026, 10, 2), "NV-1", null, null, List.of(),
            List.of(), Map.of(), Map.of(), person, null);
    }
}
