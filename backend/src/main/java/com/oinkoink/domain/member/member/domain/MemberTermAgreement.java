package com.oinkoink.domain.member.member.domain;

import java.time.OffsetDateTime;

import org.hibernate.annotations.Generated;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 회원의 약관 동의 내역({@code housing.member_term_agreement}, -167). 약관 항목의 한 버전에 대한 결정을 한 행에 저장한다.
 *
 * <p>버전은 결정 당시 서버의 현재 버전이다. 약관이 개정되어도 이전 행을 고치지 않고 새 버전의 행을 더한다.
 */
@Entity
@Table(schema = "housing", name = "member_term_agreement")
public class MemberTermAgreement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long memberTermAgreementId;

    private Long memberId;

    @Enumerated(EnumType.STRING)
    @Column(name = "term_code")
    private TermType termType;

    private String termVersion;

    private boolean agreed;

    private OffsetDateTime decidedAt;

    /** DB 기본값(clock_timestamp())으로 채운다. 저장 직후 DB에서 다시 읽는다 */
    @SuppressWarnings("unused")
    @Generated
    @Column(insertable = false, updatable = false)
    private OffsetDateTime createdAt;

    protected MemberTermAgreement() {
    }

    private MemberTermAgreement(Long memberId, TermType termType, boolean agreed, OffsetDateTime decidedAt) {
        this.memberId = memberId;
        this.termType = termType;
        this.termVersion = termType.getCurrentVersion();
        this.agreed = agreed;
        this.decidedAt = decidedAt;
    }

    /** 약관 항목의 현재 버전에 동의한 내역 */
    public static MemberTermAgreement agree(Long memberId, TermType termType, OffsetDateTime agreedAt) {
        return new MemberTermAgreement(memberId, termType, true, agreedAt);
    }

    public Long getMemberTermAgreementId() {
        return memberTermAgreementId;
    }

    public Long getMemberId() {
        return memberId;
    }

    public TermType getTermType() {
        return termType;
    }

    public String getTermVersion() {
        return termVersion;
    }

    public boolean isAgreed() {
        return agreed;
    }

    public OffsetDateTime getDecidedAt() {
        return decidedAt;
    }

    @SuppressWarnings("unused")
    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

}
