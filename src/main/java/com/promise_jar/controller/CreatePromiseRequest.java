package com.promise_jar.controller;

import java.time.LocalDate;
import java.time.Instant;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Only editable creation fields are accepted; identity and ownership come from the server. */
public record CreatePromiseRequest(
    @NotBlank @Size(max = 255) String title,
    @NotBlank @Size(max = 5000) String description,
    @Size(max = 255) String location,
    LocalDate promiseDate,
    @Pattern(regexp = "10s|20s|30s|40s|50s") String eraKey,
    @Pattern(regexp = "[A-Za-z0-9._:-]{1,64}") String clientRequestId,
    Boolean imported,
    Instant originalCreatedAt,
    @Positive Long partnerId) {
}
