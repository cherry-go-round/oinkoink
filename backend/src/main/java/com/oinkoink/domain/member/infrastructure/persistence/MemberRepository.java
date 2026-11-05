package com.oinkoink.domain.member.infrastructure.persistence;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.oinkoink.domain.member.domain.entity.Member;

public interface MemberRepository extends JpaRepository<Member, Long> {

    /** 카카오 회원 번호로 계정을 찾는다. 없으면 가입이 필요한 신규 사용자다 */
    Optional<Member> findByKakaoSubject(String kakaoSubject);

    /** 아이디·비밀번호 로그인의 아이디로 계정을 찾는다. 아이디가 있는 계정은 시연용 테스트 계정뿐이다 */
    Optional<Member> findByLoginId(String loginId);

    /** 아이디가 이미 쓰이고 있는지 확인한다(중복확인·가입, -470) */
    boolean existsByLoginId(String loginId);

}
