
package com.hushtalk.controller;

import com.hushtalk.dto.FriendshipResponse;
import com.hushtalk.service.FriendshipService;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/friends")
public class FriendshipController {

    private final FriendshipService friendshipService;

    public FriendshipController(
            FriendshipService friendshipService
    ) {
        this.friendshipService = friendshipService;
    }

    @GetMapping
    public List<FriendshipResponse> getFriends(
            @AuthenticationPrincipal Long userId
    ) {

        return friendshipService.getFriends(userId);
    }

    @DeleteMapping("/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeFriend(
            @PathVariable Long userId,
            @AuthenticationPrincipal Long currentUserId
    ) {

        friendshipService.removeFriend(
                currentUserId,
                userId
        );
    }
}
