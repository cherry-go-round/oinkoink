package com.oinkoink.domain.housingapplication.applicationrecord.application.document;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.DocumentInfo;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Deadline;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Group;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Progress;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.StageBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDeadlineRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentProgress;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentProgress.CheckTarget;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;

/**
 * 신청 기록 하나의 서류 준비 진행률(B22, -382). 읽기만 한다.
 *
 * <p>체크 대상은 서류 목록(B20)의 지금 단계 결과를 그대로 센다. 그래서 서류 목록과 카드의 대상이 같고, 다른 단계·정정 전
 * 판본·선별에서 빠진 요건의 체크 행은 세지 않는다. 마감 일정과 단계 근거의 공고 절차는 공고 현재 버전에서 따로 읽는다.
 */
@Service
@Transactional(readOnly = true)
public class DocumentProgressService {
    private final DocumentListService documents;
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final NoticeQueryRepository noticeQueryRepository;

    public DocumentProgressService(DocumentListService documents,
        ApplicationRecordQueryRepository recordQueryRepository, NoticeQueryRepository noticeQueryRepository) {
        this.documents = documents;
        this.recordQueryRepository = recordQueryRepository;
        this.noticeQueryRepository = noticeQueryRepository;
    }

    /**
     * 순서: 서류 목록(기록 확인 포함) → 대상 세기 → 공고 일정 → 마감 고르기.
     *
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     */
    public DocumentProgressResponse getProgress(long memberId, String applicationId) {
        DocumentListResponse list = documents.findDocuments(memberId, applicationId, null);
        RecordSummary record = recordQueryRepository.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId))
            .summary();
        DocumentProgress progress = DocumentProgress.count(toCheckTargets(list));
        NoticeSchedule notice = findNoticeSchedule(record);
        Deadline deadline = DocumentDeadlineRule.findDeadline(list.currentStage(), record.trackId(), notice.schedule())
            .map(schedule -> new Deadline(schedule.event(), schedule.point(), schedule.sourceLabel(),
                schedule.dateStatus(), schedule.date(), schedule.time()))
            .orElse(null);
        ApplicationFlow flow = notice.flow();
        return new DocumentProgressResponse(
            applicationId,
            decideProgress(list.documentInfo(), list.totalCount()),
            list.currentStage(),
            new StageBasis(record.status(), flow == null ? null : flow.name()),
            list.trackNeeded(),
            progress.prepared(),
            progress.total(),
            countConditional(list),
            progress.groups().stream()
                .map(group -> new Group(group.group(), group.prepared(), group.total()))
                .toList(),
            deadline);
    }

    private static Progress decideProgress(DocumentInfo documentInfo, int documentCount) {
        if (documentInfo == DocumentInfo.MISSING) {
            return Progress.DOCUMENT_INFO_MISSING;
        }
        return documentCount == 0 ? Progress.NO_TARGETS : Progress.READY;
    }

    /** 지금 단계의 해당자 서류 수. 체크 전에는 진행률에 들지 않아 {@code total}이 0이어도 화면이 이 수로 입구를 보인다. */
    private static int countConditional(DocumentListResponse list) {
        return (int) list.groups().stream()
            .flatMap(group -> group.documents().stream())
            .filter(document -> document.decision() == DocumentDecision.CONDITIONAL)
            .count();
    }

    /** B20의 체크 항목을 묶음 순서대로 편다. B20이 이미 (요건, 단계, 사람)마다 한 항목만 담는다. */
    private static List<CheckTarget> toCheckTargets(DocumentListResponse list) {
        return list.groups().stream()
            .flatMap(group -> group.documents().stream()
                .flatMap(document -> document.targets().stream()
                    .map(target -> new CheckTarget(group.acquireType(), document.decision(), target.state()))))
            .toList();
    }

    /**
     * 연결한 공고의 현재 버전에서 일정과 절차를 읽는다. 절차는 B3·B17과 같이 공고가 취소돼도 정하지만, 취소한 공고의 일정은
     * 마감으로 쓰지 않는다(B17과 같은 기준). 공개한 분석이 없으면 일정이 없다.
     */
    private NoticeSchedule findNoticeSchedule(RecordSummary record) {
        String noticeId = record.noticeId();
        NoticeVersion version = noticeId == null ? null
            : noticeQueryRepository.findCurrentVersion(noticeId).orElse(null);
        if (version == null) {
            return new NoticeSchedule(null, List.of());
        }
        Integer revision = version.ruleRevision();
        List<ScheduleEntry> schedule = revision == null ? List.of()
            : noticeQueryRepository.findSchedule(version.noticeVersionId(), revision).stream()
                .map(DocumentProgressService::toEntry)
                .toList();
        ApplicationFlow flow = ApplicationFlowRule.decide(version.supplyFrame(), schedule);
        return new NoticeSchedule(flow, "CANCELLED".equals(version.postStatus()) ? List.of() : schedule);
    }

    private static ScheduleEntry toEntry(ScheduleItem item) {
        return new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(), item.startTime(),
            item.endDate(), item.endTime(), item.sourceLabel());
    }

    /**
     * @param flow 공고 절차. 직접 입력이거나 공급 틀을 모르면 null
     * @param schedule 마감 후보 일정. 공고 미연결·취소이거나 공개한 분석이 없으면 빈 목록
     */
    private record NoticeSchedule(@Nullable ApplicationFlow flow, List<ScheduleEntry> schedule) {
    }
}
