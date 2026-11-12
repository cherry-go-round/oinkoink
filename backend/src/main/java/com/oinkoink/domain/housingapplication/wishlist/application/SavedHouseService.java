package com.oinkoink.domain.housingapplication.wishlist.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.NoticeRecordCountQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;
import com.oinkoink.domain.housingapplication.wishlist.application.HouseLikeQueryRepository.StoredLike;
import com.oinkoink.domain.housingapplication.wishlist.application.HouseLikeQueryRepository.StoredSavedHouse;
import com.oinkoink.domain.housingapplication.wishlist.application.LinkedNoticeService.LinkedNotice;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.NextSchedule;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHouseResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHousesResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHousesResponse.Item;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.wishlist.domain.HouseNotLikedException;
import com.oinkoink.domain.housingapplication.wishlist.domain.LikedHouse;
import com.oinkoink.domain.housingapplication.wishlist.domain.NoticeHouseLikes;
import com.oinkoink.domain.housingapplication.wishlist.domain.NoticeHouseLikes.SavedHouseChange;
import com.oinkoink.domain.housingapplication.wishlist.domain.SavedHouseScheduleRule;
import com.oinkoink.domain.housingapplication.wishlist.infrastructure.HouseLikeRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.global.util.TimeZones;

/**
 * 저장한 주택(화면 「저장됨」) 저장하기·저장 취소·목록(명세 F4~F6, -535, ADR 0021).
 *
 * <p>저장은 찜한 주택 중 하나에만 하고 공고마다 하나다({@link NoticeHouseLikes}). 주택은 찜과 같이 모집단위 이름표 × 주택형으로
 * 저장하고 지금 차수로 바꿔 내린다. 신청 기록을 만들면(B10) 그때 저장한 주택이 기록에 옮겨 적히고, 그 공고는 목록(F6)에서 빠져
 * 신청 기록 카드(B2)로 보인다.
 */
@Service
public class SavedHouseService {
    private final NoticeQueryRepository noticeQueryRepository;
    private final HouseLikeQueryRepository houseLikeQueryRepository;
    private final HouseLikeRepository houseLikeRepository;
    private final CurrentHousesService currentHousesService;
    private final NoticeRecordCountQueryRepository recordCountQueryRepository;
    private final LinkedNoticeService linkedNoticeService;
    private final Clock clock;

    SavedHouseService(NoticeQueryRepository noticeQueryRepository, HouseLikeQueryRepository houseLikeQueryRepository,
        HouseLikeRepository houseLikeRepository, CurrentHousesService currentHousesService,
        NoticeRecordCountQueryRepository recordCountQueryRepository, LinkedNoticeService linkedNoticeService,
        Clock clock) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.houseLikeQueryRepository = houseLikeQueryRepository;
        this.houseLikeRepository = houseLikeRepository;
        this.currentHousesService = currentHousesService;
        this.recordCountQueryRepository = recordCountQueryRepository;
        this.linkedNoticeService = linkedNoticeService;
        this.clock = clock;
    }

    /**
     * F4. 이 주택을 공고의 저장한 주택으로 한다. 다른 주택이 저장돼 있으면 옮기고, 같은 주택이면 그대로 둔다.
     *
     * @param house 화면이 보낸 지금 차수의 주택(A15 모집단위 id × A17 주택형). 신청 구분은 가리지 않는다
     * @throws NoticeDetailNotFoundException 없는 공고
     * @throws HouseNotFoundException 지금 차수에 그 주택이 없다
     * @throws HouseNotLikedException 찜하지 않은 주택
     */
    @Transactional
    public SavedHouseResponse saveHouse(long memberId, String noticeId, House house) {
        NoticeVersion version = getCurrentVersion(noticeId);
        LikedHouse likedHouse = currentHousesService.getCurrentHouses(version, null).findLikedHouse(house)
            .orElseThrow(() -> new HouseNotFoundException(noticeId));
        SavedHouseChange change = getNoticeHouseLikes(memberId, version.noticeId()).saveHouse(likedHouse);
        if (!change.unchanged()) {
            houseLikeRepository.moveSavedHouse(memberId, version.noticeId(), change.next());
        }
        return new SavedHouseResponse(noticeId, house.recruitUnitId(), house.houseType());
    }

    /**
     * F5. 공고의 저장한 주택을 비운다. 찜은 남는다. 저장한 주택이 없어도 그대로 끝난다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    @Transactional
    public void clearSavedHouse(long memberId, String noticeId) {
        houseLikeRepository.clearSavedHouse(memberId, getCurrentVersion(noticeId).noticeId());
    }

    /**
     * 신청 기록 등록(B10) 때 실제 신청 대상으로 옮겨 적을 이 공고의 저장한 주택(-535). 「저장한 주택 → 신청 대상」 바꾸기는 여기에만
     * 둔다. 지금 공고에 그 주택이 남아 있는지는 따지지 않는다(B2·B3가 읽을 때 지금 차수의 주택으로 바꾸며 거른다).
     *
     * @param noticeId 공고 내부 id
     * @return 저장한 주택이 없으면 비어 있다
     */
    public Optional<AppliedHouse> findAppliedHouse(long memberId, long noticeId) {
        return houseLikeQueryRepository.findSavedHouse(memberId, noticeId)
            .map(saved -> new AppliedHouse(saved.naturalKey(), saved.houseType()));
    }

    /** F6. 신청 기록이 아직 없는 공고의 저장한 주택을 저장한 순서로 내린다. 지금 공고에 그 주택이 없으면 뺀다. */
    @Transactional(readOnly = true)
    public SavedHousesResponse findSavedHouses(long memberId) {
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        List<StoredSavedHouse> saved = houseLikeQueryRepository.findSavedHouses(memberId);
        if (saved.isEmpty()) {
            return new SavedHousesResponse(asOf, List.of());
        }
        Set<Long> recorded = recordCountQueryRepository.countByNoticeIds(memberId,
            saved.stream().map(StoredSavedHouse::noticeId).toList()).keySet();
        LocalDate today = asOf.toLocalDate();
        List<Item> items = saved.stream()
            .filter(savedHouse -> !recorded.contains(savedHouse.noticeId()))
            .flatMap(savedHouse -> toItem(savedHouse, today).stream())
            .toList();
        return new SavedHousesResponse(asOf, items);
    }

    /** 회원·공고의 찜 행으로 만든 공고별 찜 루트. 찜이 없으면 빈 루트다(부재 예외 없음) */
    private NoticeHouseLikes getNoticeHouseLikes(long memberId, long noticeId) {
        List<StoredLike> likes = houseLikeQueryRepository.findLikes(memberId, noticeId);
        LikedHouse savedHouse = likes.stream().filter(StoredLike::saved).map(StoredLike::likedHouse)
            .findFirst().orElse(null);
        return new NoticeHouseLikes(likes.stream().map(StoredLike::likedHouse).toList(), savedHouse);
    }

    /** 공고가 없어졌거나 지금 차수에 그 주택이 없으면 비어 있다 */
    private Optional<Item> toItem(StoredSavedHouse saved, LocalDate today) {
        LinkedNotice notice = linkedNoticeService.findNotice(saved.serviceNoticeId());
        NoticeVersion version = notice.version();
        if (version == null) {
            return Optional.empty();
        }
        return currentHousesService.getCurrentHouses(version, null).findHouse(saved.likedHouse())
            .map(house -> new Item(
                saved.serviceNoticeId(),
                saved.agency(),
                saved.title(),
                notice.corrected(),
                house.recruitUnitId(),
                house.houseType(),
                saved.savedAt().atZoneSameInstant(TimeZones.KST).toOffsetDateTime(),
                SavedHouseScheduleRule.find(notice.schedule(), today).map(NextSchedule::of).orElse(null)));
    }

    private NoticeVersion getCurrentVersion(String noticeId) {
        return noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
    }
}
