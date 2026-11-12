package com.oinkoink.domain.member.member.application;

import java.util.Comparator;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.member.application.dto.response.TermAgreementResponse;
import com.oinkoink.domain.member.member.domain.MemberTermAgreement;
import com.oinkoink.domain.member.member.domain.TermType;
import com.oinkoink.domain.member.member.infrastructure.MemberTermAgreementRepository;

/**
 * 회원의 약관 동의 내역 조회(11-1 "처리방침·동의 내역").
 */
@Service
public class TermAgreementService {

    // 가입 화면과 같은 약관 순서로, 같은 약관은 먼저 결정한 버전부터 보여 준다
    private static final Comparator<MemberTermAgreement> DISPLAY_ORDER =
        Comparator.comparing(MemberTermAgreement::getTermType)
            .thenComparing(MemberTermAgreement::getDecidedAt);

    private final MemberTermAgreementRepository termAgreementRepository;

    public TermAgreementService(MemberTermAgreementRepository termAgreementRepository) {
        this.termAgreementRepository = termAgreementRepository;
    }

    /** 회원의 약관 동의 내역. 내역이 없으면 빈 목록이다 */
    @Transactional(readOnly = true)
    public List<TermAgreementResponse> findTermAgreements(Long memberId) {
        return termAgreementRepository.findByMemberId(memberId).stream()
            .sorted(DISPLAY_ORDER)
            .map(TermAgreementService::toResponse)
            .toList();
    }

    private static TermAgreementResponse toResponse(MemberTermAgreement agreement) {
        TermType term = agreement.getTermType();
        return new TermAgreementResponse(term.getId(), term.getTitle(), term.isRequired(),
            agreement.getTermVersion(), agreement.isAgreed(), agreement.getDecidedAt());
    }
}
