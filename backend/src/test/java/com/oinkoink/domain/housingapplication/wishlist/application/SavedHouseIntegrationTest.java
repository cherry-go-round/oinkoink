package com.oinkoink.domain.housingapplication.wishlist.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

import javax.sql.DataSource;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.HousingApplicationRecordService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.MyApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.NoticeRecordCountQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.Answers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.FieldAnswer;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Like;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.NextSchedule;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHousesResponse;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.wishlist.domain.HouseNotLikedException;
import com.oinkoink.domain.housingapplication.wishlist.infrastructure.HouseLikeRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 저장한 주택(F4~F6)과 신청 기록으로 옮겨 적기(B10 → B2·B3 {@code house}, -535)를 실제 DB로 본다. 샘플 공고 N-SH428(공고 버전
 * 900002 차수 0)의 강동리엔파크 11단지 29S형·디에이치 아너힐즈 49형을 쓴다. N-SH428의 공통 접수 일정은 9/9~9/11이라 F6 시계는
 * 9/1로 둔다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class SavedHouseIntegrationTest {
    private static final String NOTICE = "N-SH428";
    private static final String GANGDONG = "RU-SH428-gangdong-11";
    private static final String HONOR_HILLS = "RU-SH428-dh-honorhills";
    private static final House GANGDONG_29S = new House(GANGDONG, "29S");
    private static final House HONOR_HILLS_49 = new House(HONOR_HILLS, "49");
    private static final FieldAnswer NOT_PROVIDED = new FieldAnswer(RecordAnswerState.NOT_PROVIDED, null, null);

    @Autowired
    private HouseLikeService likeService;

    @Autowired
    private HousingApplicationRecordService recordService;

    @Autowired
    private MyApplicationService myApplicationService;

    @Autowired
    private NoticeQueryRepository noticeQueryRepository;

    @Autowired
    private HouseLikeQueryRepository houseLikeQueryRepository;

    @Autowired
    private HouseLikeRepository houseLikeRepository;

    @Autowired
    private CurrentHousesService currentHousesService;

    @Autowired
    private NoticeRecordCountQueryRepository recordCountQueryRepository;

    @Autowired
    private LinkedNoticeService linkedNoticeService;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private MockMvc mvc;

    private SavedHouseService service;

    private long member;

    private long otherMember;

    @BeforeEach
    void setUp() {
        service = new SavedHouseService(
            noticeQueryRepository,
            houseLikeQueryRepository,
            houseLikeRepository,
            currentHousesService,
            recordCountQueryRepository,
            linkedNoticeService,
            TestClocks.fixedAt(Instant.parse("2026-09-01T00:00:00Z")));
        member = createMember();
        otherMember = createMember();
    }

    @Test
    void savedHouseIsMarkedOnLikesAndListedWithApplySchedule() {
        likeBoth(member);

        assertThat(service.saveHouse(member, NOTICE, GANGDONG_29S).recruitUnitId()).isEqualTo(GANGDONG);

        assertThat(likeService.findLikes(member, NOTICE, null).likes())
            .extracting(Like::houseType, Like::saved).containsExactly(tuple("29S", true), tuple("49", false));
        SavedHousesResponse saved = service.findSavedHouses(member);
        assertThat(saved.asOf().getOffset()).isEqualTo(ZoneOffset.ofHours(9));
        SavedHousesResponse.Item item = saved.items().getFirst();
        assertThat(saved.items()).hasSize(1);
        assertThat(item.noticeId()).isEqualTo(NOTICE);
        assertThat(item.agency()).isEqualTo("SH");
        assertThat(item.noticeTitle()).isNotBlank();
        assertThat(item.recruitUnitId()).isEqualTo(GANGDONG);
        assertThat(item.houseType()).isEqualTo("29S");
        assertThat(item.savedAt().getOffset()).isEqualTo(ZoneOffset.ofHours(9));
        assertThat(item.nextSchedule()).as("공통 접수 일정의 끝 날짜").isNotNull()
            .extracting(NextSchedule::event, NextSchedule::point, NextSchedule::date)
            .containsExactly("APPLY", "END", LocalDate.of(2026, 9, 11));
    }

    @Test
    void savingAnotherHouseMovesTheMarkAndSavingAgainKeepsIt() {
        likeBoth(member);
        service.saveHouse(member, NOTICE, GANGDONG_29S);
        OffsetDateTime firstSavedAt = savedAt(member, "29S");

        service.saveHouse(member, NOTICE, GANGDONG_29S);
        assertThat(savedAt(member, "29S")).as("같은 주택을 다시 저장하면 그대로").isEqualTo(firstSavedAt);

        service.saveHouse(member, NOTICE, HONOR_HILLS_49);
        assertThat(countSaved(member)).isEqualTo(1);
        assertThat(service.findSavedHouses(member).items())
            .extracting(SavedHousesResponse.Item::recruitUnitId).containsExactly(HONOR_HILLS);
    }

    @Test
    void clearingKeepsLikesAndUnlikingAlsoClears() {
        likeBoth(member);
        service.saveHouse(member, NOTICE, GANGDONG_29S);

        service.clearSavedHouse(member, NOTICE);
        service.clearSavedHouse(member, NOTICE);

        assertThat(likeService.findLikes(member, NOTICE, null).likes()).hasSize(2).noneMatch(Like::saved);
        assertThat(service.findSavedHouses(member).items()).isEmpty();

        service.saveHouse(member, NOTICE, GANGDONG_29S);
        likeService.unlikeHouse(member, NOTICE, GANGDONG_29S, null);
        assertThat(service.findSavedHouses(member).items()).isEmpty();
    }

    @Test
    void onlyLikedHouseOfExistingNoticeCanBeSaved() {
        likeService.likeHouse(member, NOTICE, GANGDONG_29S, null);

        assertThatThrownBy(() -> service.saveHouse(member, NOTICE, HONOR_HILLS_49))
            .isInstanceOf(HouseNotLikedException.class);
        assertThatThrownBy(() -> service.saveHouse(member, NOTICE, new House("RU-NONE", "29S")))
            .isInstanceOf(HouseNotFoundException.class);
        assertThatThrownBy(() -> service.saveHouse(member, "N-NONE", GANGDONG_29S))
            .isInstanceOf(NoticeDetailNotFoundException.class);
        assertThatThrownBy(() -> service.clearSavedHouse(member, "N-NONE"))
            .isInstanceOf(NoticeDetailNotFoundException.class);
        assertThatThrownBy(() -> service.saveHouse(otherMember, NOTICE, GANGDONG_29S))
            .as("다른 회원의 찜으로는 저장할 수 없다")
            .isInstanceOf(HouseNotLikedException.class);
        assertThat(countSaved(member)).isZero();
    }

    @Test
    void savedHousesAreVisibleOnlyToTheirOwner() {
        likeBoth(member);
        service.saveHouse(member, NOTICE, GANGDONG_29S);

        service.clearSavedHouse(otherMember, NOTICE);

        assertThat(service.findSavedHouses(otherMember).items()).isEmpty();
        assertThat(service.findSavedHouses(member).items()).hasSize(1);
    }

    @Test
    void recordCreatedAfterSavingKeepsTheHouseAndLeavesTheSavedList() {
        likeBoth(member);
        service.saveHouse(member, NOTICE, GANGDONG_29S);

        String applicationId = createRecord(member);

        assertThat(jdbc.sql("""
                select actual_target_json::text from housing.housing_application_record
                where housing_application_record_id = :id
                """).param("id", Long.parseLong(applicationId)).query(String.class).single())
            .contains("\"recruit_unit_natural_key\": \"강동리엔파크 11단지|강동구\"").contains("\"house_type\": \"29S\"");
        assertThat(service.findSavedHouses(member).items()).as("신청 기록이 생긴 공고는 F6에서 빠진다").isEmpty();
        assertThat(listedHouse(member)).isEqualTo(new MyApplicationListResponse.House(GANGDONG, "29S"));
        assertThat(myApplicationService.getApplication(member, applicationId).house())
            .isEqualTo(new MyApplicationListResponse.House(GANGDONG, "29S"));

        service.saveHouse(member, NOTICE, HONOR_HILLS_49);
        assertThat(listedHouse(member)).as("등록 뒤 다시 골라도 기록의 주택은 그대로")
            .isEqualTo(new MyApplicationListResponse.House(GANGDONG, "29S"));
        assertThat(service.findSavedHouses(member).items()).isEmpty();
    }

    @Test
    void recordCreatedBeforeSavingHasNoHouseAndHidesTheSavedCard() {
        likeBoth(member);
        String applicationId = createRecord(member);

        service.saveHouse(member, NOTICE, GANGDONG_29S);

        assertThat(listedHouse(member)).isNull();
        assertThat(myApplicationService.getApplication(member, applicationId).house()).isNull();
        assertThat(service.findSavedHouses(member).items()).isEmpty();
    }

    @Test
    void reextractedNoticeShowsSavedHouseByNaturalKeyAndHidesVanishedOne() {
        likeBoth(member);
        service.saveHouse(member, NOTICE, GANGDONG_29S);
        createRecord(member);
        likeBoth(otherMember);
        service.saveHouse(otherMember, NOTICE, HONOR_HILLS_49);

        new ResourceDatabasePopulator(new ClassPathResource("housingapplication/house-like-reextract.sql"))
            .execute(dataSource);

        assertThat(listedHouse(member)).as("기록의 주택도 새 차수 id로 보인다")
            .isEqualTo(new MyApplicationListResponse.House(GANGDONG + "-r1", "29S"));
        assertThat(service.findSavedHouses(otherMember).items()).as("구가 바뀐 단지는 빠진다").isEmpty();
        assertThat(countSaved(otherMember)).as("저장 행은 지우지 않는다").isEqualTo(1);

        OffsetDateTime savedAt = savedAt(member, "29S");
        service.saveHouse(member, NOTICE, new House(GANGDONG + "-r1", "29S"));
        assertThat(savedAt(member, "29S")).as("새 id로 보내도 같은 저장한 주택").isEqualTo(savedAt);
    }

    @Test
    void endpointsNeedLogin() throws Exception {
        mvc.perform(put("/api/me/notices/N-SH428/saved-house/" + GANGDONG + "/29S"))
            .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/me/notices/N-SH428/saved-house")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me/saved-houses")).andExpect(status().isUnauthorized());
    }

    private void likeBoth(long memberId) {
        likeService.likeHouse(memberId, NOTICE, GANGDONG_29S, null);
        likeService.likeHouse(memberId, NOTICE, HONOR_HILLS_49, null);
    }

    private String createRecord(long memberId) {
        return recordService.createLinked(memberId, new LinkedApplicationServiceRequest(NOTICE,
            new Answers(NOT_PROVIDED, NOT_PROVIDED, NOT_PROVIDED), ApplicationStatus.SUBMITTED, null)).applicationId();
    }

    private MyApplicationListResponse.@Nullable House listedHouse(long memberId) {
        return myApplicationService.findApplications(memberId, null, NOTICE).items().getFirst().house();
    }

    private long createMember() {
        return jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, 'v1', clock_timestamp()) returning member_id
                """)
            .param("subject", "saved-house-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    private OffsetDateTime savedAt(long memberId, String houseType) {
        return jdbc.sql("""
                select saved_at from housing.notice_house_like where member_id = :member and house_type = :type
                """)
            .param("member", memberId).param("type", houseType).query(OffsetDateTime.class).single();
    }

    private long countSaved(long memberId) {
        return jdbc.sql("""
                select count(*) from housing.notice_house_like where member_id = :member and saved_at is not null
                """)
            .param("member", memberId).query(Long.class).single();
    }
}
