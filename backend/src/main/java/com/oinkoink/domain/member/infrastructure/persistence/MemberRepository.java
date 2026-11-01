package com.oinkoink.domain.member.infrastructure.persistence;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.oinkoink.domain.member.domain.entity.Member;

public interface MemberRepository extends JpaRepository<Member, Long> {

    /** 카카오 회원 번호로 계정을 찾는다. 없으면 가입이 필요한 신규 사용자다 */
    Optional<Member> findByKakaoSubject(String kakaoSubject);

}
