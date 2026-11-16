package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeActionQueryRepository;
import com.oinkoink.domain.notice.schedule.application.ActiveApplicationNoticeQueryRepository;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class MyApplicationServiceTest {
    private static final long OWNER = 990001;

    @Autowired
    private ApplicationRecordQueryRepository cards;

    @Autowired
    private DocumentSubmissionQueryRepository submissions;

    @Autowired
    private LinkedNoticeService linkedNoticeService;

    @Autowired
    private RecordAssessmentService recordAssessmentService;

    @Autowired
    private ApplicationTargetQueryRepository targetQueryRepository;

    @Autowired
    private CurrentHousesService currentHousesService;

    @Autowired
    private NoticeActionQueryRepository noticeActions;

    @Autowired
    private ActiveApplicationNoticeQueryRepository activeNotices;

    private MyApplicationService service;

    @BeforeEach
    void setUp() {
        Clock today = TestClocks.fixedAt(Instant.parse("2026-11-04T00:30:00Z"));
        service = new MyApplicationService(cards, submissions, linkedNoticeService, recordAssessmentService,
            targetQueryRepository, currentHousesService, noticeActions, today);
    }

    @Test
    void scopeSplitsByCompletionAndKeepsRecentFirst() {
        assertThat(ids(service.findApplications(OWNER, ApplicationScope.ACTIVE, null)))
            .containsExactly("990104", "990103", "990102", "990101");
        assertThat(ids(service.findApplications(OWNER, ApplicationScope.CLOSED, null)))
            .containsExactly("990106", "990105");
        assertThat(ids(service.findApplications(OWNER, null, null)))
            .containsExactly("990106", "990105", "990104", "990103", "990102", "990101");
    }

    @Test
    void noticeFilterCountsActiveAndClosedRecordsOfThatNoticeOnly() {
        assertThat(ids(service.findApplications(OWNER, null, "N-M08"))).containsExactly("990105", "990101");
        assertThat(ids(service.findApplications(OWNER, null, "N-YJ26"))).containsExactly("990103");
        assertThat(service.findApplications(OWNER, null, "N-SH999").items()).isEmpty();
    }

    @Test
    void linkedCardSkipsPassedScheduleAndUsesRecordedTrack() {
        Item card = item("990101");
        assertThat(card.noticeId()).isEqualTo("N-M08");
        assertThat(card.agency()).isEqualTo("LH");
        assertThat(card.corrected()).isFalse();
        assertThat(card.statusFlow()).isEqualTo("STANDARD");
        assertThat(card.completed()).isFalse();
        assertThat(card.applicantType()).isEqualTo("YOUTH");
        assertThat(card.supplyClass()).isEqualTo("GENERAL");
        assertThat(card.assessment()).isNotNull();
        assertThat(card.priorityCategory()).isNull();
        var next = Objects.requireNonNull(card.nextSchedule());
        assertThat(next.event()).isEqualTo("WINNER_ANNOUNCE");
        assertThat(next.point()).isNull();
        assertThat(next.dateStatus()).isEqualTo("FIXED");
        assertThat(next.date()).isEqualTo(LocalDate.of(2026, 12, 14));
        assertThat(next.time()).isEqualTo("16:00");
        // 서류제출 대상에서 심사 서류 「제출했어요」를 남겼으므로 결과 발표를 기다린다(B17과 같음)
        assertThat(card.nextTaskGuide()).isEqualTo("WAIT_RESULT_ANNOUNCE");
    }

    @Test
    void winnerFirstNoticeHasNoDocumentTargetFlow() {
        Item card = item("990102");
        assertThat(card.statusFlow()).isEqualTo("STANDARD_NO_DOC_TARGET");
        assertThat(card.applicantType()).isNull();
        assertThat(card.assessment()).isNull();
        assertThat(Objects.requireNonNull(card.nextSchedule()).date()).isEqualTo(LocalDate.of(2027, 1, 29));
    }

    @Test
    void unknownStatusShowsIndividualNoticeWithoutDate() {
        Item card = item("990103");
        assertThat(card.statusFlow()).isEqualTo("HOUSING_SEARCH");
        var next = Objects.requireNonNull(card.nextSchedule());
        assertThat(next.event()).isEqualTo("WINNER_ANNOUNCE");
        assertThat(next.dateStatus()).isEqualTo("INDIVIDUAL_NOTICE");
        assertThat(next.date()).isNull();
        assertThat(next.time()).isNull();
    }

    @Test
    void manualAndClosedCardsHaveNoNoticeFieldsOrSchedule() {
        Item manual = item("990104");
        assertThat(manual.noticeId()).isNull();
        assertThat(manual.noticeTitle()).isEqualTo("2024 대구 청년 매입임대");
        assertThat(manual.agency()).isEqualTo("LH");
        assertThat(manual.statusFlow()).isNull();
        assertThat(manual.status()).isEqualTo("CONTRACTED");
        assertThat(manual.nextSchedule()).isNull();
        assertThat(manual.nextTaskGuide()).isEqualTo("CONTRACTED");

        Item notSelected = item("990105");
        assertThat(notSelected.completed()).isTrue();
        assertThat(notSelected.status()).isEqualTo("UNKNOWN");
        assertThat(notSelected.terminationReason()).isEqualTo("NOT_SELECTED");
        assertThat(notSelected.assessment()).isNull();
        assertThat(notSelected.nextSchedule()).isNull();
        assertThat(notSelected.nextTaskGuide()).isEqualTo("CLOSED");

        Item contracted = item("990106");
        assertThat(contracted.completed()).isTrue();
        assertThat(contracted.status()).isEqualTo("CONTRACTED");
        assertThat(contracted.terminationReason()).isNull();
        assertThat(contracted.nextTaskGuide()).isEqualTo("CLOSED");
    }

    @Test
    void detailReturnsStoredValuesAndSubmissionsInStageOrder() {
        var detail = service.getApplication(OWNER, "990101");
        assertThat(detail.noticeId()).isEqualTo("N-M08");
        assertThat(detail.manualNotice()).isNull();
        assertThat(Objects.requireNonNull(detail.track()).trackId()).isEqualTo("AT-M08-youth-general");
        assertThat(detail.statusFlow()).isEqualTo("STANDARD");
        assertThat(detail.status()).isEqualTo("DOCUMENT_TARGET");
        assertThat(detail.answers()).isNull();
        assertThat(detail.submissions()).extracting(MyApplicationDetailResponse.Submission::stage)
            .containsExactly("APPLY", "REVIEW");
        assertThat(detail.submissions().get(0).submittedOn()).isEqualTo(LocalDate.of(2026, 10, 15));
        assertThat(detail.submissions().get(1).submittedOn()).isNull();
    }

    @Test
    void manualDetailHasManualNoticeAndNoTrack() {
        var detail = service.getApplication(OWNER, "990104");
        var manual = Objects.requireNonNull(detail.manualNotice());
        assertThat(manual.name()).isEqualTo("2024 대구 청년 매입임대");
        assertThat(manual.agency()).isEqualTo("LH");
        assertThat(manual.url()).isEqualTo("https://example.com/notice");
        assertThat(detail.track()).isNull();
        assertThat(detail.assessment()).isNull();
        assertThat(detail.submissions()).isEmpty();
    }

    @Test
    void othersOrMissingOrMalformedIdIsNotFound() {
        assertThatThrownBy(() -> service.getApplication(OWNER, "990201"))
            .isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service.getApplication(OWNER, "999999"))
            .isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service.getApplication(OWNER, "abc"))
            .isInstanceOf(ApplicationNotFoundException.class);
    }

    /** 홈 일정(-374)의 진행 중 공고 기준과 목록의 진행 중 기준이 같아야 한다. */
    @Test
    void activeNoticeContractMatchesActiveLinkedCards() {
        var linked = service.findApplications(OWNER, ApplicationScope.ACTIVE, null).items().stream()
            .map(Item::noticeId).filter(Objects::nonNull).collect(Collectors.toSet());
        assertThat(linked).containsExactlyInAnyOrder("N-M08", "N-SH428", "N-YJ26");
        assertThat(activeNotices.findNoticeIds(OWNER)).containsExactlyInAnyOrder(900001L, 900002L, 900003L);
    }

    private Item item(String applicationId) {
        return service.findApplications(OWNER, null, null).items().stream()
            .filter(item -> item.applicationId().equals(applicationId)).findFirst().orElseThrow();
    }

    private static java.util.List<String> ids(MyApplicationListResponse response) {
        return response.items().stream().map(Item::applicationId).toList();
    }
}
