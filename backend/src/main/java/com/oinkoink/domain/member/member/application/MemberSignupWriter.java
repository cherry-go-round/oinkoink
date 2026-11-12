package com.oinkoink.domain.member.member.application;

import java.time.OffsetDateTime;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.member.domain.Member;
import com.oinkoink.domain.member.member.domain.MemberTermAgreement;
import com.oinkoink.domain.member.member.domain.TermType;
import com.oinkoink.domain.member.member.infrastructure.MemberRepository;
import com.oinkoink.domain.member.member.infrastructure.MemberTermAgreementRepository;

/**
 * 가입한 회원과 약관 동의 내역을 한 트랜잭션에 저장한다.
 *
 * <p>{@code AuthService}와 다른 빈으로 둔 이유: 같은 카카오 계정의 동시 가입으로 회원 UNIQUE 제약이 깨지면
 * 이 트랜잭션만 롤백되고, 호출자는 새 트랜잭션에서 먼저 저장된 회원을 다시 조회할 수 있다.
 */
@Component
public class MemberSignupWriter {

    private final MemberRepository memberRepository;
    private final MemberTermAgreementRepository termAgreementRepository;

    public MemberSignupWriter(MemberRepository memberRepository,
        MemberTermAgreementRepository termAgreementRepository) {
        this.memberRepository = memberRepository;
        this.termAgreementRepository = termAgreementRepository;
    }

    /**
     * 회원을 만들고 동의한 약관마다 현재 버전의 동의 내역을 남긴다. 민감정보 동의는 회원 행에도 같은 버전·시각으로 남긴다.
     *
     * @throws org.springframework.dao.DataIntegrityViolationException 같은 카카오 계정의 회원이 이미 있다
     */
    @Transactional
    public Member createMember(String kakaoSubject, Set<TermType> agreedTerms, OffsetDateTime agreedAt) {
        Member member = memberRepository.save(
            new Member(kakaoSubject, TermType.SENSITIVE.getCurrentVersion(), agreedAt));
        agreedTerms.forEach(term ->
            termAgreementRepository.save(MemberTermAgreement.agree(member.getMemberId(), term, agreedAt)));
        return member;
    }

    /**
     * 아이디·비밀번호로 가입한 회원을 만들고 동의한 약관마다 현재 버전의 동의 내역을 남긴다(-470).
     * 민감정보 동의는 회원 행에도 같은 버전·시각으로 남긴다.
     *
     * @throws org.springframework.dao.DataIntegrityViolationException 같은 아이디나 합성 식별자의 회원이 이미 있다
     */
    @Transactional
    public Member createCredentialMember(String kakaoSubject, String loginId, String passwordHash,
        Set<TermType> agreedTerms, OffsetDateTime agreedAt) {
        Member member = memberRepository.save(Member.withCredentials(
            kakaoSubject, loginId, passwordHash, TermType.SENSITIVE.getCurrentVersion(), agreedAt));
        agreedTerms.forEach(term ->
            termAgreementRepository.save(MemberTermAgreement.agree(member.getMemberId(), term, agreedAt)));
        return member;
    }
}
