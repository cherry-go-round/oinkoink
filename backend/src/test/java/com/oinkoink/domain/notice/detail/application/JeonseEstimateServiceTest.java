package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doReturn;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.support.TestcontainersConfiguration;

/** 기존 적재 샘플로 조회와 기준 누락을 검증하고, 절사 기재를 추가한 가상 데이터로 계산을 검증한다. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class JeonseEstimateServiceTest {

    @Autowired
    private JeonseEstimateService service;

    @MockitoSpyBean
    private NoticeQueryRepository query;

    @Test
    void readsExistingTablesTrackRegionAndMissingRounding() {
        assertThat(query.findJeonseTrackKey(900003, 0, "AT-YJ26-youth-rank1"))
            .contains("YOUTH|GENERAL|DEFAULT");
        assertThat(query.findJeonseTables(900003, 0)).hasSize(2);
        assertThat(query.findJeonseRentConditions(900003, 0, "CAPITAL")).hasSize(1);
        var result = service.getEstimate("N-YJ26", "AT-YJ26-youth-rank1", "CAPITAL", 1, 50000000);
        assertThat(result.state()).isEqualTo("CRITERIA_MISSING");
        assertThat(result.supportAmount()).isNull();
    }

    @Test
    void calculatesFromExistingSchemaWithExplicitRoundingAndDeduplicatesEvidence() {
        NoticeQueryRepository.RentCondition row = query.findJeonseRentConditions(900003, 0, "CAPITAL").getFirst();
        NoticeQueryRepository.RentCondition withRounding = new NoticeQueryRepository.RentCondition(
            row.rentConditionId(), row.attachment(), row.appliesIfKey(), row.amounts(), row.amountBasisDate(),
            row.amountBasisNote() + ". 10원 미만 절사");
        doReturn(List.of(withRounding)).when(query).findJeonseRentConditions(900003, 0, "CAPITAL");
        var result = service.getEstimate("N-YJ26", "AT-YJ26-youth-rank1", "CAPITAL", 1, 50000000);
        assertThat(result.state()).isEqualTo("AVAILABLE");
        assertThat(result.supportAmount()).isEqualTo(49000000L);
        assertThat(result.selfPayment()).isEqualTo(1000000L);
        assertThat(result.monthlyRent()).isEqualTo(69410L);
        assertThat(result.evidenceCount()).isEqualTo(3);
    }

    @Test
    void rejectsUnavailableTrackRegionOrSupplyFrameWithoutInventingResults() {
        for (String track : List.of("AT-NONE", "AT-YJ26-youth-rank1")) {
            assertThat(service.getEstimate("N-YJ26", track, "UNKNOWN", 1, 50000000).state())
                .isEqualTo("CRITERIA_MISSING");
        }
        assertThat(service.getEstimate("N-M08", "AT-1", "CAPITAL", 1, 50000000).state())
            .isEqualTo("CRITERIA_MISSING");
        assertThatThrownBy(() -> service.getEstimate("N-NONE", "AT-1", "CAPITAL", 1, 50000000))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }
}
