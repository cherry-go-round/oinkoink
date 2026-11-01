package com.oinkoink.domain.member.domain.entity;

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
 * <p>이 티켓(-166)은 로그인에 필요한 조회만 매핑한다. 가입·동의·프로필 저장은 -167·-168에서 컬럼을 추가한다.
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

    @Column(name = "profile_completed_at")
    private OffsetDateTime profileCompletedAt;

    protected Member() {
    }

    public Long getMemberId() {
        return memberId;
    }

    public String getKakaoSubject() {
        return kakaoSubject;
    }

    /** 온보딩(프로필 등록) 완료 여부. 완료 시각이 있으면 완료다 */
    public boolean isOnboardingCompleted() {
        return profileCompletedAt != null;
    }
}
