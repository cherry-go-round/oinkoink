package com.oinkoink.domain.housingapplication.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse.Like;
import com.oinkoink.domain.housingapplication.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.domain.CurrentHouses.House;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 공고별 찜(F1~F3, -534)을 실제 DB로 본다. 샘플 공고 N-SH428(단지형, 공고 버전 900002 차수 0)에서 디에이치 아너힐즈 49형은
 * 신혼부부, 강동리엔파크 11단지 29S형은 고령자 신청 구분 배정이 있다. 강동리엔파크 11단지 29형은 임대조건 행만 있고 배정이 없다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class HouseLikeIntegrationTest {
    private static final String NOTICE = "N-SH428";
    private static final String GANGDONG = "RU-SH428-gangdong-11";
    private static final String HONOR_HILLS = "RU-SH428-dh-honorhills";
    private static final String ELDERLY = "AT-SH428-elderly-general";
    private static final String NEWLYWED = "AT-SH428-newlywed-general";

    @Autowired
    private HouseLikeService service;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private MockMvc mvc;

    private long member;

    private long otherMember;

    @BeforeEach
    void createMembers() {
        member = createMember();
        otherMember = createMember();
    }

    @Test
    void likingTheSameHouseTwiceKeepsOneLikeWithCardValues() {
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null);

        assertThat(service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null).likeCount()).isEqualTo(1);
        HouseLikesResponse response = service.findLikes(member, NOTICE, null);
        assertThat(response.likeCount()).isEqualTo(1);
        Like like = response.likes().getFirst();
        assertThat(like.recruitUnitId()).isEqualTo(GANGDONG);
        assertThat(like.houseType()).isEqualTo("29S");
        assertThat(like.name()).isEqualTo("강동리엔파크 11단지");
        assertThat(like.regionLabel()).contains("강동구");
        assertThat(like.rent()).isEqualTo(new HouseLikesResponse.Rent(89_680_000L, 359_000L));
        assertThat(like.rentConditional()).isFalse();
        assertThat(like.saved()).isFalse();
        assertThat(like.likedAt().getOffset()).isEqualTo(ZoneOffset.ofHours(9));
    }

    @Test
    void likesAreVisibleOnlyToTheirOwner() {
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null);

        assertThat(service.findLikes(otherMember, NOTICE, null).likes()).isEmpty();
        assertThat(service.unlikeHouse(otherMember, NOTICE, new House(GANGDONG, "29S"), null).likeCount()).isZero();
        assertThat(service.findLikes(member, NOTICE, null).likeCount()).isEqualTo(1);
    }

    @Test
    void houseWithoutAllocationOrUnknownNoticeIsRejected() {
        assertThatThrownBy(() -> service.likeHouse(member, NOTICE, new House(GANGDONG, "29"), null))
            .isInstanceOf(HouseNotFoundException.class);
        assertThatThrownBy(() -> service.likeHouse(member, NOTICE, new House("RU-NONE", "29S"), null))
            .isInstanceOf(HouseNotFoundException.class);
        assertThatThrownBy(() -> service.findLikes(member, "N-NONE", null))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }

    @Test
    void trackIdLimitsWhichLikesAreShownAndLikeable() {
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), ELDERLY);
        service.likeHouse(member, NOTICE, new House(HONOR_HILLS, "49"), NEWLYWED);

        assertThat(service.findLikes(member, NOTICE, null).likeCount()).isEqualTo(2);
        assertThat(service.findLikes(member, NOTICE, ELDERLY).likes())
            .extracting(Like::houseType).containsExactly("29S");
        assertThat(service.findLikes(member, NOTICE, NEWLYWED).likes())
            .extracting(Like::houseType).containsExactly("49");
        assertThatThrownBy(() -> service.likeHouse(member, NOTICE, new House(HONOR_HILLS, "49"), ELDERLY))
            .isInstanceOf(HouseNotFoundException.class);
    }

    @Test
    void unlikingTwiceIsHarmlessAndAlsoRemovesTheSavedMark() {
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null);
        service.likeHouse(member, NOTICE, new House(HONOR_HILLS, "49"), null);
        jdbc.sql("update housing.notice_house_like set saved_at = clock_timestamp() where member_id = :member "
                + "and house_type = '49'")
            .param("member", member).update();
        assertThat(service.findLikes(member, NOTICE, null).likes())
            .extracting(Like::saved).containsExactly(false, true);

        assertThat(service.unlikeHouse(member, NOTICE, new House(HONOR_HILLS, "49"), null).likeCount()).isEqualTo(1);
        assertThat(service.unlikeHouse(member, NOTICE, new House(HONOR_HILLS, "49"), null).likeCount()).isEqualTo(1);
        assertThat(countSaved()).isZero();
    }

    @Test
    @Sql({"/notice/sample-notices.sql", "/housingapplication/house-like-reextract.sql"})
    void reextractedNoticeShowsLikesByNaturalKeyAndHidesVanishedOnes() {
        jdbc.sql("""
                insert into housing.notice_house_like (member_id, notice_id, recruit_unit_natural_key, house_type)
                select :member, notice_id, key, type
                from housing.notice, (values ('강동리엔파크 11단지|강동구', '29S'), ('디에이치 아너힐즈|강남구', '49')) v(key, type)
                where service_notice_id = :notice
                """)
            .param("member", member).param("notice", NOTICE).update();

        HouseLikesResponse response = service.findLikes(member, NOTICE, null);

        assertThat(response.likes()).extracting(Like::recruitUnitId).containsExactly(GANGDONG + "-r1");
        assertThat(response.likeCount()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from housing.notice_house_like where member_id = :member")
            .param("member", member).query(Long.class).single()).isEqualTo(2);
    }

    @Test
    void endpointsNeedLogin() throws Exception {
        mvc.perform(get("/api/me/notices/N-SH428/house-likes")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/me/notices/N-SH428/house-likes/" + GANGDONG + "/29S"))
            .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/me/notices/N-SH428/house-likes/" + GANGDONG + "/29S"))
            .andExpect(status().isUnauthorized());
    }

    private long createMember() {
        return jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, 'v1', clock_timestamp()) returning member_id
                """)
            .param("subject", "house-like-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    private long countSaved() {
        return jdbc.sql("""
                select count(*) from housing.notice_house_like where member_id = :member and saved_at is not null
                """)
            .param("member", member).query(Long.class).single();
    }
}
