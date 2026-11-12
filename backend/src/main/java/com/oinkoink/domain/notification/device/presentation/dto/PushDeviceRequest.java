package com.oinkoink.domain.notification.device.presentation.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record PushDeviceRequest(
    @NotBlank @Size(max = 512) @Pattern(regexp = "^(ExponentPushToken|ExpoPushToken)\\[[A-Za-z0-9_-]+]$")
    String pushToken,
    @NotBlank @Pattern(regexp = "ANDROID|IOS") String platform,
    @NotBlank String refreshToken
) {
    @Override
    public String toString() {
        return "PushDeviceRequest[redacted]";
    }
}
