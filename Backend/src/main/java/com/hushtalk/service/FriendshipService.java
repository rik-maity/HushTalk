
package com.hushtalk.service;

import com.hushtalk.dto.FriendshipResponse;
import com.hushtalk.dto.PublicUserResponse;

import com.hushtalk.entity.Friendship;
import com.hushtalk.repository.FriendshipRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class FriendshipService {

    private final FriendshipRepository friendshipRepository;

    public FriendshipService(
            FriendshipRepository friendshipRepository
    ) {
        this.friendshipRepository = friendshipRepository;
    }

    @Transactional(readOnly = true)
    public List<FriendshipResponse> getFriends(Long userId) {

        return friendshipRepository.findAllForUser(userId)
                .stream()
                .map(friendship -> {

                    var friend =
                            friendship.getUserLow().getId().equals(userId)
                                    ? friendship.getUserHigh()
                                    : friendship.getUserLow();

                    return new FriendshipResponse(
                            friendship.getId(),
                            new PublicUserResponse(
                                    friend.getId(),
                                    friend.getUsername()
                            ),
                            friendship.getCreatedAt()
                    );
                })
                .toList();
    }

    @Transactional
    public void removeFriend(
            Long currentUserId,
            Long friendId
    ) {

        if (currentUserId.equals(friendId)) {
            throw new IllegalArgumentException(
                    "Invalid friendship."
            );
        }

        Long lowId = Math.min(currentUserId, friendId);
        Long highId = Math.max(currentUserId, friendId);

        Friendship friendship =
                friendshipRepository
                        .findByUserLow_IdAndUserHigh_Id(
                                lowId,
                                highId
                        )
                        .orElseThrow(() ->
                                new ResponseStatusException(
                                        HttpStatus.NOT_FOUND,
                                        "Friendship not found."
                                )
                        );

        friendshipRepository.delete(friendship);
    }
}
