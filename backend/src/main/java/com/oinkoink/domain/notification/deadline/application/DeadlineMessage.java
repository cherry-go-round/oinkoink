package com.oinkoink.domain.notification.deadline.application;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notification.delivery.application.PushNotification;

/**
 * 기한 알림의 제목과 본문. 어느 공고의 어떤 일정인지 알 수 있게 공고 이름·일정·날짜(시각)를 넣는다.
 * 문구 표는 {@code docs/notification-policy.md}에 있다.
 */
public record DeadlineMessage(String title, String body) {
    private static final String UNKNOWN_EVENT_NAME = "일정";
    private static final String UNKNOWN_NOTICE_TITLE = "신청한 공고";
    /** FE 일정 이름(SCHEDULE_EVENT_NAMES)과 같게 둔다. */
    private static final Map<String, String> EVENT_NAMES = Map.of(
        "NOTICE", "공고",
        "APPLY", "접수",
        "DOC_TARGET_ANNOUNCE", "서류제출 대상자 발표",
        "DOC_SUBMIT", "서류 제출",
        "APPLICATION_DELETE_DEADLINE", "신청 취소 마감",
        "WINNER_ANNOUNCE", "당첨자 발표",
        "CONTRACT", "계약",
        "HOUSE_SEARCH_DEADLINE", "주택 물색 마감",
        "MOVE_IN", "입주");
    /** 시작과 끝이 있는 일정. 시작 날에 「시작돼요」로 알린다. 나머지는 그날 하루 일정으로 본다. */
    private static final Set<String> PERIOD_EVENTS = Set.of("APPLY", "DOC_SUBMIT", "CONTRACT", "MOVE_IN");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("M.d (E)", Locale.KOREAN);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    /**
     * 대상 일정의 문구를 만든다.
     *
     * @param round {@code START}·{@code D3}·{@code D0}
     * @param shared 시작 날에 서류 기한과 합쳐 한 번만 보내는 경우의 서류 기한. 아니면 null
     */
    public static DeadlineMessage create(LocalDate today, DeadlineCandidateService.Deadline deadline, String round,
        DeadlineCandidateService.@Nullable Deadline shared) {
        String notice = noticeTitle(deadline.noticeTitle());
        if (shared != null) {
            String name = eventName(shared.event());
            if (shared.date().equals(today)) {
                return new DeadlineMessage("오늘 " + name + " 시작·마감이에요", notice + " · " + until(today, shared));
            }
            return new DeadlineMessage("오늘 " + withSubject(name) + " 시작돼요", notice + " · " + until(today, shared));
        }
        String name = eventName(deadline.event());
        if (deadline.type() == PushNotification.Type.DOCUMENT_DEADLINE) {
            String title = "D0".equals(round) ? "오늘 " + name + " 마감이에요" : name + " 마감 3일 전이에요";
            return new DeadlineMessage(title, notice + " · " + until(today, deadline));
        }
        String title;
        if (!EVENT_NAMES.containsKey(deadline.event())) {
            title = "오늘 일정이 있어요";
        } else if (PERIOD_EVENTS.contains(deadline.event())) {
            title = "오늘 " + withSubject(name) + " 시작돼요";
        } else {
            title = "오늘 " + name + "일이에요";
        }
        return new DeadlineMessage(title, notice + " · " + on(deadline.date(), deadline.time()));
    }

    private static String noticeTitle(@Nullable String title) {
        return title == null || title.isBlank() ? UNKNOWN_NOTICE_TITLE : title.strip();
    }

    private static String eventName(String event) {
        return EVENT_NAMES.getOrDefault(event, UNKNOWN_EVENT_NAME);
    }

    /** 「11.13 (목) 18:00까지」, 오늘이면 「오늘 18:00까지」. 시각이 없으면 시각을 뺀다. */
    private static String until(LocalDate today, DeadlineCandidateService.Deadline deadline) {
        String date = deadline.date().equals(today) ? "오늘" : DATE.format(deadline.date());
        return (deadline.time() == null ? date : date + " " + TIME.format(deadline.time())) + "까지";
    }

    /** 「11.10 (화) 10:00」. 시각이 없으면 날짜만. */
    private static String on(LocalDate date, @Nullable LocalTime time) {
        return time == null ? DATE.format(date) : DATE.format(date) + " " + TIME.format(time);
    }

    /** 받침이 있으면 「이」, 없으면 「가」를 붙인다. */
    private static String withSubject(String word) {
        char last = word.charAt(word.length() - 1);
        boolean hasFinalConsonant = last >= '가' && last <= '힣' && (last - '가') % 28 != 0;
        return word + (hasFinalConsonant ? "이" : "가");
    }
}
