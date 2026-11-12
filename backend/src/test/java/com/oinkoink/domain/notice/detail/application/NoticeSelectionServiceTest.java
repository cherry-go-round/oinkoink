package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse.RankLevel;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse.Track;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 선정 방식 A5(-357)를 샘플 추출 JSON 3건의 실제 적재 결과(notice/sample-notices.sql)로 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class NoticeSelectionServiceTest {

    @Autowired
    private NoticeSelectionService service;

    @Test
    void jejuGroupsRankRulesByRankInSourceOrder() {
        SelectionMethodsResponse response = service.getSelectionMethods("N-M08");
        Track youth = response.tracks().getFirst();

        assertThat(response.noticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(youth.trackId()).isEqualTo("AT-M08-youth-general");
        assertThat(youth.stepCodes()).containsExactly("RANK", "POINTS", "LOTTERY");
        // 1순위를 주는 규칙이 셋(수급자·한부모·차상위), 2·3순위는 하나씩
        assertThat(youth.rankLevels()).extracting(RankLevel::rank).containsExactly(1, 2, 3);
        assertThat(youth.rankLevels().getFirst().labels()).hasSize(3);
        assertThat(youth.rankLevels().getFirst().labels().getFirst()).startsWith("생계·의료·주거급여 수급자 가구");
        assertThat(youth.rankLevels().getFirst().labels().get(1)).startsWith("본인이 한부모가족 지원대상자");
        assertThat(youth.tieBreakerSourceText()).startsWith("동일 점수면 배점");
        assertThat(youth.priorityRatio()).isNull();
        assertThat(youth.shortfallTransferTrackId()).isNull();
        assertThat(youth.waitlistValidity()).isNull();
        assertThat(youth.evidenceCount()).isEqualTo(3);
    }

    @Test
    void eachTrackHasItsOwnSelectionMethod() {
        List<Track> sh = service.getSelectionMethods("N-SH428").tracks();
        assertThat(sh).extracting(Track::trackId)
            .containsExactly("AT-SH428-university-general", "AT-SH428-youth-general");
        assertThat(sh).allSatisfy(track -> {
            assertThat(track.stepCodes()).containsExactly("RANK", "LOTTERY");
            assertThat(track.rankLevels()).extracting(RankLevel::rank).containsExactly(1, 2, 3);
        });

        Track jeonse = service.getSelectionMethods("N-YJ26").tracks().getFirst();
        assertThat(jeonse.stepCodes()).containsExactly("ELIGIBILITY", "UNTIL_QUOTA");
        assertThat(jeonse.rankLevels()).hasSize(1);
        assertThat(jeonse.rankLevels().getFirst().labels()).hasSize(3);
    }

    @Test
    void unknownNoticeIsNotFound() {
        assertThatThrownBy(() -> service.getSelectionMethods("N-NONE"))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }
}
