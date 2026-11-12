package com.oinkoink.domain.notice.detail.application;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.dto.response.JeonseEstimateResponse;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.detail.domain.JeonseEstimateCalculator;
import com.oinkoink.domain.notice.detail.domain.JeonseEstimateCalculator.Input;
import com.oinkoink.domain.notice.detail.domain.JeonseTable;

/** 현재 공고의 추출 데이터만 읽는다. 개인 판정이나 입력 저장은 하지 않는다. */
@Service
@Transactional(readOnly = true)
public class JeonseEstimateService {

    private final NoticeQueryRepository noticeQueryRepository;

    public JeonseEstimateService(NoticeQueryRepository noticeQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
    }

    public JeonseEstimateResponse getEstimate(String noticeId, String trackId, String regionClass,
        int householdSize, long jeonseAmount) {
        NoticeQueryRepository.NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        Integer revision = version.ruleRevision();
        if (revision == null || !"SEARCH".equals(version.supplyFrame())) {
            return JeonseEstimateResponse.missing();
        }
        String trackKey = noticeQueryRepository.findJeonseTrackKey(version.noticeVersionId(), revision, trackId)
            .orElse(null);
        if (trackKey == null) {
            return JeonseEstimateResponse.missing();
        }
        String path = "|" + trackKey;
        List<JeonseTable> tables = noticeQueryRepository.findJeonseTables(version.noticeVersionId(), revision).stream()
            .filter(table -> table.naturalKey().startsWith(table.kind() + path + "|")
                || table.naturalKey().equals(table.kind() + path)).toList();
        List<NoticeQueryRepository.RentCondition> rows = noticeQueryRepository.findJeonseRentConditions(
                version.noticeVersionId(), revision, regionClass).stream()
            .filter(row -> "SUPPORT_LIMIT".equals(row.amounts().rentStructure()))
            .filter(row -> "PRESENT".equals(row.amounts().valueStatus()))
            .filter(row -> "ALL".equals(row.appliesIfKey()))
            .filter(row -> row.attachment().trackId() == null || trackId.equals(row.attachment().trackId()))
            .toList();
        if (rows.size() != 1) {
            return JeonseEstimateResponse.missing();
        }
        NoticeQueryRepository.RentCondition row = rows.getFirst();
        Long deposit = row.amounts().deposit();
        String basis = row.amountBasisNote();
        if (deposit == null || basis == null) {
            return JeonseEstimateResponse.missing();
        }
        try {
            JeonseEstimateCalculator.Result result = JeonseEstimateCalculator.calculate(
                new Input(trackId, regionClass, householdSize, jeonseAmount), deposit, basis, tables);
            // 임대조건과 기준표가 같은 근거를 참조해도 한 번만 센다.
            int evidence = noticeQueryRepository.countJeonseEvidence(version.noticeVersionId(), revision,
                row.rentConditionId(), tables.stream().flatMap(table -> table.evidenceIds().stream()).toList());
            return new JeonseEstimateResponse("AVAILABLE", result.supportLimit(), result.supportAmount(),
                result.selfPayment(), result.interestRate(), result.monthlyRent(), result.rounding(), evidence);
        } catch (IllegalArgumentException | ArithmeticException exception) {
            return JeonseEstimateResponse.missing();
        }
    }
}
