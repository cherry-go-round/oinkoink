package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter.LinkedRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter.ManualRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.application.HousingApplicationFormService.FormChoices;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.Answers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.FieldAnswer;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.ManualApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.PriorityCategoryOption;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationOptionNotAvailableException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.AnswerBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;
import com.oinkoink.domain.housingapplication.wishlist.application.SavedHouseService;
import com.oinkoink.domain.member.member.application.MemberInputVersionService;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeTrack;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.TrackKey;
import com.oinkoink.support.TestClocks;

/**
 * B10·B11(-310)의 검사 규칙. 신청 구분이 여럿인 공고는 샘플에 없어 B9 선택지를 직접 만든다. DB 저장과 B2·B3 반영은
 * {@code HousingApplicationRecordIntegrationTest}가 본다.
 */
class HousingApplicationRecordRulesTest {

    private static final long MEMBER_ID = 7L;
    private static final String NOTICE = "N-1";
    private static final long VERSION_ID = 10L;
    private static final NoticeTrack YOUTH_GENERAL = new NoticeTrack("AT-yg", "YOUTH", "GENERAL", "HOUSE", null);
    private static final NoticeTrack YOUTH_PRIORITY = new NoticeTrack("AT-yp", "YOUTH", "PRIORITY", "HOUSE", null);
    private static final NoticeTrack NEWLYWED_GENERAL =
        new NoticeTrack("AT-ng", "NEWLYWED", "GENERAL", "HOUSE", null);
    private static final PriorityCategoryOption YOUTH_GENERAL_RANK1 =
        new PriorityCategoryOption("AT-yg:R-1", "AT-yg", 1, "R-1", "RESIDENCE", "청년 1순위", null, null);
    private static final PriorityCategoryOption NEWLYWED_RANK2 =
        new PriorityCategoryOption("AT-ng:R-2", "AT-ng", 2, "R-2", "RESIDENCE", "신혼부부 2순위", null, null);

    private final HousingApplicationFormService formService = mock(HousingApplicationFormService.class);
    private final NoticeTrackQueryRepository trackQuery = mock(NoticeTrackQueryRepository.class);
    private final ApplicationRecordWriter writer = mock(ApplicationRecordWriter.class);
    private final MemberInputVersionService inputVersionService = mock(MemberInputVersionService.class);
    private final SavedHouseService savedHouseService = mock(SavedHouseService.class);
    private final HousingApplicationRecordService service = new HousingApplicationRecordService(formService,
        trackQuery, writer, inputVersionService, savedHouseService, TestClocks.DEFAULT);

    @BeforeEach
    void setUp() {
        choices(List.of(YOUTH_GENERAL, YOUTH_PRIORITY, NEWLYWED_GENERAL), List.of(YOUTH_GENERAL_RANK1, NEWLYWED_RANK2));
        when(trackQuery.findCurrentTrack(VERSION_ID, "AT-yg")).thenReturn(Optional.of(new TrackKey(3, 101L)));
        when(trackQuery.findCurrentTrack(VERSION_ID, "AT-ng")).thenReturn(Optional.of(new TrackKey(3, 103L)));
        when(writer.createLinked(any())).thenReturn(1L);
        when(writer.createManual(any())).thenReturn(2L);
    }

    @Test
    void bothFieldsAnsweredDecideTrack() {
        var response = service.createLinked(MEMBER_ID, linked(answered("YOUTH"), answered("GENERAL"), null));

        assertThat(response.trackId()).isEqualTo("AT-yg");
        LinkedRecord saved = savedLinked();
        assertThat(saved.applyTrackId()).isEqualTo(101L);
        assertThat(saved.ruleRevision()).isEqualTo(3);
        assertThat(saved.answers().priorityCategory().answerState()).isEqualTo(RecordAnswerState.NOT_PROVIDED);
        assertThat(saved.actualTarget()).as("저장한 주택이 없으면 실제 신청 대상을 비운다").isNull();
    }

    @Test
    void savedHouseOfNoticeIsCopiedAsActualTarget() {
        AppliedHouse savedHouse = new AppliedHouse("방화스카이포레|강서구", "29");
        when(savedHouseService.findAppliedHouse(MEMBER_ID, 1L)).thenReturn(Optional.of(savedHouse));

        service.createLinked(MEMBER_ID, linked(answered("YOUTH"), answered("GENERAL"), null));

        assertThat(savedLinked().actualTarget()).isEqualTo(savedHouse);
    }

    @Test
    void unknownFieldLeavesTrackEmpty() {
        var response = service.createLinked(MEMBER_ID,
            linked(answered("YOUTH"), new FieldAnswer(RecordAnswerState.UNKNOWN, null, null), null));

        assertThat(response.trackId()).isNull();
        assertThat(savedLinked().applyTrackId()).isNull();
        assertThat(response.answers()).isNotNull();
        assertThat(response.answers().supplyClass().answerState()).isEqualTo(RecordAnswerState.UNKNOWN);
        assertThat(response.answers().supplyClass().value()).isNull();
    }

    @Test
    void hiddenFieldIsDecidedByOnlyValue() {
        choices(List.of(YOUTH_GENERAL, NEWLYWED_GENERAL), List.of());

        var response = service.createLinked(MEMBER_ID, linked(answered("NEWLYWED"), null, null));

        assertThat(response.trackId()).isEqualTo("AT-ng");
        assertThat(response.answers()).isNotNull();
        assertThat(response.answers().supplyClass().answerState()).isEqualTo(RecordAnswerState.NOT_PROVIDED);
    }

    @Test
    void priorityOptionDecidesTrackAndIsStoredAsRank() {
        var response = service.createLinked(MEMBER_ID, linked(null, null, answered("AT-ng:R-2")));

        assertThat(response.trackId()).isEqualTo("AT-ng");
        var priority = savedLinked().answers().priorityCategory();
        assertThat(priority.rank()).isEqualTo(2);
        assertThat(priority.conditionId()).isEqualTo("R-2");
        assertThat(priority.optionId()).isEqualTo("AT-ng:R-2");
        assertThat(priority.value()).isNull();
        assertThat(priority.basis()).isEqualTo(AnswerBasis.USER);
    }

    @Test
    void priorityOfOtherTrackIsInvalid() {
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID,
            linked(answered("YOUTH"), answered("GENERAL"), answered("AT-ng:R-2"))))
            .isInstanceOf(InvalidApplicationRecordException.class);
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID, linked(answered("YOUTH"), null,
            answered("AT-ng:R-2"))))
            .isInstanceOf(InvalidApplicationRecordException.class);
        verify(writer, never()).createLinked(any());
    }

    @Test
    void valuesGoneByCorrectionAreNotAvailable() {
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID, linked(answered("STUDENT"), null, null)))
            .isInstanceOf(ApplicationOptionNotAvailableException.class);
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID,
            linked(answered("NEWLYWED"), answered("PRIORITY"), null)))
            .isInstanceOf(ApplicationOptionNotAvailableException.class);
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID, linked(null, null, answered("AT-yg:R-9"))))
            .isInstanceOf(ApplicationOptionNotAvailableException.class);
        verify(writer, never()).createLinked(any());
    }

    @Test
    void answerStateMustMatchValue() {
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID,
            linked(new FieldAnswer(RecordAnswerState.UNKNOWN, "YOUTH", null), null, null)))
            .isInstanceOf(InvalidApplicationRecordException.class);
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID,
            linked(new FieldAnswer(RecordAnswerState.ANSWERED, null, AnswerBasis.USER), null, null)))
            .isInstanceOf(InvalidApplicationRecordException.class);
        assertThatThrownBy(() -> service.createLinked(MEMBER_ID,
            linked(new FieldAnswer(RecordAnswerState.ANSWERED, "YOUTH", null), null, null)))
            .isInstanceOf(InvalidApplicationRecordException.class);
    }

    @Test
    void terminationReasonMakesCompletedRecord() {
        var request = new LinkedApplicationServiceRequest(NOTICE, null, ApplicationStatus.UNKNOWN,
            TerminationReason.WITHDRAWN);

        var response = service.createLinked(MEMBER_ID, request);

        assertThat(response.completed()).isTrue();
        assertThat(response.terminationReason()).isEqualTo("WITHDRAWN");
        assertThat(response.answers()).isNotNull();
        assertThat(response.answers().applicantType().answerState()).isEqualTo(RecordAnswerState.NOT_PROVIDED);
        assertThat(savedLinked().completed()).isTrue();
    }

    @Test
    void manualTrimsAndEmptiesBlankFields() {
        var response = service.createManual(MEMBER_ID, new ManualApplicationServiceRequest("  제주 청년 2차 ",
            ApplicationStatus.SUBMITTED, null, "  ", " https://example.com/notice "));

        assertThat(response.source()).isEqualTo("MANUAL");
        assertThat(response.manualNotice()).isNotNull();
        assertThat(response.manualNotice().name()).isEqualTo("제주 청년 2차");
        assertThat(response.manualNotice().agency()).isNull();
        assertThat(response.manualNotice().url()).isEqualTo("https://example.com/notice");
        ArgumentCaptor<ManualRecord> saved = ArgumentCaptor.forClass(ManualRecord.class);
        verify(writer).createManual(saved.capture());
        assertThat(saved.getValue().completed()).isFalse();
    }

    @Test
    void manualUrlMustBeWebAddress() {
        for (String url : List.of("ftp://example.com/a", "example.com", "https://", "http://exa mple.com")) {
            assertThatThrownBy(() -> service.createManual(MEMBER_ID,
                new ManualApplicationServiceRequest("공고", ApplicationStatus.SUBMITTED, null, null, url)))
                .as(url)
                .isInstanceOf(InvalidApplicationRecordException.class);
        }
        verify(writer, never()).createManual(any());
    }

    private void choices(List<NoticeTrack> tracks, List<PriorityCategoryOption> options) {
        NoticeVersion version = new NoticeVersion(1L, NOTICE, "https://example.com", VERSION_ID, "NV-1", 1, null, 3,
            "COMPLETE", "ACTIVE", "COMPLETE", "UNIT");
        when(formService.findChoices(NOTICE)).thenReturn(new FormChoices(version, tracks, options));
    }

    private LinkedRecord savedLinked() {
        ArgumentCaptor<LinkedRecord> saved = ArgumentCaptor.forClass(LinkedRecord.class);
        verify(writer).createLinked(saved.capture());
        return saved.getValue();
    }

    private static LinkedApplicationServiceRequest linked(@Nullable FieldAnswer applicantType,
        @Nullable FieldAnswer supplyClass, @Nullable FieldAnswer priority) {
        return new LinkedApplicationServiceRequest(NOTICE, new Answers(applicantType, supplyClass, priority),
            ApplicationStatus.SUBMITTED, null);
    }

    private static FieldAnswer answered(String value) {
        return new FieldAnswer(RecordAnswerState.ANSWERED, value, AnswerBasis.USER);
    }
}
