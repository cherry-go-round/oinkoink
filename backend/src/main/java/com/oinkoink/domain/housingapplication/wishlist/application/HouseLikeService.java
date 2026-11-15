package com.oinkoink.domain.housingapplication.wishlist.application;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.wishlist.application.HouseLikeQueryRepository.StoredLike;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikeCountResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Complex;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Like;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Photo;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.wishlist.domain.HouseRentRule;
import com.oinkoink.domain.housingapplication.wishlist.domain.HouseRentRule.Applies;
import com.oinkoink.domain.housingapplication.wishlist.domain.HouseRentRule.RentChoice;
import com.oinkoink.domain.housingapplication.wishlist.domain.HouseRentRule.RentRow;
import com.oinkoink.domain.housingapplication.wishlist.domain.LikedHouse;
import com.oinkoink.domain.housingapplication.wishlist.infrastructure.HouseLikeRepository;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.ComplexImage;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;
import com.oinkoink.domain.notice.detail.application.NoticeDetailService;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse.Unit;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Condition;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Row;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.detail.domain.ComplexMatchRule;
import com.oinkoink.domain.notice.detail.domain.ComplexPhotoRule;
import com.oinkoink.domain.notice.detail.domain.HouseTypeKeyRule;
import com.oinkoink.domain.notice.document.application.FileUrlSigner;
import com.oinkoink.domain.notice.document.application.FileUrlSigner.SignedUrl;
import com.oinkoink.global.util.TimeZones;

/**
 * 공고별 주택 찜 목록·찜하기·찜 풀기(명세 F1~F3, -534, ADR 0021).
 *
 * <p>찜은 모집단위 이름표 × 주택형으로 저장하고, 읽을 때 공고의 지금 버전·규칙 차수로 바꾼다({@link CurrentHouses}). 신청 구분을
 * 주면 그 신청 구분 배정이 있는 주택만 보인다. 카드의 이름·지역은 A15, 전용면적·금액은 A17 행에서 가져오고 금액은
 * {@link HouseRentRule}로 고른다. 단지 생활환경·사진은 모집단위에 이은 기관 단지(A28)에서 가져온다. AI가 적재 때 이은 단지가
 * 있으면 그 단지이고(-785), 없으면 모집단위 이름으로 잇는다({@link ComplexMatchRule}·{@link ComplexPhotoRule}, -608).
 * 찜 개수는 늘 보이는 찜의 수다.
 */
@Service
public class HouseLikeService {
    private static final String PRESENT = "PRESENT";

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeDetailService noticeDetailService;
    private final HouseLikeQueryRepository houseLikeQueryRepository;
    private final HouseLikeRepository houseLikeRepository;
    private final CurrentHousesService currentHousesService;
    private final NoticeComplexQueryRepository complexQueryRepository;
    private final FileUrlSigner fileUrlSigner;

    HouseLikeService(NoticeQueryRepository noticeQueryRepository, NoticeDetailService noticeDetailService,
        HouseLikeQueryRepository houseLikeQueryRepository, HouseLikeRepository houseLikeRepository,
        CurrentHousesService currentHousesService, NoticeComplexQueryRepository complexQueryRepository,
        FileUrlSigner fileUrlSigner) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.noticeDetailService = noticeDetailService;
        this.houseLikeQueryRepository = houseLikeQueryRepository;
        this.houseLikeRepository = houseLikeRepository;
        this.currentHousesService = currentHousesService;
        this.complexQueryRepository = complexQueryRepository;
        this.fileUrlSigner = fileUrlSigner;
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
        Map<String, Unit> units = noticeDetailService.getRecruitUnits(noticeId, trackId).units().stream()
            .collect(Collectors.toMap(Unit::recruitUnitId, Function.identity(), (first, _) -> first));
        NoticeComplexes complexes = getNoticeComplexes(version);
        Map<String, List<Row>> rowsByUnit = new HashMap<>();
        List<Like> likes = visible.stream()
            .map(like -> {
                String unitId = like.house().recruitUnitId();
                Unit unit = units.get(unitId);
                List<Row> rows = rowsByUnit.computeIfAbsent(unitId,
                    id -> noticeDetailService.getRentConditions(memberId, noticeId, id, trackId).rows());
                return toLike(like, unit, rows, trackId,
                    complexes.findComplex(unit).orElse(null));
            })
            .toList();
        return new HouseLikesResponse(noticeId, trackId, likes.size(), likes);
    }

    /**
     * 공고의 기관 단지(A28)와 단지 사진({@link ComplexPhotoRule}). 단지 목록이 없으면 빈 목록이다(부재 예외 없음).
     */
    private NoticeComplexes getNoticeComplexes(NoticeVersion version) {
        long versionId = version.noticeVersionId();
        List<NoticeComplex> complexes = complexQueryRepository.findComplexes(versionId);
        List<ComplexImage> images = complexes.isEmpty()
            ? List.of()
            : complexQueryRepository.findComplexImages(versionId);
        List<@Nullable Photo> photos = complexes.stream()
            .<@Nullable Photo>map(complex -> findPhoto(images, complexes.size(), complex.name()))
            .toList();
        return new NoticeComplexes(complexes, photos);
    }

    /** 단지 하나의 사진({@link ComplexPhotoRule}). 단지가 여럿이면 기관 단지명이 같은 이미지에서 고른다(-785) */
    private @Nullable Photo findPhoto(List<ComplexImage> images, int complexCount, @Nullable String complexName) {
        OptionalInt index = ComplexPhotoRule.findPhotoIndex(complexCount, complexName,
            images.stream().<@Nullable String>map(ComplexImage::complexName).toList(),
            images.stream().map(ComplexImage::label).toList());
        return index.isEmpty() ? null : toPhoto(images.get(index.getAsInt()));
    }

    /** A9와 같은 서명 주소. 서명 설정이 없으면 주소 없이 문서 id만 준다 */
    private Photo toPhoto(ComplexImage image) {
        Optional<SignedUrl> signed = fileUrlSigner.sign(image.objectKey());
        return new Photo(image.fileId(), image.label(), signed.map(SignedUrl::url).orElse(null),
            signed.map(SignedUrl::expiresAt).orElse(null));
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
        LikedHouse likedHouse = currentHousesService.getCurrentHouses(version, trackId).findLikedHouse(house)
            .orElseThrow(() -> new HouseNotFoundException(noticeId));
        houseLikeRepository.saveLike(memberId, version.noticeId(), likedHouse);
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
        currentHousesService.getCurrentHouses(version, null).findLikedHouse(house)
            .ifPresent(likedHouse -> houseLikeRepository.deleteLike(memberId, version.noticeId(), likedHouse));
        return new HouseLikeCountResponse(noticeId, trackId, countVisibleLikes(memberId, version, trackId));
    }

    /** F1 {@code likeCount}와 같은 기준의 찜 수 */
    private int countVisibleLikes(long memberId, NoticeVersion version, @Nullable String trackId) {
        return findVisibleLikes(memberId, version, trackId).size();
    }

    private List<VisibleLike> findVisibleLikes(long memberId, NoticeVersion version, @Nullable String trackId) {
        CurrentHouses houses = currentHousesService.getCurrentHouses(version, trackId);
        return houseLikeQueryRepository.findLikes(memberId, version.noticeId()).stream()
            .flatMap(like -> houses.findHouse(like.likedHouse())
                .map(house -> new VisibleLike(house, like))
                .stream())
            .toList();
    }

    private NoticeVersion getCurrentVersion(String noticeId) {
        return noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
    }

    /**
     * 카드 한 장. 그 주택형 임대조건 행으로 금액을 고른다. 주택형 글자가 같은 행 → 저장된 주택형 키가 같은 행
     * ({@link HouseTypeKeyRule}, -799. 「16AS (주거약자)」 ↔ 「16AS」) → 모집단위·공고 단위 행(주택형 없음) 순서다.
     *
     * @param unit A15 모집단위. A15는 같은 신청 구분 배정이 있는 모집단위를 모두 내리므로 보이는 찜이면 있다. 두 조회 사이에 분석
     *     결과가 바뀌어 없으면 이름 대신 이름표를 보인다
     * @param trackId 카드를 거른 신청 구분. 거르지 않았으면 null. 다른 신청 구분에 붙은 행을 회원의 금액으로 고르지 않는 데 쓴다
     * @param complex 이 모집단위에 이은 기관 단지 칸. 이을 수 없으면 null
     */
    private static Like toLike(VisibleLike like, @Nullable Unit unit, List<Row> unitRows, @Nullable String trackId,
        @Nullable Complex complex) {
        String houseType = like.house().houseType();
        List<Row> rows = unitRows.stream().filter(row -> houseType.equals(row.houseType())).toList();
        if (rows.isEmpty() && unit != null) {
            String key = unit.houseTypeKeys().get(houseType);
            rows = unitRows.stream().filter(row -> HouseTypeKeyRule.matches(key, row.houseTypeKey())).toList();
        }
        if (rows.isEmpty()) {
            rows = unitRows.stream().filter(row -> row.houseType() == null).toList();
        }
        RentChoice choice = HouseRentRule.choose(rows.stream().map(row -> toRentRow(row, trackId)).toList());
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
            stored.likedAt().atZoneSameInstant(TimeZones.KST).toOffsetDateTime(),
            complex);
    }

    /**
     * A17 행을 금액 고르기 행으로 바꾼다. 적용 대상 조건이 없는 행은 그 범위(공통 행이면 모두, 신청 구분 행이면 그 신청 구분)
     * 안에서 해당하고, 신청 구분 행의 범위는 {@link HouseRentRule#decideApplies}가 따진다.
     *
     * @param trackId 카드를 거른 신청 구분. 거르지 않았으면 null
     */
    private static RentRow toRentRow(Row row, @Nullable String trackId) {
        Condition condition = row.condition();
        Applies byCondition = Applies.YES;
        if (condition != null) {
            byCondition = switch (Objects.requireNonNullElse(condition.appliesToMe(), "UNKNOWN")) {
                case "TRUE" -> Applies.YES;
                case "FALSE" -> Applies.NO;
                default -> Applies.UNKNOWN;
            };
        }
        return new RentRow(PRESENT.equals(row.valueStatus()), row.deposit(), row.monthlyRent(),
            HouseRentRule.decideApplies(byCondition, row.trackId(), trackId));
    }

    private static HouseLikesResponse.@Nullable Range toRange(HouseRentRule.@Nullable Range range) {
        return range == null ? null : new HouseLikesResponse.Range(range.min(), range.max());
    }

    /** 지금 차수로 바꾼 찜 */
    private record VisibleLike(House house, StoredLike stored) {
    }

    /**
     * 공고의 기관 단지 목록과 단지마다의 사진.
     *
     * @param photos {@link ComplexPhotoRule}이 고른 단지 사진. {@code complexes}와 같은 순서이고, 없으면 그 자리가 null
     */
    private record NoticeComplexes(List<NoticeComplex> complexes, List<@Nullable Photo> photos) {

        /**
         * 모집단위의 기관 단지. AI가 적재 때 이은 단지(A15 {@code complexIndex}, -785)가 있으면 그 단지이고, 없으면 모집단위
         * 이름으로 잇는다({@link ComplexMatchRule}, SH·GH·매입과 잇지 못한 모집단위). 이을 수 없으면 비어 있다.
         */
        Optional<Complex> findComplex(@Nullable Unit unit) {
            if (unit == null) {
                return Optional.empty();
            }
            Integer linked = unit.complexIndex();
            OptionalInt index = linked != null
                ? indexOf(linked)
                : ComplexMatchRule.findComplexIndex(
                    complexes.stream().<@Nullable String>map(NoticeComplex::name).toList(), unit.name());
            if (index.isEmpty()) {
                return Optional.empty();
            }
            int position = index.getAsInt();
            return Optional.of(HouseComplexAssembler.toComplex(complexes.get(position), photos.get(position)));
        }

        /** A28 순번이 {@code complexIndex}인 단지의 목록 자리 */
        private OptionalInt indexOf(int complexIndex) {
            for (int position = 0; position < complexes.size(); position++) {
                if (complexes.get(position).complexIndex() == complexIndex) {
                    return OptionalInt.of(position);
                }
            }
            return OptionalInt.empty();
        }
    }
}
