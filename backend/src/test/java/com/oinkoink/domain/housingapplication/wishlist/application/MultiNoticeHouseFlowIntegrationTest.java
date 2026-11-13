package com.oinkoink.domain.housingapplication.wishlist.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.HousingApplicationRecordService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.MyApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.NoticeRecordCountQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.Answers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.FieldAnswer;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.ManualApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Complex;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Like;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.NearbySummary;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.NextSchedule;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHousesResponse.Item;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.wishlist.infrastructure.HouseLikeRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 찜(F1~F3)·저장한 주택(F4~F6)·신청 관리 카드의 주택(B10 → B2·B3 {@code house})을 공고 여러 개로 본다(-536). 공고 하나로 본
 * {@code HouseLikeIntegrationTest}·{@link SavedHouseIntegrationTest}가 볼 수 없는 것들이다: 저장이 공고마다 따로인지, 공급 틀이
 * 달라도(호별형 N-M08·단지형 N-SH428·물색형 N-YJ26·단지형 LH 픽스처 N-LH-S12) 같은 흐름이 도는지, 정정·재추출·분석 전 새 버전·
 * 신청 구분별 접수 일정에서 카드가 맞는지.
 *
 * <p>F6 시계는 9/1이다. 이때 N-SH428(공통 접수 9/9~9/11)·N-M08(10/14~10/15)·N-LH-S12(11/10~11/12) 모두 접수 전이다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class MultiNoticeHouseFlowIntegrationTest {
    private static final String HAPPY = "N-SH428";
    private static final House GANGDONG_29S = new House("RU-SH428-gangdong-11", "29S");
    private static final House HONOR_HILLS_49 = new House("RU-SH428-dh-honorhills", "49");
    private static final String PURCHASE = "N-M08";
    private static final House JEJU = new House("RU-M08-jeju-si", "전체(주택내역 참조)");
    private static final String JEONSE = "N-YJ26";
    private static final String LH_COMPLEX = "N-LH-S12";
    private static final House S12_26A = new House("RU-LH-S12-B04-1", "26A");
    private static final House S12_36A = new House("RU-LH-S12-B04-1", "36A");
    private static final String S12_YOUTH = "AT-LH-S12-youth-general";
    private static final String S12_NEWLYWED = "AT-LH-S12-newlywed-general";
    private static final String S12_OTHER = "AT-LH-S12-other-general";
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

    private SavedHouseService savedHouseService;

    private long member;

    @BeforeEach
    void setUp() {
        savedHouseService = new SavedHouseService(
            noticeQueryRepository,
            houseLikeQueryRepository,
            houseLikeRepository,
            currentHousesService,
            recordCountQueryRepository,
            linkedNoticeService,
            TestClocks.fixedAt(Instant.parse("2026-09-01T00:00:00Z")));
        member = createMember();
    }

    @Test
    void savedHousesOfTwoNoticesAreListedOnePerNoticeInTheOrderTheyWereLastSaved() {
        likeAndSave(HAPPY, GANGDONG_29S);
        likeAndSave(PURCHASE, JEJU);
        assertThat(savedItems()).extracting(Item::noticeId, Item::recruitUnitId, Item::houseType)
            .containsExactly(tuple(HAPPY, GANGDONG_29S.recruitUnitId(), "29S"), tuple(PURCHASE, JEJU.recruitUnitId(),
                JEJU.houseType()));

        likeService.likeHouse(member, HAPPY, HONOR_HILLS_49, null);
        savedHouseService.saveHouse(member, HAPPY, HONOR_HILLS_49);

        assertThat(savedItems()).as("다시 고른 공고는 저장 시각이 새로 찍혀 뒤로 간다")
            .extracting(Item::noticeId, Item::houseType).containsExactly(tuple(PURCHASE, JEJU.houseType()),
                tuple(HAPPY, "49"));
    }

    @Test
    void choosingAgainClearingOrUnlikingInOneNoticeKeepsTheOtherNoticeSaved() {
        likeAndSave(PURCHASE, JEJU);
        OffsetDateTime purchaseSavedAt = savedAt(PURCHASE);
        likeAndSave(HAPPY, GANGDONG_29S);
        likeService.likeHouse(member, HAPPY, HONOR_HILLS_49, null);

        savedHouseService.saveHouse(member, HAPPY, HONOR_HILLS_49);
        assertThat(savedAt(PURCHASE)).as("다시 고르기(F4)").isEqualTo(purchaseSavedAt);

        savedHouseService.clearSavedHouse(member, HAPPY);
        assertThat(savedItems()).as("저장 취소(F5)").extracting(Item::noticeId).containsExactly(PURCHASE);

        savedHouseService.saveHouse(member, HAPPY, GANGDONG_29S);
        likeService.unlikeHouse(member, HAPPY, GANGDONG_29S, null);
        assertThat(savedItems()).as("찜 풀기(F3)").extracting(Item::noticeId).containsExactly(PURCHASE);
        assertThat(savedAt(PURCHASE)).isEqualTo(purchaseSavedAt);
        assertThat(likeService.findLikes(member, PURCHASE, null).likes()).extracting(Like::saved).containsExactly(true);
    }

    @Test
    void recordOnOneNoticeHidesOnlyItsSavedCardAndEveryRecordShowsItsOwnHouse() {
        likeAndSave(HAPPY, GANGDONG_29S);
        likeAndSave(PURCHASE, JEJU);

        String happyRecord = createRecord(HAPPY, null);
        assertThat(savedItems()).extracting(Item::noticeId).containsExactly(PURCHASE);

        String purchaseRecord = createRecord(PURCHASE, TerminationReason.NOT_SELECTED);
        assertThat(savedItems()).as("종료 기록이 생긴 공고도 빠진다").isEmpty();
        assertThat(myApplicationService.findApplications(member, null, null).items())
            .extracting(MyApplicationListResponse.Item::noticeId, MyApplicationListResponse.Item::house)
            .containsExactlyInAnyOrder(
                tuple(HAPPY, new MyApplicationListResponse.House(GANGDONG_29S.recruitUnitId(), "29S")),
                tuple(PURCHASE, new MyApplicationListResponse.House(JEJU.recruitUnitId(), JEJU.houseType())));
        assertThat(myApplicationService.getApplication(member, happyRecord).house())
            .isEqualTo(new MyApplicationListResponse.House(GANGDONG_29S.recruitUnitId(), "29S"));
        assertThat(myApplicationService.getApplication(member, purchaseRecord).house())
            .isEqualTo(new MyApplicationListResponse.House(JEJU.recruitUnitId(), JEJU.houseType()));
    }

    @Test
    void manualRecordHasNoHouse() {
        likeAndSave(HAPPY, GANGDONG_29S);

        String manualRecord = recordService.createManual(member, new ManualApplicationServiceRequest("직접 적은 공고",
            ApplicationStatus.SUBMITTED, null, null, null)).applicationId();

        MyApplicationListResponse.Item item = myApplicationService.findApplications(member, null, null).items()
            .getFirst();
        assertThat(item.applicationId()).isEqualTo(manualRecord);
        assertThat(item.house()).isNull();
        assertThat(myApplicationService.getApplication(member, manualRecord).house()).isNull();
        assertThat(savedItems()).as("공고에 이어지지 않은 기록은 저장한 주택을 가리지 않는다")
            .extracting(Item::noticeId).containsExactly(HAPPY);
    }

    @Test
    void purchaseNoticeWithOneHouseGroupGoesThroughTheWholeFlow() {
        assertThat(likeService.likeHouse(member, PURCHASE, JEJU, null).likeCount()).isEqualTo(1);

        Like like = likeService.findLikes(member, PURCHASE, null).likes().getFirst();
        assertThat(like.name()).isEqualTo("제주시");
        assertThat(like.houseType()).isEqualTo("전체(주택내역 참조)");
        assertThat(like.regionLabel()).contains("제주시");
        assertThat(like.complex()).as("매입임대는 기관 단지 목록이 없다").isNull();

        savedHouseService.saveHouse(member, PURCHASE, JEJU);
        Item saved = savedItems().getFirst();
        assertThat(saved.agency()).isEqualTo("LH");
        assertThat(saved.nextSchedule()).isNotNull()
            .extracting(NextSchedule::event, NextSchedule::point, NextSchedule::date)
            .containsExactly("APPLY", "END", LocalDate.of(2026, 10, 15));

        String record = createRecord(PURCHASE, null);
        assertThat(savedItems()).isEmpty();
        assertThat(myApplicationService.getApplication(member, record).house())
            .isEqualTo(new MyApplicationListResponse.House(JEJU.recruitUnitId(), JEJU.houseType()));
        assertThat(actualTargetJson(record)).contains("\"recruit_unit_natural_key\": \"제주시|제주시\"");
    }

    @Test
    @Sql({"/notice/sample-notices.sql", "/housingapplication/house-like-lh-complex.sql"})
    void lhComplexNoticeGoesThroughTheWholeFlowWithItsAgencyComplex() {
        likeService.likeHouse(member, LH_COMPLEX, S12_26A, null);
        likeService.likeHouse(member, LH_COMPLEX, S12_36A, S12_NEWLYWED);

        HouseLikesResponse likes = likeService.findLikes(member, LH_COMPLEX, null);
        assertThat(likes.likes()).extracting(Like::name, Like::houseType)
            .containsExactly(tuple("B04-1", "26A"), tuple("B04-1", "36A"));
        assertThat(likes.likes()).allSatisfy(like -> assertThat(like.regionLabel()).contains("과천시"));
        assertThat(likes.likes().get(1).rent()).as("임대조건이 모집단위가 아니라 공고 단위로 붙어도 주택형으로 고른다")
            .isEqualTo(new HouseLikesResponse.Rent(150_800_000L, 603_200L));
        Complex complex = likes.likes().getFirst().complex();
        assertThat(complex).as("이름이 블록 코드뿐이어도 단지가 하나면 그 단지").isNotNull();
        assertThat(complex.name()).isEqualTo("과천지식정보타운 S12블록 행복주택");
        assertThat(complex.latitude()).isNotNull();
        assertThat(complex.nearby()).extracting(NearbySummary::code, NearbySummary::count)
            .containsExactly(tuple("SW8", 0), tuple("BUS", 6));
        assertThat(likeService.findLikes(member, LH_COMPLEX, S12_NEWLYWED).likes())
            .as("신혼부부 배정은 36A에만 있다").extracting(Like::houseType).containsExactly("36A");

        savedHouseService.saveHouse(member, LH_COMPLEX, S12_36A);
        Item saved = savedItems().getFirst();
        assertThat(saved.agency()).isEqualTo("LH");
        assertThat(saved.corrected()).isFalse();
        assertThat(saved.nextSchedule()).isNotNull().extracting(NextSchedule::event, NextSchedule::date)
            .containsExactly("APPLY", LocalDate.of(2026, 11, 12));

        String record = createRecord(LH_COMPLEX, null);
        assertThat(actualTargetJson(record)).contains("\"recruit_unit_natural_key\": \"B04-1|-\"")
            .contains("\"house_type\": \"36A\"");
        assertThat(myApplicationService.getApplication(member, record).house())
            .isEqualTo(new MyApplicationListResponse.House(S12_36A.recruitUnitId(), "36A"));
    }

    /**
     * 과천 26A는 청년 소득 유무 두 줄(신청 구분 없음)과 주거급여수급자 신청 구분에 붙은 「전체」 줄이 있다. 그 「전체」는 주거급여수급자
     * 안에서만 전체라, 신청 구분으로 거르지 않은 카드에서 회원의 금액으로 고르면 안 된다(개발 서버에서 찾은 F1 버그, -536).
     */
    @Test
    @Sql({"/notice/sample-notices.sql", "/housingapplication/house-like-lh-complex.sql"})
    void rentRowOfAnotherTrackIsNotChosenAsTheMembersRent() {
        likeService.likeHouse(member, LH_COMPLEX, S12_26A, null);

        Like unfiltered = likeService.findLikes(member, LH_COMPLEX, null).likes().getFirst();
        assertThat(unfiltered.rent()).as("주거급여수급자 「전체」 줄만 해당한다고 보면 안 된다").isNull();
        assertThat(unfiltered.rentConditional()).isTrue();
        assertThat(unfiltered.rentRange()).isEqualTo(rentRange(82_500_000L, 99_000_000L, 330_000L, 396_000L));
        assertThat(likeService.findLikes(member, LH_COMPLEX, S12_YOUTH).likes().getFirst().rentRange())
            .as("청년으로 거르면 청년 줄만 남는다").isEqualTo(rentRange(93_500_000L, 99_000_000L, 374_000L, 396_000L));
        assertThat(likeService.findLikes(member, LH_COMPLEX, S12_OTHER).likes().getFirst().rent())
            .as("주거급여수급자로 거르면 그 「전체」 줄이 회원의 금액이다")
            .isEqualTo(new HouseLikesResponse.Rent(82_500_000L, 330_000L));
    }

    @Test
    @Sql({"/notice/sample-notices.sql", "/housingapplication/house-like-lh-complex.sql"})
    void reextractedLhComplexNoticeShowsLikesSavedHouseAndRecordHouseUnderNewIds() {
        likeService.likeHouse(member, LH_COMPLEX, S12_26A, null);
        likeAndSave(LH_COMPLEX, S12_36A);
        long otherMember = createMember();
        likeService.likeHouse(otherMember, LH_COMPLEX, S12_26A, null);
        savedHouseService.saveHouse(otherMember, LH_COMPLEX, S12_26A);
        String otherRecord = createRecord(otherMember, LH_COMPLEX, null);

        new ResourceDatabasePopulator(new ClassPathResource("housingapplication/house-like-lh-complex-reextract.sql"))
            .execute(dataSource);

        String reextracted = S12_36A.recruitUnitId() + "-r1";
        assertThat(likeService.findLikes(member, LH_COMPLEX, null).likes())
            .extracting(Like::recruitUnitId, Like::houseType, Like::saved)
            .containsExactly(tuple(reextracted, "26A", false), tuple(reextracted, "36A", true));
        assertThat(savedItems()).extracting(Item::recruitUnitId, Item::houseType)
            .containsExactly(tuple(reextracted, "36A"));
        assertThat(myApplicationService.getApplication(otherMember, otherRecord).house())
            .isEqualTo(new MyApplicationListResponse.House(reextracted, "26A"));
    }

    @Test
    void searchFrameNoticeHasNoHouseToLikeOrSave() {
        House region = new House("RU-YJ26-capital", "전체");

        assertThat(likeService.findLikes(member, JEONSE, null).likes()).isEmpty();
        assertThatThrownBy(() -> likeService.likeHouse(member, JEONSE, region, null))
            .isInstanceOf(HouseNotFoundException.class);
        assertThatThrownBy(() -> savedHouseService.saveHouse(member, JEONSE, region))
            .isInstanceOf(HouseNotFoundException.class);
    }

    @Test
    void correctedNoticeIsMarkedOnTheSavedCardAndTheRecordCard() {
        likeAndSave(HAPPY, GANGDONG_29S);
        likeAndSave(PURCHASE, JEJU);
        jdbc.sql("""
                update housing.notice_version set payload_json = payload_json || '{"is_revision": true}'
                where notice_version_id = 900001
                """).update();

        assertThat(savedItems()).extracting(Item::noticeId, Item::corrected)
            .containsExactly(tuple(HAPPY, false), tuple(PURCHASE, true));

        createRecord(PURCHASE, null);
        assertThat(myApplicationService.findApplications(member, null, PURCHASE).items().getFirst().corrected())
            .isTrue();
    }

    @Test
    void newVersionNotAnalyzedYetHasNoHouseAndHidesTheSavedCardButKeepsTheRows() {
        likeAndSave(PURCHASE, JEJU);
        long newVersion = jdbc.sql("""
                insert into housing.notice_version (notice_id, version_no, previous_version_id, source_notice_id,
                    notice_date, notice_date_certainty, schema_version, source_notice_version_id, collect_status,
                    post_status, payload_json)
                select notice_id, 2, notice_version_id, source_notice_id, notice_date, notice_date_certainty,
                    schema_version, 'NV-M08-2', collect_status, post_status, payload_json
                from housing.notice_version where notice_version_id = 900001
                returning notice_version_id
                """).query(Long.class).single();
        jdbc.sql("update housing.notice set current_notice_version_id = :version where notice_id = 900001")
            .param("version", newVersion).update();

        assertThat(likeService.findLikes(member, PURCHASE, null).likes()).isEmpty();
        assertThatThrownBy(() -> savedHouseService.saveHouse(member, PURCHASE, JEJU))
            .isInstanceOf(HouseNotFoundException.class);
        assertThat(savedItems()).isEmpty();
        assertThat(jdbc.sql("""
                select count(*) from housing.notice_house_like where member_id = :member and saved_at is not null
                """).param("member", member).query(Long.class).single())
            .as("분석이 끝나 주택이 다시 나오면 저장도 다시 보이도록 행은 지우지 않는다").isEqualTo(1);
    }

    @Test
    @Sql({"/notice/sample-notices.sql", "/housingapplication/saved-house-track-apply.sql"})
    void noticeWithOnlyTrackApplySchedulesShowsTheEarliestOnTheSavedCard() {
        likeAndSave(HAPPY, GANGDONG_29S);

        assertThat(savedItems().getFirst().nextSchedule()).isNotNull()
            .extracting(NextSchedule::event, NextSchedule::point, NextSchedule::date, NextSchedule::sourceLabel)
            .containsExactly("APPLY", "END", LocalDate.of(2026, 9, 13), "고령자 일반공급 청약");
    }

    private static HouseLikesResponse.RentRange rentRange(long minDeposit, long maxDeposit, long minMonthly,
        long maxMonthly) {
        return new HouseLikesResponse.RentRange(new HouseLikesResponse.Range(minDeposit, maxDeposit),
            new HouseLikesResponse.Range(minMonthly, maxMonthly));
    }

    private void likeAndSave(String noticeId, House house) {
        likeService.likeHouse(member, noticeId, house, null);
        savedHouseService.saveHouse(member, noticeId, house);
    }

    private List<Item> savedItems() {
        return savedHouseService.findSavedHouses(member).items();
    }

    private String createRecord(String noticeId, @Nullable TerminationReason terminationReason) {
        return createRecord(member, noticeId, terminationReason);
    }

    private String createRecord(long memberId, String noticeId, @Nullable TerminationReason terminationReason) {
        return recordService.createLinked(memberId, new LinkedApplicationServiceRequest(noticeId,
            new Answers(NOT_PROVIDED, NOT_PROVIDED, NOT_PROVIDED), ApplicationStatus.SUBMITTED, terminationReason))
            .applicationId();
    }

    private String actualTargetJson(String applicationId) {
        return jdbc.sql("""
                select actual_target_json::text from housing.housing_application_record
                where housing_application_record_id = :id
                """).param("id", Long.parseLong(applicationId)).query(String.class).single();
    }

    private OffsetDateTime savedAt(String noticeId) {
        return jdbc.sql("""
                select l.saved_at from housing.notice_house_like l join housing.notice n on n.notice_id = l.notice_id
                where l.member_id = :member and n.service_notice_id = :notice and l.saved_at is not null
                """)
            .param("member", member).param("notice", noticeId).query(OffsetDateTime.class).single();
    }

    private long createMember() {
        return jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, 'v1', clock_timestamp()) returning member_id
                """)
            .param("subject", "multi-notice-house-" + UUID.randomUUID())
            .query(Long.class).single();
    }
}
