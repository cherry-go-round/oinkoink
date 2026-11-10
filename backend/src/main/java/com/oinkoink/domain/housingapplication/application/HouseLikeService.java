package com.oinkoink.domain.housingapplication.application;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.HouseLikeQueryRepository.StoredLike;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikeCountResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse.Like;
import com.oinkoink.domain.housingapplication.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.domain.CurrentHouses;
import com.oinkoink.domain.housingapplication.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule.Applies;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule.RentChoice;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule.RentRow;
import com.oinkoink.domain.housingapplication.domain.LikedHouse;
import com.oinkoink.domain.housingapplication.infrastructure.HouseLikeRepository;
import com.oinkoink.domain.notice.application.NoticeDetailService;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.dto.response.RecruitUnitsResponse.Unit;
import com.oinkoink.domain.notice.application.dto.response.RentConditionsResponse.Condition;
import com.oinkoink.domain.notice.application.dto.response.RentConditionsResponse.Row;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.global.util.TimeZones;

/**
 * 공고별 주택 찜 목록·찜하기·찜 풀기(명세 F1~F3, -534, ADR 0021).
 *
 * <p>찜은 모집단위 이름표 × 주택형으로 저장하고, 읽을 때 공고의 지금 버전·규칙 차수로 바꾼다({@link CurrentHouses}). 신청 구분을
 * 주면 그 신청 구분 배정이 있는 주택만 보인다. 카드의 이름·지역은 A15, 전용면적·금액은 A17 행에서 가져오고 금액은
 * {@link HouseRentRule}로 고른다. 찜 개수는 늘 보이는 찜의 수다.
 */
@Service
public class HouseLikeService {
    private static final String PRESENT = "PRESENT";

    private final NoticeQueryRepository noticeQuery;
    private final NoticeDetailService noticeDetail;
    private final HouseLikeQueryRepository likeQuery;
    private final HouseLikeRepository likeRepository;

    public HouseLikeService(NoticeQueryRepository noticeQuery, NoticeDetailService noticeDetail,
        HouseLikeQueryRepository likeQuery, HouseLikeRepository likeRepository) {
        this.noticeQuery = noticeQuery;
        this.noticeDetail = noticeDetail;
        this.likeQuery = likeQuery;
        this.likeRepository = likeRepository;
    }

    /**
     * F1. 지금 공고에 있는 찜을 카드 값과 함께 내린다.
     *
     * @param noticeId 공고 id(추출 계약 id)
     * @param trackId 신청 구분. 주면 그 신청 구분 배정이 있는 찜만, 금액도 그 신청 구분 행에서 고른다
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    @Transactional(readOnly = true)
    public HouseLikesResponse findLikes(long memberId, String noticeId, @Nullable String trackId) {
        NoticeVersion version = getCurrentVersion(noticeId);
        List<VisibleLike> visible = findVisibleLikes(memberId, version, trackId);
        if (visible.isEmpty()) {
            return new HouseLikesResponse(noticeId, trackId, 0, List.of());
        }
        Map<String, Unit> units = noticeDetail.getRecruitUnits(noticeId, trackId).units().stream()
            .collect(Collectors.toMap(Unit::recruitUnitId, Function.identity(), (first, second) -> first));
        Map<String, List<Row>> rowsByUnit = new HashMap<>();
        List<Like> likes = visible.stream()
            .map(like -> toLike(like, units.get(like.house().recruitUnitId()), rowsByUnit.computeIfAbsent(
                like.house().recruitUnitId(),
                unitId -> noticeDetail.getRentConditions(memberId, noticeId, unitId, trackId).rows())))
            .toList();
        return new HouseLikesResponse(noticeId, trackId, likes.size(), likes);
    }

    /**
     * F2. 같은 주택을 다시 찜해도 하나다.
     *
     * @param house 화면이 보낸 지금 차수의 주택(A15 모집단위 id × A17 주택형)
     * @throws NoticeDetailNotFoundException 없는 공고
     * @throws HouseNotFoundException 지금 차수에 그 주택이 없다(신청 구분을 주면 그 신청 구분 배정도 있어야 한다)
     */
    @Transactional
    public HouseLikeCountResponse likeHouse(long memberId, String noticeId, House house, @Nullable String trackId) {
        NoticeVersion version = getCurrentVersion(noticeId);
        LikedHouse likedHouse = getCurrentHouses(version, trackId).findLikedHouse(house)
            .orElseThrow(() -> new HouseNotFoundException(noticeId));
        likeRepository.saveLike(memberId, version.noticeId(), likedHouse);
        return new HouseLikeCountResponse(noticeId, trackId, countVisibleLikes(memberId, version, trackId));
    }

    /**
     * F3. 찜하지 않았거나 지금 공고에 없는 주택이면 아무것도 지우지 않고 개수만 답한다. 저장한 주택의 찜을 풀면 저장도 풀린다.
     * 다른 신청 구분으로 찜한 주택도 풀 수 있게 지울 주택은 신청 구분을 가리지 않고 찾는다.
     *
     * @param trackId 응답 개수를 셀 신청 구분
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    @Transactional
    public HouseLikeCountResponse unlikeHouse(long memberId, String noticeId, House house, @Nullable String trackId) {
        NoticeVersion version = getCurrentVersion(noticeId);
        getCurrentHouses(version, null).findLikedHouse(house)
            .ifPresent(likedHouse -> likeRepository.deleteLike(memberId, version.noticeId(), likedHouse));
        return new HouseLikeCountResponse(noticeId, trackId, countVisibleLikes(memberId, version, trackId));
    }

    /** F1 {@code likeCount}와 같은 기준의 찜 수 */
    private int countVisibleLikes(long memberId, NoticeVersion version, @Nullable String trackId) {
        return findVisibleLikes(memberId, version, trackId).size();
    }

    private List<VisibleLike> findVisibleLikes(long memberId, NoticeVersion version, @Nullable String trackId) {
        CurrentHouses houses = getCurrentHouses(version, trackId);
        return likeQuery.findLikes(memberId, version.noticeId()).stream()
            .flatMap(like -> houses.findHouse(like.likedHouse())
                .map(house -> new VisibleLike(house, like))
                .stream())
            .toList();
    }

    /**
     * 지금 차수의 모집단위 이름표와 공급 배정이 있는 주택. 공고 단위 배정(모집단위 없음, 물색형)은 찜할 주택이 아니라 뺀다.
     * 공개한 분석 결과가 없으면 주택이 하나도 없는 것으로 본다(부재 예외 없음).
     */
    private CurrentHouses getCurrentHouses(NoticeVersion version, @Nullable String trackId) {
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return CurrentHouses.none();
        }
        long versionId = version.noticeVersionId();
        Set<House> offered = noticeQuery.findAllocations(versionId, revision).stream()
            .filter(allocation -> allocation.recruitUnitId() != null)
            .filter(allocation -> trackId == null || trackId.equals(allocation.trackId()))
            .map(allocation -> new House(Objects.requireNonNull(allocation.recruitUnitId()), allocation.houseType()))
            .collect(Collectors.toSet());
        return new CurrentHouses(noticeQuery.findRecruitUnitKeys(versionId, revision), offered);
    }

    private NoticeVersion getCurrentVersion(String noticeId) {
        return noticeQuery.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
    }

    /**
     * 카드 한 장. 그 주택형 임대조건 행으로 금액을 고르고, 그 주택형 행이 없으면 모집단위·공고 단위 행(주택형 없음)을 쓴다.
     *
     * @param unit A15 모집단위. A15는 같은 신청 구분 배정이 있는 모집단위를 모두 내리므로 보이는 찜이면 있다. 두 조회 사이에 분석
     *     결과가 바뀌어 없으면 이름 대신 이름표를 보인다
     */
    private static Like toLike(VisibleLike like, @Nullable Unit unit, List<Row> unitRows) {
        String houseType = like.house().houseType();
        List<Row> rows = unitRows.stream().filter(row -> houseType.equals(row.houseType())).toList();
        if (rows.isEmpty()) {
            rows = unitRows.stream().filter(row -> row.houseType() == null).toList();
        }
        RentChoice choice = HouseRentRule.choose(rows.stream().map(HouseLikeService::toRentRow).toList());
        Double area = rows.stream().map(Row::exclusiveAreaM2).filter(Objects::nonNull).findFirst().orElse(null);
        StoredLike stored = like.stored();
        return new Like(
            like.house().recruitUnitId(),
            houseType,
            unit == null ? stored.likedHouse().naturalKey() : unit.name(),
            unit == null ? null : unit.regionLabel(),
            area,
            Optional.ofNullable(choice.rent())
                .map(rent -> new HouseLikesResponse.Rent(rent.deposit(), rent.monthlyRent()))
                .orElse(null),
            Optional.ofNullable(choice.range())
                .map(range -> new HouseLikesResponse.RentRange(toRange(range.deposit()), toRange(range.monthlyRent())))
                .orElse(null),
            choice.conditional(),
            stored.saved(),
            stored.likedAt().atZoneSameInstant(TimeZones.KST).toOffsetDateTime());
    }

    /** 적용 대상 조건이 없는 행은 모두에게 같은 행이라 해당한다(YES) */
    private static RentRow toRentRow(Row row) {
        Condition condition = row.condition();
        Applies applies = Applies.YES;
        if (condition != null) {
            applies = switch (Objects.requireNonNullElse(condition.appliesToMe(), "UNKNOWN")) {
                case "TRUE" -> Applies.YES;
                case "FALSE" -> Applies.NO;
                default -> Applies.UNKNOWN;
            };
        }
        return new RentRow(PRESENT.equals(row.valueStatus()), row.deposit(), row.monthlyRent(), applies);
    }

    private static HouseLikesResponse.@Nullable Range toRange(HouseRentRule.@Nullable Range range) {
        return range == null ? null : new HouseLikesResponse.Range(range.min(), range.max());
    }

    /** 지금 차수로 바꾼 찜 */
    private record VisibleLike(House house, StoredLike stored) {
    }
}
