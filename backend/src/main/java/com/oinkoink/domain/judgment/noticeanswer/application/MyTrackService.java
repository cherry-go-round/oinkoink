package com.oinkoink.domain.judgment.noticeanswer.application;

import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.assessment.application.exception.MemberNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.noticeanswer.application.dto.response.MyTrackResponse;
import com.oinkoink.domain.judgment.noticeanswer.application.exception.TrackNotAvailableException;
import com.oinkoink.domain.judgment.noticeanswer.application.exception.TrackNotFoundException;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.MyTrackWriter;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.MyTrackWriter.MyTrackSelection;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.CurrentNoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.TrackKey;

/**
 * 내 신청 구분 지정(A6 -358, 명세 A6). 판정 API를 부르지 않는다.
 *
 * <p>공고의 지금 버전·지금 규칙 차수에 있는 신청 구분만 저장하고, 다시 지정하면 덮어쓴다(If-Match 없음, -352).
 * 판정 결과는 보지 않으므로 {@code NO_MATCH} 신청 구분도 저장한다. 지정을 바꾸면 판정 요청 본문이 바뀌어 다음 A1은
 * {@code ASSESSMENT_NOT_FOUND}가 되고 A2로 다시 판정한다.
 */
@Service
public class MyTrackService {

    private final NoticeTrackQueryRepository trackQueryRepository;
    private final MemberProfileQueryService memberProfiles;
    private final MyTrackQueryRepository myTrackQueryRepository;
    private final MyTrackWriter myTrackWriter;

    public MyTrackService(NoticeTrackQueryRepository trackQueryRepository, MemberProfileQueryService memberProfiles,
        MyTrackQueryRepository myTrackQueryRepository, MyTrackWriter myTrackWriter) {
        this.trackQueryRepository = trackQueryRepository;
        this.memberProfiles = memberProfiles;
        this.myTrackQueryRepository = myTrackQueryRepository;
        this.myTrackWriter = myTrackWriter;
    }

    /**
     * 회원이 이 공고에서 지정한 신청 구분(신청 기록 입력 정보 B9 -241의 추천에 쓴다). 지금 버전에 있는지는 보지 않는다.
     *
     * @param noticeId 추출 계약의 공고 id
     * @return 추출 계약의 신청 구분 id. 없는 공고이거나 지정하지 않았으면 비어 있다
     */
    public Optional<String> findMyTrackId(long memberId, String noticeId) {
        return trackQueryRepository.findCurrentVersion(noticeId)
            .flatMap(version -> myTrackQueryRepository.findMyTrackId(memberId, version.noticeId()));
    }

    /**
     * @param noticeId 추출 계약의 공고 id
     * @param trackId 추출 계약의 신청 구분 id(A1 {@code tracks[].trackId})
     * @throws MemberNotFoundException 토큰의 회원 행이 없음
     * @throws NoticeNotFoundException 없는 공고
     * @throws TrackNotAvailableException 이전 버전에만 있던 신청 구분(정정으로 없어짐)
     * @throws TrackNotFoundException 공고의 어느 버전에도 없는 신청 구분
     */
    @Transactional
    public MyTrackResponse updateMyTrack(long memberId, String noticeId, String trackId) {
        if (memberProfiles.findInputVersion(memberId).isEmpty()) {
            throw new MemberNotFoundException(memberId);
        }
        CurrentNoticeVersion version = trackQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeNotFoundException(noticeId));
        TrackKey track = trackQueryRepository.findCurrentTrack(version.noticeVersionId(), trackId)
            .orElseThrow(() -> trackQueryRepository.hasTrackInNotice(version.noticeId(), trackId)
                ? new TrackNotAvailableException(noticeId, trackId)
                : new TrackNotFoundException(noticeId, trackId));

        myTrackWriter.saveMyTrack(new MyTrackSelection(
            memberId,
            version.noticeId(),
            version.noticeVersionId(),
            track.ruleRevision(),
            track.applyTrackId()));
        return new MyTrackResponse(trackId, true);
    }
}
