package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationNoticeSearchResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationNoticeSearchResponse.Item;
import com.oinkoink.domain.notice.search.application.ApplicationNoticeSearchQueryRepository;
import com.oinkoink.domain.notice.search.application.ApplicationNoticeSearchQueryRepository.Row;
import com.oinkoink.domain.notice.search.application.NoticePageAssembler;

/**
 * 07-3 ① 신청 기록용 공고 검색(B8 -406). 공고 모듈의 검색 계약으로 공고를 찾은 뒤 그 페이지 공고에 회원이 남긴 기록 수를
 * 붙인다.
 */
@Service
@Transactional(readOnly = true)
public class ApplicationNoticeSearchService {
    private final ApplicationNoticeSearchQueryRepository noticeSearchQueryRepository;
    private final NoticeRecordCountQueryRepository recordCountQueryRepository;

    public ApplicationNoticeSearchService(ApplicationNoticeSearchQueryRepository noticeSearchQueryRepository,
        NoticeRecordCountQueryRepository recordCountQueryRepository) {
        this.noticeSearchQueryRepository = noticeSearchQueryRepository;
        this.recordCountQueryRepository = recordCountQueryRepository;
    }

    /**
     * @param keyword 비어 있지 않은 검색어. 앞뒤 공백은 여기서 지운다
     */
    public ApplicationNoticeSearchResponse findNotices(long memberId, String keyword, int page, int size) {
        var result = noticeSearchQueryRepository.findNotices(keyword.strip(), page, size);
        Map<Long, Integer> recordCounts = recordCountQueryRepository.countByNoticeIds(memberId,
            result.rows().stream().map(Row::noticeId).toList());
        List<Item> items = result.rows().stream()
            .map(row -> toItem(row, recordCounts.getOrDefault(row.noticeId(), 0)))
            .toList();
        boolean hasNext = (long) (page + 1) * size < result.totalCount();
        return new ApplicationNoticeSearchResponse(page, size, hasNext, result.totalCount(), items);
    }

    private static Item toItem(Row row, int recordedCount) {
        return new Item(
            row.serviceNoticeId(),
            row.title().replaceFirst("^\\s*\\[정정공고]\\s*", "").strip(),
            row.agency(),
            NoticePageAssembler.summarizeRegions(row.regions(), row.nationwide()),
            row.noticeDate(),
            row.canceled(),
            recordedCount);
    }
}
