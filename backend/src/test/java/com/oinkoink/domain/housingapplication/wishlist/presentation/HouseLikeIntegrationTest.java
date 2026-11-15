package com.oinkoink.domain.housingapplication.wishlist.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import org.jspecify.annotations.Nullable;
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

import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.wishlist.application.HouseLikeService;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Complex;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Like;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.NearbySummary;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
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
        assertThat(like.complex()).as("기관 단지 목록이 없는 공고").isNull();
    }

    @Test
    void likesCarryTheComplexLinkedByNameWithNearbySummary() {
        insertComplex(0, "디에이치 아너힐즈", null);
        insertComplex(1, "강동리엔파크 11단지", """
            {"radius_m":1000,"categories":[
              {"code":"SW8","label":"지하철역","count":2,"places":[
                {"name":"상일동역 5호선","distance_m":420,"latitude":37.556,"longitude":127.166},
                {"name":"고덕역 5호선","distance_m":910,"latitude":37.555,"longitude":127.154}]},
              {"code":"HP8","label":"병원","count":0,"places":[]},
              {"code":"BUS","label":"버스 정류장","radius_m":500,"count":4,"places":[
                {"name":"강동리엔파크11단지","distance_m":35,"latitude":37.557,"longitude":127.167}]}]}
            """);
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null);
        service.likeHouse(member, NOTICE, new House(HONOR_HILLS, "49"), null);

        List<Like> likes = service.findLikes(member, NOTICE, null).likes();

        Complex gangdong = likes.getFirst().complex();
        assertThat(gangdong).isNotNull();
        assertThat(gangdong.name()).isEqualTo("강동리엔파크 11단지");
        assertThat(gangdong.latitude()).isEqualTo(37.557);
        assertThat(gangdong.nearby()).extracting(NearbySummary::code).containsExactly("SW8", "HP8", "BUS");
        assertThat(gangdong.nearby().get(0))
            .isEqualTo(new NearbySummary("SW8", "지하철역", 1000, 2, "상일동역 5호선", 420));
        assertThat(gangdong.nearby().get(1)).isEqualTo(new NearbySummary("HP8", "병원", 1000, 0, null, null));
        assertThat(gangdong.nearby().get(2).radiusM()).isEqualTo(500);
        assertThat(gangdong.photo()).as("단지가 여럿이면 사진을 고르지 않는다").isNull();
        Complex honorHills = likes.get(1).complex();
        assertThat(honorHills).isNotNull();
        assertThat(honorHills.name()).isEqualTo("디에이치 아너힐즈");
        assertThat(honorHills.nearby()).as("주변 시설을 구하지 않은 단지").isEmpty();
    }

    /**
     * SH 공고는 SH주택정보 단지가 기관 단지로 들어온다(-507). 「강동리엔파크 11단지」·「14단지」처럼 숫자만 다른 단지도 이름 그대로
     * 잇는다(-636).
     */
    @Test
    void complexesDifferingOnlyInNumberAreLinkedByFullName() {
        insertComplex(0, "강동리엔파크 14단지", null);
        insertComplex(1, "강동리엔파크 11단지", null);
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null);

        Complex complex = service.findLikes(member, NOTICE, null).likes().getFirst().complex();

        assertThat(complex).isNotNull();
        assertThat(complex.name()).isEqualTo("강동리엔파크 11단지");
    }

    @Test
    void singleComplexNoticeShowsItsOverviewPhotoFirst() {
        insertComplex(0, "강동리엔파크 11단지", null);
        jdbc.sql("""
                insert into housing.notice_document (notice_version_id, document_kind, file_format, source_url,
                    s3_key, processing_status, source_document_id, payload_json)
                values
                    (900002, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/b', 'raw/bird.jpg', 'COLLECTED', 'DOC-bird',
                     '{"source_category_label":"단지조감도"}'),
                    (900002, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/v', 'raw/view.jpg', 'COLLECTED', 'DOC-view',
                     '{"source_category_label":"전경사진"}')
                """)
            .update();
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null);

        Complex complex = service.findLikes(member, NOTICE, null).likes().getFirst().complex();

        assertThat(complex).isNotNull();
        assertThat(complex.photo()).isNotNull();
        assertThat(complex.photo().fileId()).isEqualTo("DOC-view");
        assertThat(complex.photo().label()).isEqualTo("전경사진");
    }

    /**
     * 주택형 글자가 달라도(배정 「29S」 ↔ 임대조건 「29S (고령자)」) AI가 저장한 주택형 키가 같으면 그 행 금액이다(-799).
     */
    @Test
    void cardRentFollowsSavedHouseTypeKeyWhenTextDiffers() {
        insertComplex(0, "강동리엔파크 11단지", null);
        jdbc.sql("SET LOCAL session_replication_role = replica").update();
        jdbc.sql("""
                update housing.rental_terms set payload_json = payload_json || '{"house_type":"29S (고령자)"}'
                where source_rent_condition_id = 'RC-SH428-04'
                """)
            .update();
        jdbc.sql("""
                insert into housing.recruitment_unit_complex_link (recruit_unit_id, notice_complex_id, match_method,
                    complex_name)
                select 900003, notice_complex_id, 'FULL_NAME', name from housing.notice_complex
                where notice_version_id = 900002
                """)
            .update();
        jdbc.sql("""
                insert into housing.house_type_complex_link (supply_allocation_id, rent_condition_id,
                    notice_complex_id, house_type_key, match_method)
                select a.supply_allocation_id, null, c.notice_complex_id, '29S', 'SAME_TEXT'
                from housing.supply_allocation a, housing.notice_complex c
                where a.recruit_unit_id = 900003 and c.notice_version_id = 900002
                union all
                select null, 900006, c.notice_complex_id, '29S', 'SAME_TEXT'
                from housing.notice_complex c where c.notice_version_id = 900002
                """)
            .update();
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29S"), null);

        Like like = service.findLikes(member, NOTICE, null).likes().getFirst();

        assertThat(like.rent()).isEqualTo(new HouseLikesResponse.Rent(89_680_000L, 359_000L));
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
    void noticeWithoutAllocationsCanLikeRentHouses() {
        jdbc.sql("SET LOCAL session_replication_role = replica").update();
        jdbc.sql("DELETE FROM housing.supply_allocation WHERE notice_version_id ="
                + " (SELECT current_notice_version_id FROM housing.notice WHERE service_notice_id = ?)")
            .param(NOTICE)
            .update();

        // 배정이 없는 공고는 임대조건의 (모집단위, 주택형)이 주택이다(-685). 「29」는 배정에는 없고 임대조건에만 있다
        service.likeHouse(member, NOTICE, new House(GANGDONG, "29"), "AT-SH428-youth-general");

        assertThat(service.findLikes(member, NOTICE, "AT-SH428-youth-general").likes())
            .extracting(Like::houseType).containsExactly("29");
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

    /** N-SH428(공고 버전 900002)에 기관 단지 한 곳을 넣는다. 주변 시설 JSON이 없으면 좌표·주변 시설 없이 넣는다 */
    private void insertComplex(int order, String name, @Nullable String nearbyJson) {
        jdbc.sql("""
                insert into housing.notice_complex (notice_version_id, complex_order, name, source_address,
                    latitude, longitude, locate_status, nearby_json)
                values (900002, :order, :name, '서울특별시', :latitude, :longitude, :status, cast(:nearby as jsonb))
                """)
            .param("order", order)
            .param("name", name)
            .param("latitude", nearbyJson == null ? null : 37.557)
            .param("longitude", nearbyJson == null ? null : 127.167)
            .param("status", nearbyJson == null ? "NOT_FOUND" : "LOCATED")
            .param("nearby", nearbyJson == null ? "{}" : nearbyJson)
            .update();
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
