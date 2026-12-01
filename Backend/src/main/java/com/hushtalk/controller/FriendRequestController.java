
package com.hushtalk.controller;

import com.hushtalk.dto.FriendRequestCreateRequest;
import com.hushtalk.dto.FriendRequestResponse;

import com.hushtalk.service.FriendRequestService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/friend-requests")
public class FriendRequestController {

    private final FriendRequestService friendRequestService;

    public FriendRequestController(
            FriendRequestService friendRequestService
    ) {
        this.friendRequestService = friendRequestService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FriendRequestResponse sendRequest(
            @Valid @RequestBody FriendRequestCreateRequest request,
            @AuthenticationPrincipal Long userId
    ) {

        return friendRequestService.sendRequest(
                userId,
                request.getRecipientId()
        );
    }

    @GetMapping("/incoming")
    public List<FriendRequestResponse> getIncoming(
            @AuthenticationPrincipal Long userId
    ) {

        return friendRequestService.getIncomingRequests(userId);
    }

    @GetMapping("/outgoing")
    public List<FriendRequestResponse> getOutgoing(
            @AuthenticationPrincipal Long userId
    ) {

        return friendRequestService.getOutgoingRequests(userId);
    }

    @PostMapping("/{id}/accept")
    public FriendRequestResponse accept(
            @PathVariable Long id,
            @AuthenticationPrincipal Long userId
    ) {

        return friendRequestService.acceptRequest(id, userId);
    }

    @PostMapping("/{id}/decline")
    public FriendRequestResponse decline(
            @PathVariable Long id,
            @AuthenticationPrincipal Long userId
    ) {

        return friendRequestService.declineRequest(id, userId);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(
            @PathVariable Long id,
            @AuthenticationPrincipal Long userId
    ) {

        friendRequestService.cancelRequest(id, userId);
    }
}
