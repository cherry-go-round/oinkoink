package com.oinkoink.domain.member.infrastructure.persistence;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.oinkoink.domain.member.domain.entity.MemberTermAgreement;

public interface MemberTermAgreementRepository extends JpaRepository<MemberTermAgreement, Long> {

    /** 회원의 약관 동의 내역 전체. 동의 내역 화면(11-1)에서 보여 준다 */
    List<MemberTermAgreement> findByMemberId(Long memberId);

}
