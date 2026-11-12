package com.oinkoink.domain.member.profile.infrastructure.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.infrastructure.file.ColumnCatalogFileReader;
import com.oinkoink.domain.member.profile.infrastructure.file.QuestionCatalogFileReader;

/**
 * 프로필 항목 명단과 추가 질문 정의를 등록한다. 서버가 켜질 때 카탈로그 파일을 한 번 읽고, 파일이 맞지 않으면 시작에 실패한다.
 */
@Configuration(proxyBeanMethods = false)
public class ProfileCatalogConfig {

    @Bean
    ProfileCatalog profileCatalog() {
        return ColumnCatalogFileReader.readProfileCatalog();
    }

    @Bean
    QuestionCatalog questionCatalog() {
        return QuestionCatalogFileReader.readQuestionCatalog();
    }
}
