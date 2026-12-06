package com.hushtalk.controller;

import com.hushtalk.dto.MediaMessageRequest;
import com.hushtalk.dto.MessageResponse;
import com.hushtalk.entity.ConversationMembership;
import com.hushtalk.repository.ConversationMembershipRepository;
import com.hushtalk.service.MediaService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class MediaController {

    private final MediaService mediaService;
    private final ConversationMembershipRepository membershipRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public MediaController(
            MediaService mediaService,
            ConversationMembershipRepository membershipRepository,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.mediaService = mediaService;
        this.membershipRepository = membershipRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @PostMapping(
            value = "/conversations/{conversationId}/messages/media",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<MessageResponse> uploadMediaMessage(

            @PathVariable Long conversationId,

            @Valid@ModelAttribute MediaMessageRequest request,

            @AuthenticationPrincipal Long userId

    ) {

        MessageResponse savedMessage =
                mediaService.uploadMessage(
                        conversationId,
                        userId,
                        request
                );

        // Broadcast to users currently inside the conversation.
        messagingTemplate.convertAndSend(
                "/topic/conversations/" + conversationId,
                savedMessage
        );

        // Broadcast to every member's inbox.
        List<ConversationMembership> members =
                membershipRepository.findByConversationId(
                        conversationId
                );

        for (ConversationMembership member : members) {

            Long memberUserId = member.getUser().getId();

            messagingTemplate.convertAndSendToUser(
                    memberUserId.toString(),
                    "/queue/inbox",
                    savedMessage
            );
        }

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(savedMessage);
    }

    @DeleteMapping("/media/{mediaId}")
    public ResponseEntity<Void> deleteMedia(

            @PathVariable Long mediaId,

            @AuthenticationPrincipal Long userId

    ) {

        mediaService.deleteMedia(
                mediaId,
                userId
        );

        return ResponseEntity.noContent().build();
    }
}