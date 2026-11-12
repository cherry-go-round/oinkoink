package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Field;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.InputMode;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.PriorityCategoryOption;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.SuggestedBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Track;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackService;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 신청 기록 입력 정보 B9(-241)를 샘플 추출 JSON 3건의 실제 적재 결과(notice/sample-notices.sql)로 본다.
 * 제주 청년매입은 호별형, SH428 행복주택은 단지형, 청년 전세임대는 물색형이다. 판정용 개발 프로필이 없는 회원이라
 * 판정 추천은 나오지 않는다(판정 추천 분기는 {@link HousingApplicationFormRulesTest}).
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class HousingApplicationFormServiceTest {

    private static final Field HIDDEN = new Field(InputMode.HIDDEN, null, null);
    private static final Field SELECT = new Field(InputMode.SELECT, null, null);

    @Autowired
    private HousingApplicationFormService service;

    @Autowired
    private MyTrackService myTrackService;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void unitFrameWithOneTrackAsksOnlyPriorityCategory() {
        HousingApplicationFormResponse form = service.getHousingApplicationForm(createMember(), "N-M08");

        assertThat(form.notice().noticeId()).isEqualTo("N-M08");
        assertThat(form.notice().agency()).isEqualTo("LH");
        assertThat(form.notice().noticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(form.notice().title()).isNotBlank();
        assertThat(form.statusFlow()).isEqualTo("STANDARD");
        assertThat(form.tracks()).containsExactly(new Track("AT-M08-youth-general", "YOUTH", "GENERAL"));
        assertThat(form.fields().applicantType()).isEqualTo(HIDDEN);
        assertThat(form.fields().supplyClass()).isEqualTo(HIDDEN);
        assertThat(form.fields().priorityCategory()).isEqualTo(SELECT);
        // 1순위 규칙 셋(수급자·한부모·차상위)은 공고 기재 순서, 그다음 2·3순위
        assertThat(form.priorityCategoryOptions())
            .extracting(PriorityCategoryOption::conditionId)
            .containsExactly("R-M08-05", "R-M08-06", "R-M08-07", "R-M08-09", "R-M08-10");
        assertThat(form.priorityCategoryOptions())
            .extracting(PriorityCategoryOption::itemCode)
            .containsExactly("WELFARE_BASIC", "WELFARE_SINGLE_PARENT", "WELFARE_NEAR_POVERTY", "INCOME_ASSET",
                "INCOME_ASSET");
        PriorityCategoryOption first = form.priorityCategoryOptions().getFirst();
        assertThat(first.optionId()).isEqualTo("AT-M08-youth-general:R-M08-05");
        assertThat(first.rank()).isEqualTo(1);
        assertThat(first.sourceLabel()).startsWith("생계·의료·주거급여 수급자 가구");
    }

    @Test
    void complexFrameAsksAllFieldsAndOnlyTracksWithRankRulesHaveOptions() {
        HousingApplicationFormResponse form = service.getHousingApplicationForm(createMember(), "N-SH428");

        assertThat(form.statusFlow()).isEqualTo("STANDARD");
        assertThat(form.tracks()).hasSize(10);
        assertThat(form.fields().applicantType()).isEqualTo(SELECT);
        assertThat(form.fields().supplyClass()).isEqualTo(SELECT);
        assertThat(form.fields().priorityCategory()).isEqualTo(SELECT);
        assertThat(form.priorityCategoryOptions())
            .extracting(PriorityCategoryOption::optionId)
            .containsExactly(
                "AT-SH428-university-general:R-SH428-07",
                "AT-SH428-university-general:R-SH428-08",
                "AT-SH428-university-general:R-SH428-09",
                "AT-SH428-youth-general:R-SH428-17",
                "AT-SH428-youth-general:R-SH428-18",
                "AT-SH428-youth-general:R-SH428-19");
        assertThat(form.priorityCategoryOptions())
            .extracting(PriorityCategoryOption::itemCode)
            .containsOnly("RESIDENCE");
    }

    @Test
    void myTrackPrefillsApplicantTypeAndSupplyClass() {
        long memberId = createMember();
        myTrackService.updateMyTrack(memberId, "N-SH428", "AT-SH428-youth-priority");

        HousingApplicationFormResponse form = service.getHousingApplicationForm(memberId, "N-SH428");

        assertThat(form.fields().applicantType())
            .isEqualTo(new Field(InputMode.PREFILLED, "YOUTH", SuggestedBasis.MY_TRACK));
        assertThat(form.fields().supplyClass())
            .isEqualTo(new Field(InputMode.PREFILLED, "PRIORITY", SuggestedBasis.MY_TRACK));
        assertThat(form.fields().priorityCategory()).isEqualTo(SELECT);
    }

    @Test
    void searchFrameIsHousingSearch() {
        HousingApplicationFormResponse form = service.getHousingApplicationForm(createMember(), "N-YJ26");

        assertThat(form.statusFlow()).isEqualTo("HOUSING_SEARCH");
        assertThat(form.tracks()).extracting(Track::trackId).containsExactly("AT-YJ26-youth-rank1");
        assertThat(form.fields().applicantType()).isEqualTo(HIDDEN);
        assertThat(form.fields().supplyClass()).isEqualTo(HIDDEN);
        assertThat(form.fields().priorityCategory()).isEqualTo(SELECT);
        assertThat(form.priorityCategoryOptions())
            .extracting(PriorityCategoryOption::conditionId)
            .containsExactly("R-YJ26-05", "R-YJ26-06", "R-YJ26-07");
    }

    @Test
    void unknownNoticeIsNotFound() {
        assertThatThrownBy(() -> service.getHousingApplicationForm(createMember(), "N-NONE"))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }

    /** 판정용 개발 프로필이 없는 회원. A1은 NOT_EVALUATED라 판정 추천이 없다. */
    private long createMember() {
        jdbcClient.sql("""
                insert into housing.member (kakao_subject, input_version, sensitive_consent_version,
                    sensitive_consented_at)
                values ('b9-tester', 1, 'test-v1', timestamptz '2026-11-04 09:00:00+09')
                """)
            .update();
        return jdbcClient.sql("select member_id from housing.member where kakao_subject = 'b9-tester'")
            .query(Long.class)
            .single();
    }
}
