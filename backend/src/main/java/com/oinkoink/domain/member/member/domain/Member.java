package com.oinkoink.domain.member.member.domain;

import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 회원({@code housing.member}, -228 DDL). 카카오 회원 번호로 식별한다.
 *
 * <p>로그인(-166)·가입(-167)에 필요한 컬럼만 매핑한다. 프로필은 별도 표({@code member_profile_*}, ADR 0009)에 있고,
 * 프로필·입력 버전·완료 시각은 {@code ProfileRepository}·{@code MemberInputVersionDao}·
 * {@code OnboardingCompletionDao}가 SQL로 쓴다(-281).
 * 온보딩 완료 여부는 {@code profile_completed_at}이 있는지로 판단한다(빈 프로필 구조는 완료가 아니다).
 */
@Entity
@Table(schema = "housing", name = "member")
public class Member {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long memberId;

    @Column(name = "kakao_subject")
    private String kakaoSubject;

    @Column(name = "sensitive_consent_version")
    private String sensitiveConsentVersion;

    @Column(name = "sensitive_consented_at")
    private OffsetDateTime sensitiveConsentedAt;

    /** 프로필 저장 시 DB에서 갱신하며 JPA가 조회할 때 채운다. */
    @SuppressWarnings("unused")
    @Column(name = "profile_completed_at")
    private OffsetDateTime profileCompletedAt;

    /** 아이디·비밀번호 로그인의 아이디(-399). 시연용 테스트 계정만 있고 카카오 회원은 null이다 */
    @Column(name = "login_id")
    private String loginId;

    /** 비밀번호 BCrypt 해시. {@link #loginId}와 함께 있거나 함께 없다 */
    @Column(name = "password_hash")
    private String passwordHash;

    protected Member() {
    }

    /**
     * 가입한 회원. 민감정보 수집 동의 없이는 회원을 만들 수 없어 동의한 버전과 시각을 함께 받는다.
     * 프로필은 미등록(온보딩 미완료)으로 시작한다.
     */
    public Member(String kakaoSubject, String sensitiveConsentVersion, OffsetDateTime sensitiveConsentedAt) {
        this.kakaoSubject = kakaoSubject;
        this.sensitiveConsentVersion = sensitiveConsentVersion;
        this.sensitiveConsentedAt = sensitiveConsentedAt;
    }

    /**
     * 아이디·비밀번호로 가입한 회원(-470). 카카오 회원 번호가 없어 합성 식별자({@code credential:<UUID>})를 받는다.
     * 아이디와 비밀번호 해시는 함께 설정한다(한쪽만 있으면 로그인할 수 없다). 프로필은 미등록으로 시작한다.
     */
    public static Member withCredentials(String kakaoSubject, String loginId, String passwordHash,
        String sensitiveConsentVersion, OffsetDateTime sensitiveConsentedAt) {
        Member member = new Member(kakaoSubject, sensitiveConsentVersion, sensitiveConsentedAt);
        member.loginId = loginId;
        member.passwordHash = passwordHash;
        return member;
    }

    public Long getMemberId() {
        return memberId;
    }

    public String getKakaoSubject() {
        return kakaoSubject;
    }

    @SuppressWarnings("unused")
    public String getSensitiveConsentVersion() {
        return sensitiveConsentVersion;
    }

    @SuppressWarnings("unused")
    public OffsetDateTime getSensitiveConsentedAt() {
        return sensitiveConsentedAt;
    }

    public String getLoginId() {
        return loginId;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    /** 온보딩(프로필 등록) 완료 여부. 완료 시각이 있으면 완료다 */
    public boolean isOnboardingCompleted() {
        return profileCompletedAt != null;
    }
}
