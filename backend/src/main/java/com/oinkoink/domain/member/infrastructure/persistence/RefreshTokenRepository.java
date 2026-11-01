package com.oinkoink.domain.member.infrastructure.persistence;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.oinkoink.domain.member.domain.entity.RefreshToken;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    /** 제시된 토큰의 해시로 저장 행을 찾는다. 재발급·로그아웃에서 유효성·소유 회원을 확인한다 */
    Optional<RefreshToken> findByTokenHash(String tokenHash);

}
