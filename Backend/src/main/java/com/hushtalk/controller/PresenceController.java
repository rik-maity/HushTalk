
package com.hushtalk.controller;

import com.hushtalk.dto.PresenceStatusResponse;
import com.hushtalk.service.PresenceService;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/presence")
public class PresenceController {

    private final PresenceService presenceService;


    public PresenceController(
            PresenceService presenceService
    ) {
        this.presenceService = presenceService;
    }


    // =====================================================
    // GET PRESENCE OF CONVERSATION MEMBERS
    // =====================================================

    @GetMapping("/conversations/{conversationId}")
    public List<PresenceStatusResponse> getConversationPresence(

            @PathVariable Long conversationId,

            @AuthenticationPrincipal Long userId

    ) {

        return presenceService.getConversationPresence(
                conversationId,
                userId
        );
    }

}
