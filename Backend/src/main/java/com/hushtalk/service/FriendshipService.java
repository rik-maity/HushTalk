
package com.hushtalk.service;

import com.hushtalk.dto.FriendshipEvent;
import com.hushtalk.dto.FriendshipResponse;
import com.hushtalk.dto.PublicUserResponse;

import com.hushtalk.entity.Friendship;
import com.hushtalk.repository.FriendshipRepository;

import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@Service
public class FriendshipService {

    private static final String FRIENDSHIP_DESTINATION =
            "/queue/friendships";

    private final FriendshipRepository friendshipRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final CallSignalingService callSignalingService;

    public FriendshipService(
            FriendshipRepository friendshipRepository,
            SimpMessagingTemplate messagingTemplate,
             CallSignalingService callSignalingService
    ) {
        this.friendshipRepository = friendshipRepository;
        this.messagingTemplate = messagingTemplate;
        this.callSignalingService = callSignalingService;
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
                        .findByUserPairForUpdate(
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

        publishRemovalAfterCommit(
                currentUserId,
                friendId
        );
    }

    private void publishRemovalAfterCommit(
            Long currentUserId,
            Long friendId
    ) {

        FriendshipEvent event = new FriendshipEvent(
                currentUserId,
                friendId,
                "REMOVED",
                Instant.now()
        );

        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {

                    @Override
                    public void afterCommit() {

                        callSignalingService.endForFriendshipRemoval(
                                currentUserId,
                                friendId
                        );

                        messagingTemplate.convertAndSendToUser(
                                currentUserId.toString(),
                                FRIENDSHIP_DESTINATION,
                                event
                        );

                        messagingTemplate.convertAndSendToUser(
                                friendId.toString(),
                                FRIENDSHIP_DESTINATION,
                                event
                        );
                    }
                }
        );
    }
}
