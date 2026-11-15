package com.oinkoink.domain.notice.detail.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 공고 평면도 목록(A30, -628). 현재 공고 버전의 평면도 이미지를 단지 이름 → 주택형 순서로 내린다.
 */
public record NoticeFloorPlansResponse(String noticeId, List<FloorPlanItem> floorPlans) {

    /**
     * @param fileId 문서 id. A9로도 열 수 있다
     * @param houseType 주택형 기관 원값(예: 31A(청년)·49A·36L·29S). 한 장에 모든 형이 있으면 null
     * @param complexName 평면도가 속한 단지 이름 원값. 모르면 null(단지 하나 공고는 그 공고 평면도 전부)
     * @param complexIndex {@code complexName}이 글자까지 같은 기관 단지의 A28 순번(-785). 같은 이름 단지가 없거나 둘 이상이면 null
     * @param houseTypeKey 저장된 주택형 키(-799). AI가 LH 공급 주택형에 맞춘 것만 있고, 못 맞췄거나 키가 없는 공고면 null
     * @param fileName 원문 파일명이나 탭 이름
     * @param sourceName 출처 이름(LH청약플러스·GH주택청약센터·마이홈포털·SH주택정보). 화면에 「출처」로 적는다
     * @param sourceUrl 기관 원문 이미지 주소(원문 링크)
     * @param imageUrl 받은 이미지의 서명 주소(A9와 같은 5분). 받지 못했거나 서명할 수 없으면 null
     * @param expiresAt {@code imageUrl}이 닫히는 시각(KST). 없으면 null
     */
    public record FloorPlanItem(
        String fileId,
        @Nullable String houseType,
        @Nullable String complexName,
        @Nullable Integer complexIndex,
        @Nullable String houseTypeKey,
        String fileName,
        String sourceName,
        String sourceUrl,
        @Nullable String imageUrl,
        @Nullable OffsetDateTime expiresAt) {
    }
}
