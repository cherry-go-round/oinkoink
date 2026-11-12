package com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;

/**
 * 지난 공고 일정에 따라 사용자에게 결과를 물을 상태 확인 건을 찾는다(07-5, 명세 B18, PRE-04·결정 1·67·76). 저장하지 않고
 * 조회할 때마다 계산한다. 그래서 B4·B5로 상태나 제출 기록이 바뀌면 조건이 맞지 않아 그 확인 건은 저절로 해소된다.
 *
 * <p>날짜가 지났다는 이유로 상태를 바꾸지 않는다. 묻기만 한다.
 */
public final class StatusConfirmationRule {
    private static final List<ConfirmationAnswer> DOC_TARGET_ANSWERS = List.of(ConfirmationAnswer.DOCUMENT_TARGET,
        ConfirmationAnswer.NOT_SELECTED, ConfirmationAnswer.NOT_YET);
    private static final List<ConfirmationAnswer> SUBMISSION_ANSWERS = List.of(
        ConfirmationAnswer.SUBMITTED_DOCUMENTS, ConfirmationAnswer.NOT_SUBMITTED, ConfirmationAnswer.NOT_YET);
    private static final List<ConfirmationAnswer> WINNER_ANSWERS = List.of(ConfirmationAnswer.SELECTED,
        ConfirmationAnswer.RESERVE, ConfirmationAnswer.NOT_SELECTED, ConfirmationAnswer.NOT_YET);
    private static final List<ConfirmationAnswer> HOUSING_ANSWERS = List.of(ConfirmationAnswer.HOUSING_SELECTED,
        ConfirmationAnswer.NOT_SELECTED, ConfirmationAnswer.NOT_YET);
    private static final List<ConfirmationAnswer> CONTRACT_ANSWERS = List.of(ConfirmationAnswer.CONTRACTED,
        ConfirmationAnswer.NOT_YET, ConfirmationAnswer.CHANGE_STATUS);

    private StatusConfirmationRule() {
    }

    /**
     * 기록 하나의 확인 건. 해당하는 것이 여럿이면 가장 앞 단계 하나만 고른다. 앞 단계를 답하면 상태가 바뀌어 다음 건은 다음
     * 조회에 나온다.
     *
     * @param today 오늘(KST). 확정 날짜가 오늘보다 앞이면 지난 일정이다
     */
    public static Optional<StatusConfirmation> find(Situation situation, LocalDate today) {
        for (Candidate candidate : findCandidates(situation)) {
            Optional<ScheduleEntry> passed = findPassedSchedule(candidate.key().event(), situation, today);
            if (passed.isPresent()) {
                return Optional.of(new StatusConfirmation(candidate.key(), NextSchedule.of(passed.get()),
                    candidate.answers()));
            }
        }
        return Optional.empty();
    }

    /** 상태·절차·제출 기록에 따라 볼 확인 건 후보. 앞 단계부터. 확인 건 표는 명세 B18 「확인 건」과 같다. */
    private static List<Candidate> findCandidates(Situation situation) {
        ApplicationFlow flow = situation.flow();
        return switch (situation.status()) {
            case SUBMITTED -> {
                if (flow == ApplicationFlow.STANDARD) {
                    yield List.of(new Candidate(StatusConfirmationKey.DOC_TARGET_RESULT, DOC_TARGET_ANSWERS));
                }
                if (flow == ApplicationFlow.STANDARD_NO_DOC_TARGET) {
                    yield List.of(new Candidate(StatusConfirmationKey.WINNER_RESULT, WINNER_ANSWERS));
                }
                if (flow == ApplicationFlow.HOUSING_SEARCH) {
                    yield List.of(new Candidate(StatusConfirmationKey.WINNER_RESULT, HOUSING_ANSWERS));
                }
                // 절차를 모르면 다음 결과가 서류제출 대상인지 당첨인지 몰라 묻지 않는다
                yield List.of();
            }
            case DOCUMENT_TARGET -> situation.reviewSubmitted()
                ? List.of(new Candidate(StatusConfirmationKey.REVIEWED_WINNER_RESULT, WINNER_ANSWERS))
                : List.of(new Candidate(StatusConfirmationKey.DOC_SUBMIT_CHECK, SUBMISSION_ANSWERS));
            case SELECTED -> flow == ApplicationFlow.STANDARD_NO_DOC_TARGET && !situation.reviewSubmitted()
                ? List.of(new Candidate(StatusConfirmationKey.WINNER_DOC_SUBMIT_CHECK, SUBMISSION_ANSWERS),
                    new Candidate(StatusConfirmationKey.WINNER_CONTRACT_CHECK, CONTRACT_ANSWERS))
                : List.of(new Candidate(StatusConfirmationKey.WINNER_CONTRACT_CHECK, CONTRACT_ANSWERS));
            case RESERVE -> List.of(new Candidate(StatusConfirmationKey.RESERVE_CONTRACT_CHECK, CONTRACT_ANSWERS));
            case UNKNOWN, HOUSING_SELECTED, CONTRACTED -> List.of();
        };
    }

    /**
     * 그 기록에 적용되는 같은 종류 일정이 모두 확정이고 모두 지났으면 가장 늦은 일정. 미정·개별 안내가 섞이거나 하나라도 남아
     * 있으면 없다. 신청 구분 일정은 기록한 신청 구분과 같을 때만 본다.
     */
    private static Optional<ScheduleEntry> findPassedSchedule(String event, Situation situation, LocalDate today) {
        List<ScheduleEntry> entries = situation.schedule().stream()
            .filter(entry -> entry.event().equals(event))
            .filter(entry -> entry.trackId() == null || Objects.equals(entry.trackId(), situation.trackId()))
            .toList();
        if (entries.isEmpty() || !entries.stream().allMatch(entry -> entry.passed(today))) {
            return Optional.empty();
        }
        return entries.stream().max(Comparator.comparing(StatusConfirmationRule::lastDate));
    }

    /** 지난 일정의 마지막 날. 지났다고 판단한 일정에는 날짜가 있다. */
    private static LocalDate lastDate(ScheduleEntry entry) {
        LocalDate end = entry.endDate();
        if (end != null) {
            return end;
        }
        LocalDate start = entry.startDate();
        if (start == null) {
            throw new IllegalStateException("날짜 없는 일정은 지난 일정이 아니다");
        }
        return start;
    }

    /**
     * 확인 건을 정하는 재료. 진행 중 기록만 넘긴다(종료 기록은 묻지 않는다).
     *
     * @param flow 공고 절차. 공급 틀을 모르면 null
     * @param trackId 기록한 신청 구분. 고르지 않았으면 null이고 공고 공통 일정만 본다
     * @param reviewSubmitted 심사 단계 「제출했어요」(B5 {@code REVIEW}) 기록이 있는지
     * @param schedule 공고 현재 버전의 일정, 기재 순서. 정정되면 최신 일정만 오므로 연기된 옛 날짜로는 묻지 않는다
     */
    public record Situation(
        ApplicationStatus status,
        @Nullable ApplicationFlow flow,
        @Nullable String trackId,
        boolean reviewSubmitted,
        List<ScheduleEntry> schedule) {
    }

    /**
     * 찾은 확인 건.
     *
     * @param schedule 지난 일정의 표시 재료. 기간이면 끝 날짜를 보인다
     * @param answers 답 버튼, 보이는 순서대로
     */
    public record StatusConfirmation(StatusConfirmationKey key, NextSchedule schedule,
        List<ConfirmationAnswer> answers) {
    }

    private record Candidate(StatusConfirmationKey key, List<ConfirmationAnswer> answers) {
    }
}
