package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationAnswers.Answer;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter.LinkedRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter.LinkedUpdate;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter.ManualRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter.StoredRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.application.HousingApplicationFormService.FormChoices;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.ApplicationAnswersServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.Answers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.FieldAnswer;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.ManualApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationCreatedResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.PriorityCategoryOption;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationOptionNotAvailableException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationNotClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.HousingApplicationRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ManualNotice;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswer;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;
import com.oinkoink.domain.housingapplication.wishlist.application.SavedHouseService;
import com.oinkoink.domain.member.member.application.MemberInputVersionService;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeTrack;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.TrackKey;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/**
 * 신청 기록 등록(명세 B10 공고 연결·B11 직접 입력, -310)·입력 내용 수정(B12·B13)·앱 기록 삭제(B7, -242). 판정을 실행하지
 * 않는다. 회원 입력 버전은 판정 입력인 종료 목록 기록이 바뀔 때만 올린다. 기록은 등록 당시 값으로 남고 프로필이 바뀌어도 고치지
 * 않는다. 같은 공고의 기록을 여러 건 허용하고 A6 내 신청 구분은 바꾸지 않는다. 상태는 여기서 바꾸지 않는다(B4).
 */
@Service
public class HousingApplicationRecordService {

    private static final String LINKED = "LINKED";
    private static final String MANUAL = "MANUAL";
    private static final Answers NO_ANSWERS = new Answers(null, null, null);

    private final HousingApplicationFormService formService;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final ApplicationRecordWriter writer;
    private final MemberInputVersionService inputVersionService;
    private final SavedHouseService savedHouseService;
    private final Clock clock;

    HousingApplicationRecordService(HousingApplicationFormService formService,
        NoticeTrackQueryRepository trackQueryRepository, ApplicationRecordWriter writer,
        MemberInputVersionService inputVersionService, SavedHouseService savedHouseService, Clock clock) {
        this.formService = formService;
        this.trackQueryRepository = trackQueryRepository;
        this.writer = writer;
        this.inputVersionService = inputVersionService;
        this.savedHouseService = savedHouseService;
        this.clock = clock;
    }

    /**
     * 고른 값은 공고 현재 버전의 B9 선택지로 검사한다. 신청 구분은 신청자 유형·공급구분으로 하나로 정해지거나 고른 선정순위가
     * 가리킬 때만 저장한다. 그 공고에 저장한 주택이 있으면 실제 신청 대상으로 옮겨 적는다(-535). 나중에 저장한 주택을 바꿔도 이
     * 기록은 그대로다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     * @throws InvalidApplicationRecordException 입력 상태와 값이 맞지 않거나 선정순위가 고른 신청 구분과 다름
     * @throws ApplicationOptionNotAvailableException 고른 값이 공고 현재 버전의 선택지에 없음
     */
    @Transactional
    public ApplicationCreatedResponse createLinked(long memberId, LinkedApplicationServiceRequest request) {
        String noticeId = request.noticeId();
        LinkedAnswers linked = resolveAnswers(noticeId, request.answers());
        NoticeVersion version = linked.version();

        TerminationReason reason = request.terminationReason();
        OffsetDateTime createdAt = OffsetDateTime.now(clock);
        AppliedHouse savedHouse = savedHouseService.findAppliedHouse(memberId, version.noticeId()).orElse(null);
        long id = writer.createLinked(new LinkedRecord(memberId, version.noticeId(), version.noticeVersionId(),
            version.ruleRevision(), linked.applyTrackId(), linked.answers(), savedHouse, request.status().name(),
            reason != null, name(reason), createdAt));
        increaseInputVersionIfClosed(memberId, reason != null);
        return new ApplicationCreatedResponse(Long.toString(id), LINKED, noticeId, linked.trackId(),
            linked.answers(), null, request.status().name(), reason != null, name(reason), createdAt);
    }

    /**
     * 공고명·공급기관·링크는 앞뒤 공백을 지운다. 빈 공급기관·링크는 null로 저장한다.
     *
     * @throws InvalidApplicationRecordException 빈 공고명이거나 http·https 링크가 아님
     */
    @Transactional
    public ApplicationCreatedResponse createManual(long memberId, ManualApplicationServiceRequest request) {
        ManualNotice notice = ManualNotice.of(request.name(), request.agency(), request.url());

        TerminationReason reason = request.terminationReason();
        OffsetDateTime createdAt = OffsetDateTime.now(clock);
        long id = writer.createManual(new ManualRecord(memberId, notice.name(), notice.agency(), notice.url(),
            request.status().name(), reason != null, name(reason), createdAt));
        increaseInputVersionIfClosed(memberId, reason != null);
        return new ApplicationCreatedResponse(Long.toString(id), MANUAL, null, null, null,
            new MyApplicationDetailResponse.ManualNotice(notice.name(), notice.agency(), notice.url()),
            request.status().name(), reason != null, name(reason), createdAt);
    }

    /**
     * 공고 연결 기록의 칸별 답을 통째로 바꾼다(B12). 검사는 등록(B10)과 같고 공고 현재 버전의 선택지로 한다. 기록도 공고
     * 현재 버전·규칙 차수를 가리키게 바꾼다. 상태와 공고는 바꾸지 않는다. 저장한 값과 같으면 아무것도 바꾸지 않는다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws InvalidApplicationRecordException 직접 입력 기록이거나 입력 상태와 값이 맞지 않음
     * @throws ApplicationOptionNotAvailableException 고른 값이 공고 현재 버전의 선택지에 없음
     */
    @Transactional
    public void replaceAnswers(long memberId, String applicationId, ApplicationAnswersServiceRequest request) {
        StoredRecord stored = getRecord(memberId, applicationId);
        HousingApplicationRecord record = stored.record();
        LinkedAnswers linked = resolveAnswers(record.linkedNoticeId(), request.answers());
        if (linked.isSameAs(stored)) {
            return;
        }
        NoticeVersion version = linked.version();
        writer.updateLinked(record.id(), new LinkedUpdate(version.noticeVersionId(),
            version.ruleRevision(), linked.applyTrackId(), linked.answers()));
        increaseInputVersionIfClosed(memberId, record.completed());
    }

    /**
     * 직접 입력 기록의 공고명·공급기관·링크를 통째로 바꾼다(B13). 검사는 등록(B11)과 같다. 저장한 값과 같으면 아무것도 바꾸지
     * 않는다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws InvalidApplicationRecordException 공고 연결 기록, 빈 공고명, http·https가 아닌 링크
     */
    @Transactional
    public void replaceManualNotice(long memberId, String applicationId, String name, @Nullable String agency,
        @Nullable String url) {
        HousingApplicationRecord record = getRecord(memberId, applicationId).record();
        record.verifyManual();
        ManualNotice notice = ManualNotice.of(name, agency, url);
        if (record.hasManualNotice(notice)) {
            return;
        }
        writer.updateManual(record.id(), notice);
        increaseInputVersionIfClosed(memberId, record.completed());
    }

    /**
     * 종료 목록 기록을 지운다(B7). 앱 기록만 지우며 「신청한 적 없음」으로 해석하지 않는다. 이력 인지 값이나 다른 기록은 바꾸지
     * 않는다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws ApplicationNotClosedException 진행 중 기록
     */
    @Transactional
    public void deleteApplication(long memberId, String applicationId) {
        HousingApplicationRecord record = getRecord(memberId, applicationId).record();
        record.verifyDeletable();
        writer.delete(record.id());
        inputVersionService.increaseInputVersion(memberId);
    }

    /**
     * 칸별 답을 공고 현재 버전의 B9 선택지로 검사하고 저장할 값을 정한다(B10·B12).
     */
    private LinkedAnswers resolveAnswers(String noticeId, @Nullable Answers requested) {
        FormChoices choices = formService.findChoices(noticeId);
        Answers answers = Objects.requireNonNullElse(requested, NO_ANSWERS);
        RecordAnswer applicantType = toAnswer(answers.applicantType());
        RecordAnswer supplyClass = toAnswer(answers.supplyClass());
        RecordAnswer priority = toAnswer(answers.priorityCategory());

        NoticeTrack fieldTrack = findTrack(noticeId, choices.tracks(), applicantType, supplyClass);
        PriorityChoice priorityChoice = findPriority(noticeId, choices, priority, applicantType, supplyClass,
            fieldTrack);
        NoticeTrack track = fieldTrack != null || priorityChoice == null ? fieldTrack : priorityChoice.track();
        NoticeVersion version = choices.version();
        Long applyTrackId = track == null ? null : findApplyTrackId(noticeId, version, track);
        ApplicationAnswers stored = new ApplicationAnswers(toStored(applicantType), toStored(supplyClass),
            toStored(priority, priorityChoice));
        return new LinkedAnswers(version, track == null ? null : track.trackId(), applyTrackId, stored);
    }

    /** 숫자가 아닌 id도 없는 기록으로 답한다(B3과 같음) */
    private StoredRecord getRecord(long memberId, String applicationId) {
        if (!applicationId.matches("[0-9]{1,18}")) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return writer.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
    }

    /**
     * 종료 목록 기록은 판정 요청의 과거 신청 기록(history.records)이 되므로 바뀌면 회원 입력 버전을 올린다. 진행 중 기록은
     * 판정 입력이 아니라 올리지 않는다.
     */
    private void increaseInputVersionIfClosed(long memberId, boolean closed) {
        if (closed) {
            inputVersionService.increaseInputVersion(memberId);
        }
    }

    private static RecordAnswer toAnswer(@Nullable FieldAnswer answer) {
        if (answer == null) {
            return RecordAnswer.NOT_PROVIDED;
        }
        return RecordAnswer.of(answer.answerState(), answer.value(), answer.basis());
    }

    /**
     * 답한 칸의 값을 가진 신청 구분이 없으면 정정으로 사라진 것으로 본다. 두 칸의 값이 정해지고 짝이 하나일 때만 신청 구분을
     * 정한다. 공고에 값이 하나뿐이라 B9가 숨긴 칸은 미입력이어도 그 값으로 정해진 것으로 본다. 모름은 정하지 않는다.
     */
    private static @Nullable NoticeTrack findTrack(String noticeId, List<NoticeTrack> tracks,
        RecordAnswer applicantType, RecordAnswer supplyClass) {
        List<NoticeTrack> matched = tracks.stream()
            .filter(track -> matches(applicantType, track.applicantType()))
            .filter(track -> matches(supplyClass, track.supplyClass()))
            .toList();
        if ((applicantType.answered() || supplyClass.answered()) && matched.isEmpty()) {
            throw new ApplicationOptionNotAvailableException(noticeId, "track");
        }
        boolean decided = isDecided(applicantType, tracks.stream().map(NoticeTrack::applicantType))
            && isDecided(supplyClass, tracks.stream().map(NoticeTrack::supplyClass));
        if (!decided || matched.size() != 1) {
            return null;
        }
        return matched.getFirst();
    }

    private static boolean isDecided(RecordAnswer answer, Stream<String> values) {
        if (answer.answered()) {
            return true;
        }
        return answer.answerState() == RecordAnswerState.NOT_PROVIDED && values.distinct().count() == 1;
    }

    /**
     * 선정순위 선택지의 신청 구분은 답한 신청자 유형·공급구분, 정한 신청 구분과 같아야 한다.
     */
    private static @Nullable PriorityChoice findPriority(String noticeId, FormChoices choices,
        RecordAnswer priority, RecordAnswer applicantType, RecordAnswer supplyClass, @Nullable NoticeTrack track) {
        if (!priority.answered()) {
            return null;
        }
        PriorityCategoryOption option = choices.options().stream()
            .filter(candidate -> candidate.optionId().equals(priority.value()))
            .findFirst()
            .orElseThrow(() -> new ApplicationOptionNotAvailableException(noticeId, "priorityCategory"));
        NoticeTrack optionTrack = choices.tracks().stream()
            .filter(candidate -> candidate.trackId().equals(option.trackId()))
            .findFirst()
            .orElseThrow(() -> new ApplicationOptionNotAvailableException(noticeId, "priorityCategory"));
        boolean sameTrack = track == null || track.trackId().equals(optionTrack.trackId());
        if (!sameTrack || !matches(applicantType, optionTrack.applicantType())
            || !matches(supplyClass, optionTrack.supplyClass())) {
            throw new InvalidApplicationRecordException("선정순위가 고른 신청 구분과 다릅니다.");
        }
        return new PriorityChoice(option, optionTrack);
    }

    private long findApplyTrackId(String noticeId, NoticeVersion version, NoticeTrack track) {
        return trackQueryRepository.findCurrentTrack(version.noticeVersionId(), track.trackId())
            .map(TrackKey::applyTrackId)
            .orElseThrow(() -> new ApplicationOptionNotAvailableException(noticeId, "track"));
    }

    /** 답하지 않은 칸은 어느 값과도 맞는 것으로 본다. */
    private static boolean matches(RecordAnswer answer, String value) {
        return !answer.answered() || value.equals(answer.value());
    }

    private static Answer toStored(RecordAnswer answer) {
        return new Answer(answer.answerState(), answer.value(), null, null, null, answer.basis());
    }

    private static Answer toStored(RecordAnswer answer, @Nullable PriorityChoice choice) {
        if (choice == null) {
            return new Answer(answer.answerState(), null, null, null, null, null);
        }
        PriorityCategoryOption option = choice.option();
        return new Answer(answer.answerState(), null, option.rank(), option.conditionId(), option.optionId(),
            answer.basis());
    }

    private static @Nullable String name(@Nullable TerminationReason reason) {
        return reason == null ? null : reason.name();
    }

    /** 고른 선정순위 선택지와 그 선택지의 신청 구분 */
    private record PriorityChoice(PriorityCategoryOption option, NoticeTrack track) {
    }

    /**
     * 검사를 마친 칸별 답과 저장할 공고 버전·신청 구분.
     *
     * @param trackId 정한 신청 구분의 서비스 id. 정하지 못했으면 null
     * @param applyTrackId 같은 신청 구분의 내부 id
     */
    private record LinkedAnswers(NoticeVersion version, @Nullable String trackId, @Nullable Long applyTrackId,
        ApplicationAnswers answers) {

        /** 저장한 답·공고 버전·규칙 차수·신청 구분과 모두 같은가. 같으면 저장하지 않는다(B12). */
        boolean isSameAs(StoredRecord stored) {
            return answers.equals(stored.answers())
                && Objects.equals(version.noticeVersionId(), stored.noticeVersionId())
                && Objects.equals(version.ruleRevision(), stored.ruleRevision())
                && Objects.equals(applyTrackId, stored.applyTrackId());
        }
    }
}
