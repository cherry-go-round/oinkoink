package com.oinkoink.domain.notice.schedule.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

class ScheduleAppliesIfTest {

    @Test
    void commonScheduleHasNoCondition() {
        assertThat(ScheduleAppliesIf.parse("ALL")).isEmpty();
        assertThat(ScheduleAppliesIf.parse("")).isEmpty();
        assertThat(ScheduleAppliesIf.parse(null)).isEmpty();
    }

    @Test
    void channelAndRankAreSeparateConditions() {
        // LH 평택송화(-617): 인터넷 1순위 접수
        assertThat(ScheduleAppliesIf.parse("CHANNEL=ONLINE,RANK=1")).containsExactly(
            new ScheduleAppliesIf("CHANNEL", List.of("ONLINE")),
            new ScheduleAppliesIf("RANK", List.of("1")));
    }

    @Test
    void piecesWithoutKeyJoinThePreviousValues() {
        // GH 845·LH01: 값 목록에도 쉼표가 들어간다
        assertThat(ScheduleAppliesIf.parse("INCOME=50TO70,RANK=1,2,3")).containsExactly(
            new ScheduleAppliesIf("INCOME", List.of("50TO70")),
            new ScheduleAppliesIf("RANK", List.of("1", "2", "3")));
        assertThat(ScheduleAppliesIf.parse("RANK=1_GENERAL,2")).containsExactly(
            new ScheduleAppliesIf("RANK", List.of("1_GENERAL", "2")));
    }

    @Test
    void valueBeforeAnyKeyIsDropped() {
        assertThat(ScheduleAppliesIf.parse("2, CHANNEL = VISIT")).containsExactly(
            new ScheduleAppliesIf("CHANNEL", List.of("VISIT")));
    }
}
