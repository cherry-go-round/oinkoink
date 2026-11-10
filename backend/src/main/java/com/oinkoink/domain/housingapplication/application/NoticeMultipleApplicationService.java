package com.oinkoink.domain.housingapplication.application;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;

/** 공고 상세 중복신청 안내(B14). 대조는 188 공통 규칙이고 여기서는 대상 기록을 정한다. */
@Service
@Transactional(readOnly = true)
public class NoticeMultipleApplicationService {
    private final NoticeQueryRepository noticeQueryRepository;
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final MultipleApplicationReviewService reviews;
    private final MultipleApplicationNoticeAssembler assembler;

    public NoticeMultipleApplicationService(NoticeQueryRepository noticeQueryRepository,
        ApplicationRecordQueryRepository recordQueryRepository,
        MultipleApplicationReviewService reviews, MultipleApplicationNoticeAssembler assembler) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.recordQueryRepository = recordQueryRepository;
        this.reviews = reviews;
        this.assembler = assembler;
    }

    /**
     * 대조 오류는 그대로 전달한다. 빈 목록은 제한 없음으로 읽힐 수 있어 실패를 대신하지 않는다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public MultipleApplicationNoticeResponse findNotices(long memberId, String noticeId) {
        if (noticeQueryRepository.findCurrentVersion(noticeId).isEmpty()) {
            throw new NoticeDetailNotFoundException(noticeId);
        }
        Set<Long> ids = recordQueryRepository.findActiveSummaries(memberId).stream()
            .map(RecordSummary::id).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return new MultipleApplicationNoticeResponse(0, List.of());
        }
        return assembler.toResponse(reviews.findForNotice(memberId, ids, noticeId));
    }
}
