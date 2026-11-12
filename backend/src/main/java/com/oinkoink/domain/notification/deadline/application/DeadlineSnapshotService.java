package com.oinkoink.domain.notification.deadline.application;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notification.deadline.infrastructure.DeadlineSnapshotDao;
import com.oinkoink.domain.notification.delivery.application.PushNotification;

/** 한 날짜의 대상과 실행 기록을 한 트랜잭션으로 확정한다. */
@Service
public class DeadlineSnapshotService {
    private static final LocalTime SEND_TIME = LocalTime.of(9, 0);
    private final DeadlineTargetQueryRepository targetQueryRepository;
    private final DeadlineCandidateService candidates;
    private final DeadlineSnapshotDao snapshots;

    public DeadlineSnapshotService(DeadlineTargetQueryRepository targetQueryRepository,
        DeadlineCandidateService candidates, DeadlineSnapshotDao snapshots) {
        this.targetQueryRepository = targetQueryRepository;
        this.candidates = candidates;
        this.snapshots = snapshots;
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public void capture(LocalDate today) {
        if (!snapshots.start(today)) {
            return;
        }
        for (var target : targetQueryRepository.findTargets()) {
            var deadlines = candidates.findDeadlines(target.memberId(), target.applicationId());
            for (var deadline : deadlines) {
                String round = round(today, deadline);
                if (round != null) {
                    var shared = deadlines.stream()
                        .filter(item -> item.type() == PushNotification.Type.DOCUMENT_DEADLINE)
                        .filter(item -> today.equals(item.startDate()) && round(today, item) != null)
                        .filter(item -> item.equals(deadline) || item.matchesStart(deadline))
                        .filter(item -> deadlines.stream().anyMatch(item::matchesStart)).findFirst().orElse(null);
                    String key = shared == null ? deadline.key(target.applicationId(), round)
                        : shared.sharedKey(target.applicationId());
                    snapshots.save(today, new PushNotification(target.memberId(), key,
                        deadline.type(), "신청 일정 알림", "신청 기록에서 일정을 확인해 주세요.",
                        Long.toString(target.applicationId()), null));
                }
            }
        }
    }

    @Transactional(readOnly = true)
    public List<PushNotification> find(LocalDate today) {
        return snapshots.find(today);
    }

    private static @Nullable String round(LocalDate today, DeadlineCandidateService.Deadline deadline) {
        if (deadline.type() == PushNotification.Type.APPLICATION_DEADLINE) {
            return deadline.date().equals(today) ? "START" : null;
        }
        if (deadline.date().equals(today.plusDays(3))
            && (deadline.startDate() == null || !today.isBefore(deadline.startDate()))) {
            return "D3";
        }
        if (deadline.date().equals(today) && (deadline.time() == null || deadline.time().isAfter(SEND_TIME))) {
            return "D0";
        }
        return null;
    }
}
