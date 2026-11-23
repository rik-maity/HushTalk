package com.hushtalk.dto.call;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record CallStateUpdateRequest(

        @NotBlank
        @Pattern(
                regexp = "(?i)CONNECTING|CONNECTED|RECONNECTING",
                message = "Invalid call connection state"
        )
        String state

) {
}