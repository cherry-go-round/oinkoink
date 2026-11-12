package com.oinkoink.domain.member.profile.domain.history;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;

class FactHistoryTest {

    private static final LocalDate SEP_3 = LocalDate.of(2026, 9, 3);

    private static final LocalDate OCT_15 = LocalDate.of(2026, 10, 15);

    private static final String INCOME = "applicant_monthly_income";

    @Test
    void changedValueAddsRowFromToday() {
        Map<String, FactRecord> writes = FactHistory.decide(
            Map.of(INCOME, ProfileAnswer.answered(3000000L)),
            Map.of(INCOME, new FactRecord(SEP_3, AnswerState.ANSWERED, 2500000)),
            OCT_15);

        assertThat(writes).containsExactly(Map.entry(INCOME, new FactRecord(OCT_15, AnswerState.ANSWERED, 3000000L)));
    }

    @Test
    void sameDayChangeOverwritesTodayRow() {
        Map<String, FactRecord> writes = FactHistory.decide(
            Map.of(INCOME, ProfileAnswer.answered(3100000L)),
            Map.of(INCOME, new FactRecord(OCT_15, AnswerState.ANSWERED, 3000000)),
            OCT_15);

        assertThat(writes.get(INCOME)).isEqualTo(new FactRecord(OCT_15, AnswerState.ANSWERED, 3100000L));
    }

    @Test
    void unknownOrNotAnsweredBecomingValueKeepsDate() {
        Map<String, FactRecord> latest = Map.of(
            INCOME, new FactRecord(SEP_3, AnswerState.UNKNOWN, null),
            "owns_car", new FactRecord(SEP_3, AnswerState.NOT_ANSWERED, null));

        Map<String, FactRecord> writes = FactHistory.decide(
            Map.of(INCOME, ProfileAnswer.answered(3000000L), "owns_car", ProfileAnswer.answered(false)),
            latest, OCT_15);

        assertThat(writes).as("몰랐던 걸 알게 됨은 시점을 나누지 않고 그 행을 덮어쓴다")
            .containsEntry(INCOME, new FactRecord(SEP_3, AnswerState.ANSWERED, 3000000L))
            .containsEntry("owns_car", new FactRecord(SEP_3, AnswerState.ANSWERED, false));
    }

    @Test
    void valueBecomingUnknownOrNotApplicableAddsRow() {
        Map<String, FactRecord> writes = FactHistory.decide(
            Map.of("applicant_car_value", ProfileAnswer.notApplicable(ProfileValueType.LONG),
                "welfare_qualifications", ProfileAnswer.notApplicable(ProfileValueType.CODES)),
            Map.of("applicant_car_value", new FactRecord(SEP_3, AnswerState.ANSWERED, 15000000),
                "welfare_qualifications", new FactRecord(SEP_3, AnswerState.ANSWERED, List.of("BASIC_LIVING"))),
            OCT_15);

        assertThat(writes).as("해당 없음의 빈 목록은 값으로 두지 않는다")
            .containsEntry("applicant_car_value", new FactRecord(OCT_15, AnswerState.NOT_APPLICABLE, null))
            .containsEntry("welfare_qualifications", new FactRecord(OCT_15, AnswerState.NOT_APPLICABLE, null));
    }

    @Test
    void firstRowStartsToday() {
        Map<String, FactRecord> writes = FactHistory.decide(Map.of(INCOME, ProfileAnswer.answered(2500000L)),
            Map.of(), SEP_3);

        assertThat(writes.get(INCOME)).isEqualTo(new FactRecord(SEP_3, AnswerState.ANSWERED, 2500000L));
    }

    @Test
    void residenceKeysMoveTogether() {
        Map<String, FactRecord> latest = Map.of(
            "residence_sido", new FactRecord(SEP_3, AnswerState.ANSWERED, "11000"),
            "residence_sigungu", new FactRecord(SEP_3, AnswerState.ANSWERED, "11680"),
            "residence_move_in_date", new FactRecord(SEP_3, AnswerState.ANSWERED, "2024-03-01"),
            "residence_start_date", new FactRecord(SEP_3, AnswerState.UNKNOWN, null));

        Map<String, FactRecord> writes = FactHistory.decide(Map.of(
            "residence_sigungu", ProfileAnswer.answered("11650"),
            "residence_move_in_date", ProfileAnswer.answered(LocalDate.of(2026, 10, 10)),
            "residence_start_date", ProfileAnswer.answered(LocalDate.of(2026, 10, 10))), latest, OCT_15);

        assertThat(writes).as("모르던 시작일도 주소와 같은 날부터 두고, 안 바뀐 시·도는 가장 늦은 값을 다시 둔다")
            .containsOnlyKeys("residence_sido", "residence_sigungu", "residence_move_in_date", "residence_start_date")
            .containsEntry("residence_sido", new FactRecord(OCT_15, AnswerState.ANSWERED, "11000"))
            .containsEntry("residence_sigungu", new FactRecord(OCT_15, AnswerState.ANSWERED, "11650"))
            .containsEntry("residence_start_date",
                new FactRecord(OCT_15, AnswerState.ANSWERED, LocalDate.of(2026, 10, 10)));
    }

    @Test
    void residenceFilledFromUnknownDoesNotSplitOthers() {
        Map<String, FactRecord> writes = FactHistory.decide(
            Map.of("residence_start_date", ProfileAnswer.answered(LocalDate.of(2024, 3, 1))),
            Map.of("residence_sido", new FactRecord(SEP_3, AnswerState.ANSWERED, "11000"),
                "residence_start_date", new FactRecord(SEP_3, AnswerState.UNKNOWN, null)),
            OCT_15);

        assertThat(writes).containsExactly(Map.entry("residence_start_date",
            new FactRecord(SEP_3, AnswerState.ANSWERED, LocalDate.of(2024, 3, 1))));
    }

    @Test
    void findChangesIgnoresUntrackedKeysAndAsOfOnlyDifference() {
        Map<String, ProfileAnswer> before = Map.of(
            INCOME, ProfileAnswer.answered(2500000L).withAsOf(SEP_3),
            "birth_date", ProfileAnswer.answered(LocalDate.of(1999, 5, 14)));
        Map<String, ProfileAnswer> after = Map.of(
            INCOME, ProfileAnswer.answered(2500000L).withAsOf(OCT_15),
            "birth_date", ProfileAnswer.answered(LocalDate.of(1999, 5, 15)),
            "owns_car", ProfileAnswer.answered(false));

        assertThat(FactHistory.findChanges(before, after)).as("없던 칸은 미입력에서 바뀐 것으로 본다")
            .containsOnlyKeys("owns_car");
    }
}
