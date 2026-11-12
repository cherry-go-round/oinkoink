package com.oinkoink.domain.notice.detail.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

/** 찜 카드 단지 사진 고르기(-608): 단지가 하나인 공고만, 전경사진 → 단지조감도. */
class ComplexPhotoRuleTest {

    @Test
    void overviewComesBeforeBirdEyeView() {
        assertThat(ComplexPhotoRule.findPhotoIndex(1, List.of("단지배치도", "단지조감도", "전경사진"))).hasValue(2);
    }

    @Test
    void birdEyeViewIsUsedWithoutOverview() {
        assertThat(ComplexPhotoRule.findPhotoIndex(1, List.of("위치도", "단지조감도", "단지조감도"))).hasValue(1);
    }

    @Test
    void layoutsAndFloorPlansAreNotPhotos() {
        assertThat(ComplexPhotoRule.findPhotoIndex(1, List.of("단지배치도", "평면도", "토지이용계획도"))).isEmpty();
        assertThat(ComplexPhotoRule.findPhotoIndex(1, List.of())).isEmpty();
    }

    @Test
    void noPhotoUnlessTheNoticeHasExactlyOneComplex() {
        assertThat(ComplexPhotoRule.findPhotoIndex(2, List.of("전경사진"))).as("어느 단지 사진인지 모른다").isEmpty();
        assertThat(ComplexPhotoRule.findPhotoIndex(0, List.of("전경사진"))).isEmpty();
    }
}
