package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;

/**
 * 신청 상태·제출 기록·공고 행동으로 다음 할 일을 정한다(명세 B17, -243). 저장하지 않고 조회할 때마다 계산한다.
 *
 * <p>「지금 할 일」은 공고 행동의 종류와 안내 코드의 고정 표로 고른다. 추출의 적용 상태({@code apply_status})는 기관마다
 * 다른 원문이라 쓰지 않는다. 순번 도래나 물색·권리분석 체크로 신청 상태를 바꾸지 않는다.
 */
public final class NextTaskRule {
    private static final String DOC_SUBMIT = "DOC_SUBMIT";
    private static final String HOUSE_SELECT = "HOUSE_SELECT";
    private static final String CONTRACT_NOTICE = "CONTRACT_NOTICE";
    private static final String HOUSE_SEARCH = "HOUSE_SEARCH";
    private static final String RIGHTS_ANALYSIS_REQUEST = "RIGHTS_ANALYSIS_REQUEST";
    /** 대기자 모집(입주 대기)은 이번에 다루지 않는다. 추출에 대기자 모집을 가르는 칸이 없다 */
    private static final String MOVE_IN_WAIT_NOTICE = "MOVE_IN_WAIT_NOTICE";
    private static final String PASSED = "PASSED";
    private static final String NO_EVIDENCE = "NO_EVIDENCE";

    /** 안내 코드마다 「지금 할 일」로 앞에 두는 공고 행동 종류. 표에 없는 안내는 지금 할 공고 행동이 없다. */
    private static final Map<NextTaskGuide, Set<String>> CURRENT_KINDS = Map.of(
        NextTaskGuide.SUBMIT_DOCUMENTS, Set.of(DOC_SUBMIT),
        NextTaskGuide.SELECT_HOUSE_AND_CONTRACT, Set.of(HOUSE_SELECT, CONTRACT_NOTICE),
        NextTaskGuide.WAIT_RESERVE_TURN, Set.of(HOUSE_SELECT, CONTRACT_NOTICE),
        NextTaskGuide.SEARCH_HOUSE, Set.of(HOUSE_SEARCH, RIGHTS_ANALYSIS_REQUEST, CONTRACT_NOTICE));

    private NextTaskRule() {
    }

    /**
     * @param today 오늘(KST). 지난 일정은 기한으로 고르지 않는다
     */
    public static NextTasks decide(Situation situation, LocalDate today) {
        if (situation.closed()) {
            return new NextTasks(NextTaskGuide.CLOSED, null, false, List.of());
        }
        List<NoticeTask> shown = situation.tasks().stream()
            .filter(task -> task.visible() && applies(task.trackId(), situation.trackId()))
            .toList();
        NextTaskGuide guide = decideGuide(situation, shown);
        Set<String> currentKinds = CURRENT_KINDS.getOrDefault(guide, Set.of());

        List<PlannedTask> current = new ArrayList<>();
        List<PlannedTask> others = new ArrayList<>();
        for (NoticeTask task : shown) {
            if (currentKinds.contains(task.actionKind())) {
                current.add(plan(task, true, situation.reviewSubmitted()));
            } else {
                others.add(plan(task, false, situation.reviewSubmitted()));
            }
        }
        current.addAll(others);
        return new NextTasks(guide, findDue(situation, guide, today), needsTrack(situation), List.copyOf(current));
    }

    private static NextTaskGuide decideGuide(Situation situation, List<NoticeTask> shown) {
        return switch (situation.status()) {
            case UNKNOWN -> NextTaskGuide.REGISTER_STATUS;
            // 절차를 모르면 있는지 모르는 서류제출 대상 발표 대신 결과 발표를 기다린다고 안내한다
            case SUBMITTED -> situation.flow() == ApplicationFlow.STANDARD
                ? NextTaskGuide.WAIT_DOC_TARGET_ANNOUNCE : NextTaskGuide.WAIT_RESULT_ANNOUNCE;
            case DOCUMENT_TARGET -> situation.reviewSubmitted()
                ? NextTaskGuide.WAIT_RESULT_ANNOUNCE : NextTaskGuide.SUBMIT_DOCUMENTS;
            case SELECTED -> submitsAfterWinner(situation, shown)
                ? NextTaskGuide.SUBMIT_DOCUMENTS : NextTaskGuide.SELECT_HOUSE_AND_CONTRACT;
            case RESERVE -> NextTaskGuide.WAIT_RESERVE_TURN;
            case HOUSING_SELECTED -> NextTaskGuide.SEARCH_HOUSE;
            case CONTRACTED -> NextTaskGuide.CONTRACTED;
        };
    }

    /**
     * 당첨 먼저 공고(서류제출 대상 단계가 없음)에서 당첨 뒤 낼 서류가 있고 아직 「제출했어요」를 남기지 않았는지(결정 67).
     * 이 절차에서는 서류 제출이 당첨 발표보다 앞서지 않으므로, 서류 제출 행동이나 일정이 있으면 당첨 뒤의 일이다.
     */
    private static boolean submitsAfterWinner(Situation situation, List<NoticeTask> shown) {
        if (situation.flow() != ApplicationFlow.STANDARD_NO_DOC_TARGET || situation.reviewSubmitted()) {
            return false;
        }
        return shown.stream().anyMatch(task -> task.actionKind().equals(DOC_SUBMIT))
            || situation.schedule().stream()
                .anyMatch(entry -> entry.event().equals(DOC_SUBMIT) && applies(entry.trackId(), situation.trackId()));
    }

    /**
     * B2 {@code nextSchedule}과 같은 후보에서 제출 기록만 더 본다. 서류를 낼 차례면 서류 제출을 먼저 보고, 심사 서류를
     * 냈으면 서류 제출을 건너뛴다. B2는 제출 기록을 보지 않아서 이 두 경우에 B2와 다를 수 있다.
     */
    private static @Nullable NextSchedule findDue(Situation situation, NextTaskGuide guide, LocalDate today) {
        List<String> events = new ArrayList<>(NextScheduleRule.findCandidateEvents(situation.status()));
        if (guide == NextTaskGuide.SUBMIT_DOCUMENTS && !events.contains(DOC_SUBMIT)) {
            events.addFirst(DOC_SUBMIT);
        }
        if (situation.reviewSubmitted()) {
            events.remove(DOC_SUBMIT);
        }
        return NextScheduleRule.findUpcoming(events, situation.trackId(), situation.schedule(), today).orElse(null);
    }

    /** 신청 구분을 고르지 않았는데 신청 구분마다 다른 일정·행동이 있으면, 고를 때 더 보인다. */
    private static boolean needsTrack(Situation situation) {
        if (situation.trackId() != null) {
            return false;
        }
        return situation.schedule().stream().anyMatch(entry -> entry.trackId() != null)
            || situation.tasks().stream().anyMatch(task -> task.visible() && task.trackId() != null);
    }

    /**
     * 서류 제출은 심사 단계 제출 기록이 완료 표시이고 서류 카드 자리({@code REVIEW})를 붙인다. 그 밖의 공고 행동은 완료를
     * 저장하는 곳이 없어 완료 여부를 모른다(null). 검증하지 못한 행동은 기한·방법을 내리지 않는다(결정 59).
     */
    private static PlannedTask plan(NoticeTask task, boolean current, boolean reviewSubmitted) {
        boolean documentSubmit = task.actionKind().equals(DOC_SUBMIT);
        ScheduleEntry deadline = task.deadline();
        boolean verified = task.verified();
        return new PlannedTask(
            task.actionId(),
            task.actionKind(),
            task.title(),
            verified ? task.methodText() : null,
            verified && deadline != null ? NextSchedule.of(deadline) : null,
            verified,
            documentSubmit ? DocumentStage.REVIEW : null,
            current,
            documentSubmit ? Boolean.valueOf(reviewSubmitted) : null);
    }

    private static boolean applies(@Nullable String itemTrackId, @Nullable String recordedTrackId) {
        return itemTrackId == null || itemTrackId.equals(recordedTrackId);
    }

    /**
     * 다음 할 일을 정하는 재료.
     *
     * @param status 기록한 진행 상태. 종료 기록이면 종료 직전 상태다
     * @param closed 종료 목록의 기록인지. 종료는 상태가 아니라 완료 여부로 남는다(ADR 0008)
     * @param flow 공고 절차. 직접 입력이거나 공급 틀을 모르면 null
     * @param trackId 기록한 신청 구분. 고르지 않았으면 null
     * @param reviewSubmitted 심사 단계 「제출했어요」(B5 {@code REVIEW}) 기록이 있는지
     * @param schedule 공고 현재 버전의 일정, 기재 순서. 공고 미연결·취소이거나 공개한 분석이 없으면 빈 목록
     * @param tasks 공고 현재 버전의 공고 행동, 기재 순서. 빈 목록이 되는 경우는 {@code schedule}과 같다
     */
    public record Situation(
        ApplicationStatus status,
        boolean closed,
        @Nullable ApplicationFlow flow,
        @Nullable String trackId,
        boolean reviewSubmitted,
        List<ScheduleEntry> schedule,
        List<NoticeTask> tasks) {
    }

    /**
     * 공고 행동 하나(추출 {@code notice_action}).
     *
     * @param actionKind DOC_SUBMIT·HOUSE_SELECT·CONTRACT_NOTICE·HOUSE_SEARCH·RIGHTS_ANALYSIS_REQUEST·
     *     MOVE_IN_WAIT_NOTICE·OTHER
     * @param trackId 신청 구분 하나에만 적용되면 그 id, 공고 공통이면 null
     * @param title 원문의 절차 이름
     * @param methodText 방법 원문. 확인하지 못했으면 null
     * @param deadline 기한 일정. 연결한 일정이 없으면 null
     * @param validationStatus 추출 검증 결과 PASSED·UNRESOLVED
     * @param failureReasons UNRESOLVED의 사유
     */
    public record NoticeTask(
        String actionId,
        String actionKind,
        @Nullable String trackId,
        String title,
        @Nullable String methodText,
        @Nullable ScheduleEntry deadline,
        String validationStatus,
        List<String> failureReasons) {

        boolean verified() {
            return PASSED.equals(validationStatus);
        }

        /** 근거 조항이 없는 행동(결정 59)과 입주 대기 안내는 할 일로 보이지 않는다. */
        boolean visible() {
            return !failureReasons.contains(NO_EVIDENCE) && !actionKind.equals(MOVE_IN_WAIT_NOTICE);
        }
    }

    /**
     * 정한 결과.
     *
     * @param due 안내의 기한. 고를 일정이 없으면 null
     * @param trackNeeded 신청 구분을 고르면 일정·할 일이 더 보이는지
     * @param tasks 보일 공고 행동. 지금 할 일을 기재 순서로 먼저, 나머지를 기재 순서로 뒤에 둔다
     */
    public record NextTasks(NextTaskGuide guide, @Nullable NextSchedule due, boolean trackNeeded,
        List<PlannedTask> tasks) {
    }

    /**
     * 보일 공고 행동 하나.
     *
     * @param methodText 검증하지 못했으면 null(「공고 원문에서 확인」)
     * @param due 기한. 검증하지 못했거나 기한 일정이 없으면 null
     * @param documentStage 서류 카드를 붙일 서류 단계. 서류 제출만 {@code REVIEW}이고 나머지는 null
     * @param current 지금 상태에서 할 일인지
     * @param completed 서류 제출만 심사 단계 제출 기록으로 채운다. 나머지는 완료를 저장하는 곳이 없어 null
     */
    public record PlannedTask(
        String actionId,
        String actionKind,
        String title,
        @Nullable String methodText,
        @Nullable NextSchedule due,
        boolean verified,
        @Nullable DocumentStage documentStage,
        boolean current,
        @Nullable Boolean completed) {
    }
}
