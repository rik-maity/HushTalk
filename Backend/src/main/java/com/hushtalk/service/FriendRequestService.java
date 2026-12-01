
package com.hushtalk.service;

import com.hushtalk.dto.FriendRequestResponse;
import com.hushtalk.dto.PublicUserResponse;

import com.hushtalk.entity.*;

import com.hushtalk.repository.FriendRequestRepository;
import com.hushtalk.repository.FriendshipRepository;
import com.hushtalk.repository.UserRepository;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class FriendRequestService {

    private final FriendRequestRepository friendRequestRepository;
    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    public FriendRequestService(
            FriendRequestRepository friendRequestRepository,
            FriendshipRepository friendshipRepository,
            UserRepository userRepository,
            NotificationService notificationService
    ) {
        this.friendRequestRepository = friendRequestRepository;
        this.friendshipRepository = friendshipRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public FriendRequestResponse sendRequest(
            Long requesterId,
            Long recipientId
    ) {

        if (requesterId.equals(recipientId)) {
            throw new IllegalArgumentException(
                    "You cannot send a friend request to yourself."
            );
        }

        User requester = findUser(requesterId);
        User recipient = findUser(recipientId);

        Long lowId = Math.min(requesterId, recipientId);
        Long highId = Math.max(requesterId, recipientId);

        if (friendshipRepository.existsByUserLow_IdAndUserHigh_Id(
                lowId,
                highId
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "You are already friends."
            );
        }

        boolean pending =
                friendRequestRepository.existsBetweenUsers(
                        requesterId,
                        recipientId,
                        FriendRequestStatus.PENDING
                );

        if (pending) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A pending friend request already exists."
            );
        }

        FriendRequest request = new FriendRequest();

        request.setRequester(requester);
        request.setRecipient(recipient);
        request.setStatus(FriendRequestStatus.PENDING);

        FriendRequest saved =
                friendRequestRepository.save(request);
        notificationService.createNotification(
                recipientId,
                requesterId,
                "FRIEND_REQUEST_RECEIVED",
                "New friend request",
                requester.getUsername() + " sent you a friend request.",
                saved.getId()
        );
        return toResponse(saved);

    }

    @Transactional(readOnly = true)
    public List<FriendRequestResponse> getIncomingRequests(
            Long userId
    ) {

        return friendRequestRepository.findIncoming(
                        userId,
                        FriendRequestStatus.PENDING
                )
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<FriendRequestResponse> getOutgoingRequests(
            Long userId
    ) {

        return friendRequestRepository.findOutgoing(
                        userId,
                        FriendRequestStatus.PENDING
                )
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public FriendRequestResponse acceptRequest(
            Long requestId,
            Long currentUserId
    ) {

        FriendRequest request = findRequest(requestId);

        if (!request.getRecipient().getId().equals(currentUserId)) {
            throw new AccessDeniedException(
                    "Only the recipient can accept this request."
            );
        }

        requirePending(request);

        User requester = request.getRequester();
        User recipient = request.getRecipient();

        Long lowId = Math.min(
                requester.getId(),
                recipient.getId()
        );

        Long highId = Math.max(
                requester.getId(),
                recipient.getId()
        );

        if (friendshipRepository.existsByUserLow_IdAndUserHigh_Id(
                lowId,
                highId
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Friendship already exists."
            );
        }

        Friendship friendship = new Friendship();

        friendship.setUserLow(
                lowId.equals(requester.getId())
                        ? requester
                        : recipient
        );

        friendship.setUserHigh(
                highId.equals(requester.getId())
                        ? requester
                        : recipient
        );

        friendshipRepository.save(friendship);

        request.setStatus(FriendRequestStatus.ACCEPTED);
        request.setRespondedAt(LocalDateTime.now());

        FriendRequest saved =
                friendRequestRepository.save(request);

        notificationService.createNotification(
                requester.getId(),
                recipient.getId(),
                "FRIEND_REQUEST_ACCEPTED",
                "Friend request accepted",
                recipient.getUsername() + " accepted your friend request.",
                saved.getId()
        );

        return toResponse(saved);
    }

    @Transactional
    public FriendRequestResponse declineRequest(
            Long requestId,
            Long currentUserId
    ) {

        FriendRequest request = findRequest(requestId);

        if (!request.getRecipient().getId().equals(currentUserId)) {
            throw new AccessDeniedException(
                    "Only the recipient can decline this request."
            );
        }

        requirePending(request);

        request.setStatus(FriendRequestStatus.DECLINED);
        request.setRespondedAt(LocalDateTime.now());

        FriendRequest saved =
                friendRequestRepository.save(request);

        notificationService.createNotification(
                request.getRequester().getId(),
                currentUserId,
                "FRIEND_REQUEST_DECLINED",
                "Friend request declined",
                request.getRecipient().getUsername()
                        + " declined your friend request.",
                saved.getId()
        );

        return toResponse(saved);
    }
    @Transactional
    public void cancelRequest(
            Long requestId,
            Long currentUserId
    ) {

        FriendRequest request = findRequest(requestId);

        if (!request.getRequester().getId().equals(currentUserId)) {
            throw new AccessDeniedException(
                    "Only the requester can cancel this request."
            );
        }

        requirePending(request);

        request.setStatus(FriendRequestStatus.CANCELLED);
        request.setRespondedAt(LocalDateTime.now());

        friendRequestRepository.save(request);
    }

    private User findUser(Long userId) {

        return userRepository.findById(userId)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "User not found."
                        )
                );
    }

    private FriendRequest findRequest(Long requestId) {

        return friendRequestRepository.findWithUsersById(requestId)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Friend request not found."
                        )
                );
    }

    private void requirePending(FriendRequest request) {

        if (request.getStatus() != FriendRequestStatus.PENDING) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This friend request is no longer pending."
            );
        }
    }

    private FriendRequestResponse toResponse(
            FriendRequest request
    ) {

        return new FriendRequestResponse(
                request.getId(),

                new PublicUserResponse(
                        request.getRequester().getId(),
                        request.getRequester().getUsername()
                ),

                new PublicUserResponse(
                        request.getRecipient().getId(),
                        request.getRecipient().getUsername()
                ),

                request.getStatus(),
                request.getCreatedAt()
        );
    }
}
