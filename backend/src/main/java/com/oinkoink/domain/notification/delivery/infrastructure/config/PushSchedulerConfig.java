package com.oinkoink.domain.notification.delivery.infrastructure.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "oinkoink.push", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableScheduling
public class PushSchedulerConfig {
}
