package com.oinkoink.domain.housingapplication.application;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Stream;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationAnswers.Answer;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordWriter.LinkedRecord;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordWriter.ManualRecord;
import com.oinkoink.domain.housingapplication.application.HousingApplicationFormResponse.PriorityCategoryOption;
import com.oinkoink.domain.housingapplication.application.HousingApplicationFormService.FormChoices;
import com.oinkoink.domain.housingapplication.application.LinkedApplicationRequest.Answers;
import com.oinkoink.domain.housingapplication.application.LinkedApplicationRequest.FieldAnswer;
import com.oinkoink.domain.housingapplication.application.MyApplicationDetailResponse.ManualNotice;
import com.oinkoink.domain.housingapplication.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.domain.RecordAnswer;
import com.oinkoink.domain.housingapplication.domain.RecordAnswerState;
import com.oinkoink.domain.housingapplication.domain.TerminationReason;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.application.NoticeTrackQueryRepository.NoticeTrack;
import com.oinkoink.domain.notice.application.NoticeTrackQueryRepository.TrackKey;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;

/**
 * 신청 기록 등록(명세 B10 공고 연결·B11 직접 입력, -310). 판정을 실행하지 않고 회원 입력 버전도 올리지 않는다. 기록은 등록
 * 당시 값으로 남고 프로필이 바뀌어도 고치지 않는다. 같은 공고의 기록을 여러 건 허용하고 A6 내 신청 구분은 바꾸지 않는다.
 */
@Service
public class HousingApplicationRecordService {

    private static final String LINKED = "LINKED";
    private static final String MANUAL = "MANUAL";
    private static final Set<String> URL_SCHEMES = Set.of("http", "https");
    private static final Answers NO_ANSWERS = new Answers(null, null, null);

    private final HousingApplicationFormService formService;
    private final NoticeTrackQueryRepository noticeTrackQuery;
    private final ApplicationRecordWriter writer;
    private final Clock clock;

    HousingApplicationRecordService(HousingApplicationFormService formService,
        NoticeTrackQueryRepository noticeTrackQuery, ApplicationRecordWriter writer, Clock clock) {
        this.formService = formService;
        this.noticeTrackQuery = noticeTrackQuery;
        this.writer = writer;
        this.clock = clock;
    }

    /**
     * 고른 값은 공고 현재 버전의 B9 선택지로 검사한다. 신청 구분은 신청자 유형·공급구분으로 하나로 정해지거나 고른 선정순위가
     * 가리킬 때만 저장한다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     * @throws InvalidApplicationRecordException 입력 상태와 값이 맞지 않거나 선정순위가 고른 신청 구분과 다름
     * @throws ApplicationOptionNotAvailableException 고른 값이 공고 현재 버전의 선택지에 없음
     */
    @Transactional
    public ApplicationCreatedResponse createLinked(long memberId, LinkedApplicationRequest request) {
        String noticeId = request.noticeId();
        FormChoices choices = formService.findChoices(noticeId);
        Answers answers = Objects.requireNonNullElse(request.answers(), NO_ANSWERS);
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

        TerminationReason reason = request.terminationReason();
        OffsetDateTime createdAt = OffsetDateTime.now(clock);
        long id = writer.createLinked(new LinkedRecord(memberId, version.noticeId(), version.noticeVersionId(),
            version.ruleRevision(), applyTrackId, stored, request.status().name(), reason != null, name(reason),
            createdAt));
        return new ApplicationCreatedResponse(Long.toString(id), LINKED, noticeId,
            track == null ? null : track.trackId(), stored, null, request.status().name(), reason != null,
            name(reason), createdAt);
    }

    /**
     * 공고명·공급기관·링크는 앞뒤 공백을 지운다. 빈 공급기관·링크는 null로 저장한다.
     *
     * @throws InvalidApplicationRecordException 빈 공고명이거나 http·https 링크가 아님
     */
    @Transactional
    public ApplicationCreatedResponse createManual(long memberId, ManualApplicationRequest request) {
        String name = request.name().strip();
        if (name.isEmpty()) {
            throw new InvalidApplicationRecordException("공고명이 비었습니다.");
        }
        String agency = blankToNull(request.agency());
        String url = blankToNull(request.url());
        if (url != null && !isWebUrl(url)) {
            throw new InvalidApplicationRecordException("공고 링크는 http·https 주소여야 합니다.");
        }

        TerminationReason reason = request.terminationReason();
        OffsetDateTime createdAt = OffsetDateTime.now(clock);
        long id = writer.createManual(new ManualRecord(memberId, name, agency, url, request.status().name(),
            reason != null, name(reason), createdAt));
        return new ApplicationCreatedResponse(Long.toString(id), MANUAL, null, null, null,
            new ManualNotice(name, agency, url), request.status().name(), reason != null, name(reason), createdAt);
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
        return noticeTrackQuery.findCurrentTrack(version.noticeVersionId(), track.trackId())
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

    private static @Nullable String blankToNull(@Nullable String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.strip();
    }

    private static boolean isWebUrl(String url) {
        try {
            URI uri = new URI(url);
            String scheme = uri.getScheme();
            return scheme != null && URL_SCHEMES.contains(scheme.toLowerCase(Locale.ROOT)) && uri.getHost() != null;
        } catch (URISyntaxException exception) {
            return false;
        }
    }

    /** 고른 선정순위 선택지와 그 선택지의 신청 구분 */
    private record PriorityChoice(PriorityCategoryOption option, NoticeTrack track) {
    }
}
