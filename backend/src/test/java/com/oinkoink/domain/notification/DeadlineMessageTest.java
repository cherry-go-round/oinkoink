package com.oinkoink.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notification.deadline.application.DeadlineCandidateService.Deadline;
import com.oinkoink.domain.notification.deadline.application.DeadlineMessage;
import com.oinkoink.domain.notification.delivery.application.PushNotification.Type;

class DeadlineMessageTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 10);
    private static final LocalTime SIX_PM = LocalTime.of(18, 0);
    private static final String NOTICE = "행복주택 강서 A";

    @Test
    void documentDeadlineThreeDaysBeforeShowsDateAndTime() {
        var deadline = document("DOC_SUBMIT", TODAY.plusDays(3), SIX_PM);

        assertThat(DeadlineMessage.create(TODAY, deadline, "D3", null)).isEqualTo(
            new DeadlineMessage("서류 제출 마감 3일 전이에요", "행복주택 강서 A · 11.13 (금) 18:00까지"));
    }

    @Test
    void documentDeadlineTodaySaysToday() {
        var deadline = document("DOC_SUBMIT", TODAY, SIX_PM);

        assertThat(DeadlineMessage.create(TODAY, deadline, "D0", null)).isEqualTo(
            new DeadlineMessage("오늘 서류 제출 마감이에요", "행복주택 강서 A · 오늘 18:00까지"));
    }

    @Test
    void deadlineWithoutTimeLeavesTimeOut() {
        assertThat(DeadlineMessage.create(TODAY, document("CONTRACT", TODAY.plusDays(3), null), "D3", null).body())
            .isEqualTo("행복주택 강서 A · 11.13 (금)까지");
        assertThat(DeadlineMessage.create(TODAY, document("CONTRACT", TODAY, null), "D0", null).body())
            .isEqualTo("행복주택 강서 A · 오늘까지");
    }

    @Test
    void periodStartUsesSubjectParticleByFinalConsonant() {
        assertThat(DeadlineMessage.create(TODAY, start("APPLY", null), "START", null)).isEqualTo(
            new DeadlineMessage("오늘 접수가 시작돼요", "행복주택 강서 A · 11.10 (화)"));
        assertThat(DeadlineMessage.create(TODAY, start("CONTRACT", null), "START", null).title())
            .isEqualTo("오늘 계약이 시작돼요");
        assertThat(DeadlineMessage.create(TODAY, start("DOC_SUBMIT", null), "START", null).title())
            .isEqualTo("오늘 서류 제출이 시작돼요");
    }

    @Test
    void oneDayEventSaysDayWithTime() {
        assertThat(DeadlineMessage.create(TODAY, start("WINNER_ANNOUNCE", LocalTime.of(10, 0)), "START", null))
            .isEqualTo(new DeadlineMessage("오늘 당첨자 발표일이에요", "행복주택 강서 A · 11.10 (화) 10:00"));
    }

    @Test
    void unknownEventUsesGenericWords() {
        assertThat(DeadlineMessage.create(TODAY, start("OTHER", null), "START", null).title())
            .isEqualTo("오늘 일정이 있어요");
        assertThat(DeadlineMessage.create(TODAY, document("OTHER", TODAY, null), "D0", null).title())
            .isEqualTo("오늘 일정 마감이에요");
    }

    @Test
    void sharedStartAndDeadlineOnSameDayIsOneMessage() {
        var startEvent = start("DOC_SUBMIT", null);
        var shared = new Deadline(Type.DOCUMENT_DEADLINE, "DOC_SUBMIT", TODAY, SIX_PM, TODAY, null, NOTICE);

        var expected = new DeadlineMessage("오늘 서류 제출 시작·마감이에요", "행복주택 강서 A · 오늘 18:00까지");
        assertThat(DeadlineMessage.create(TODAY, startEvent, "START", shared)).isEqualTo(expected);
        assertThat(DeadlineMessage.create(TODAY, shared, "D0", shared)).isEqualTo(expected);
    }

    @Test
    void sharedStartWithLaterDeadlineTellsDeadline() {
        var shared = new Deadline(Type.DOCUMENT_DEADLINE, "DOC_SUBMIT", TODAY.plusDays(3), SIX_PM, TODAY, null,
            NOTICE);

        assertThat(DeadlineMessage.create(TODAY, start("DOC_SUBMIT", null), "START", shared)).isEqualTo(
            new DeadlineMessage("오늘 서류 제출이 시작돼요", "행복주택 강서 A · 11.13 (금) 18:00까지"));
    }

    @Test
    void missingNoticeTitleUsesGenericName() {
        var deadline = new Deadline(Type.DOCUMENT_DEADLINE, "DOC_SUBMIT", TODAY, null);

        assertThat(DeadlineMessage.create(TODAY, deadline, "D0", null).body()).isEqualTo("신청한 공고 · 오늘까지");
    }

    private static Deadline document(String event, LocalDate date, LocalTime time) {
        return new Deadline(Type.DOCUMENT_DEADLINE, event, date, time, null, null, NOTICE);
    }

    private static Deadline start(String event, LocalTime time) {
        return new Deadline(Type.APPLICATION_DEADLINE, event, TODAY, time, null, null, NOTICE);
    }
}
