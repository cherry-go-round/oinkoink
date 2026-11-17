package com.oinkoink.domain.member.session.domain;

import java.time.OffsetDateTime;
import java.util.UUID;

import org.hibernate.annotations.Generated;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Refresh 토큰({@code housing.refresh_token}, -166). 기기마다 한 행이며 토큰 원문이 아닌 SHA-256 해시를 저장한다.
 *
 * <p>로그아웃은 {@link #revoke(OffsetDateTime)}로 폐기하고, 재발급은 이전 행을 폐기한 뒤 새 행을 만든다(회전).
 * 유효 여부는 폐기되지 않았고 아직 만료되지 않았는지로 판단한다.
 */
@Entity
@Table(schema = "housing", name = "refresh_token")
public class RefreshToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long refreshTokenId;

    private Long memberId;

    private String tokenHash;

    private UUID sessionId;

    @Column(name = "device_id")
    private String deviceId;

    private OffsetDateTime expiresAt;

    private OffsetDateTime revokedAt;

    /** DB 기본값(clock_timestamp())으로 채운다. 저장 직후 DB에서 다시 읽는다 */
    @SuppressWarnings("unused")
    @Generated
    @Column(insertable = false, updatable = false)
    private OffsetDateTime createdAt;

    protected RefreshToken() {
    }

    public RefreshToken(Long memberId, String tokenHash, String deviceId, OffsetDateTime expiresAt) {
        this(memberId, tokenHash, deviceId, expiresAt, UUID.randomUUID());
    }

    public RefreshToken(Long memberId, String tokenHash, String deviceId, OffsetDateTime expiresAt, UUID sessionId) {
        this.memberId = memberId;
        this.tokenHash = tokenHash;
        this.deviceId = deviceId;
        this.expiresAt = expiresAt;
        this.sessionId = sessionId;
    }

    /** 폐기되지 않았고 기준 시각에 아직 만료되지 않았는지 */
    public boolean isActive(OffsetDateTime at) {
        return revokedAt == null && expiresAt.isAfter(at);
    }

    /** 토큰을 폐기한다. 이미 폐기된 토큰이면 최초 폐기 시각을 유지한다 */
    public void revoke(OffsetDateTime at) {
        if (revokedAt == null) {
            this.revokedAt = at;
        }
    }

    public Long getRefreshTokenId() {
        return refreshTokenId;
    }

    public Long getMemberId() {
        return memberId;
    }

    public UUID getSessionId() {
        return sessionId;
    }

    @SuppressWarnings("unused")
    public String getTokenHash() {
        return tokenHash;
    }

    public String getDeviceId() {
        return deviceId;
    }

    public OffsetDateTime getExpiresAt() {
        return expiresAt;
    }

    public OffsetDateTime getRevokedAt() {
        return revokedAt;
    }

    @SuppressWarnings("unused")
    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

}
