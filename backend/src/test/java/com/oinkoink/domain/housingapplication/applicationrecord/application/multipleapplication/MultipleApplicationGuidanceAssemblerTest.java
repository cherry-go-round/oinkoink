package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService.RestrictionMatch;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

class MultipleApplicationGuidanceAssemblerTest {

    @Test
    @DisplayName("한 카드에 예비 지위 교체와 입주 명부 제외 안내가 겹치면 예비 지위 교체가 먼저다")
    void reserveReplacedComesBeforeMoveInClearOnSameCard() {
        var moveIn = review(10, "A-1", "MOVE_IN_CLEAR", Wording.MOVE_IN_WILL_CLEAR);
        var replaced = review(10, "Z-9", "RESERVE_REPLACED", Wording.RESERVE_MAY_BE_REPLACED);

        var response = MultipleApplicationGuidanceAssembler.toResponse(List.of(moveIn, replaced), Map.of());

        assertThat(response.items()).extracting(Item::restrictionCode)
            .containsExactly("RESERVE_REPLACED", "MOVE_IN_CLEAR");
    }

    @Test
    @DisplayName("입주 명부 제외 안내는 상대 공고와 상대 기록 상태를 응답에 담고 그 밖의 안내는 상태를 비운다")
    void exposesCounterpartStatusOnlyForMoveInClear() {
        var response = MultipleApplicationGuidanceAssembler.toResponse(List.of(
            review(10, "A-1", "MOVE_IN_CLEAR", Wording.MOVE_IN_MAY_CLEAR),
            review(11, "B-1", "RESERVE_REPLACED", Wording.RESERVE_MAY_BE_REPLACED)), Map.of());

        assertThat(response.items()).filteredOn(item -> item.applicationId().equals("10")).singleElement()
            .satisfies(item -> {
                assertThat(item.counterpartNoticeId()).isEqualTo("N-X");
                assertThat(item.counterpartStatus()).isEqualTo("SELECTED");
            });
        assertThat(response.items()).filteredOn(item -> item.applicationId().equals("11")).singleElement()
            .satisfies(item -> assertThat(item.counterpartStatus()).isNull());
    }

    private static RestrictionMatch review(long applicationId, String restrictionId, String code, Wording wording) {
        boolean moveIn = code.equals("MOVE_IN_CLEAR");
        var guidance = new Guidance(code, Label.STATUS_CHECK, wording, ReleaseEvent.STATUS_END, null, false, "N-A",
            "공고 A", List.of("clause"), "N-X", "공고 X", moveIn ? ApplicationStatus.SELECTED : null);
        return new RestrictionMatch(applicationId, "NV-A", 0, restrictionId, List.of(), guidance);
    }
}
