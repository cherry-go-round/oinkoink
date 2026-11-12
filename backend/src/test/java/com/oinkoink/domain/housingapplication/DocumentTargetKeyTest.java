package com.oinkoink.domain.housingapplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentTargetKey;

class DocumentTargetKeyTest {
    @Test
    void personKeyExposesItsId() {
        assertThat(new DocumentTargetKey("PERSON:42").personId()).isEqualTo(42L);
    }

    @ParameterizedTest
    @ValueSource(strings = {"SELF", "SPOUSE", "HOUSEHOLD"})
    void otherKeysHaveNoPersonId(String key) {
        assertThat(new DocumentTargetKey(key).personId()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "self", "spouse", "PERSON:SPOUSE", "PERSON:", "PERSON:0", "PERSON:abc",
        "PERSON:1234567890123456789"})
    void unknownFormatIsRejected(String key) {
        assertThatThrownBy(() -> new DocumentTargetKey(key)).isInstanceOf(IllegalArgumentException.class);
    }
}
