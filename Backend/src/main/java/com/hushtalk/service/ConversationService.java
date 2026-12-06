package com.hushtalk.service;

import com.hushtalk.dto.*;
import com.hushtalk.entity.*;
import com.hushtalk.exception.ConversationNotFoundException;
import com.hushtalk.exception.UserNotFoundException;
import com.hushtalk.repository.*;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class ConversationService {

    private final ConversationRepository conversationRepository;
    private final UserRepository userRepository;
    private final ConversationMembershipRepository membershipRepository;
    private final ConversationCleanupRepository cleanupRepository;
    private final FriendshipRepository friendshipRepository;
    private final NotificationService notificationService;
    private final MessageRepository messageRepository;
    private final MessageReceiptRepository messageReceiptRepository;
    private final MediaMetadataRepository mediaMetadataRepository;

    public ConversationService(
            ConversationRepository conversationRepository,
            UserRepository userRepository,
            ConversationMembershipRepository membershipRepository,
            ConversationCleanupRepository cleanupRepository,
            FriendshipRepository friendshipRepository,
            NotificationService notificationService,
            MessageRepository messageRepository,
            MessageReceiptRepository messageReceiptRepository,
            MediaMetadataRepository mediaMetadataRepository
    ) {
        this.conversationRepository = conversationRepository;
        this.userRepository = userRepository;
        this.membershipRepository = membershipRepository;
        this.cleanupRepository = cleanupRepository;
        this.friendshipRepository = friendshipRepository;
        this.notificationService = notificationService;
        this.messageRepository = messageRepository;
        this.messageReceiptRepository = messageReceiptRepository;
        this.mediaMetadataRepository = mediaMetadataRepository;
    }

    // -----------------------------------------------------
    // DIRECT CONVERSATIONS
    // -----------------------------------------------------

    @Transactional
    public ConversationResponse getOrCreateDirectConversation(
            Long currentUserId,
            Long friendId
    ) {
        if (currentUserId.equals(friendId)) {
            throw new IllegalArgumentException(
                    "You cannot create a conversation with yourself"
            );
        }

        User currentUser = findUser(currentUserId);
        findUser(friendId);

        Long lowId = Math.min(currentUserId, friendId);
        Long highId = Math.max(currentUserId, friendId);

        requireFriendship(lowId, highId);

        /*
         * The database partial unique index protects this operation
         * against concurrent requests from both users.
         */
        conversationRepository.insertDirectIfAbsent(
                currentUserId,
                lowId,
                highId
        );

        Conversation conversation =
                conversationRepository
                        .findByDirectUserLow_IdAndDirectUserHigh_Id(
                                lowId,
                                highId
                        )
                        .orElseThrow(() ->
                                new IllegalStateException(
                                        "Could not retrieve direct conversation"
                                )
                        );

        membershipRepository.insertMemberIfAbsent(
                conversation.getId(),
                lowId
        );

        membershipRepository.insertMemberIfAbsent(
                conversation.getId(),
                highId
        );

        return toResponse(conversation, currentUserId);
    }

    // -----------------------------------------------------
    // GROUP CONVERSATIONS
    // -----------------------------------------------------

    @Transactional
    public ConversationResponse createGroup(
            CreateGroupRequest request,
            Long creatorId
    ) {
        User creator = findUser(creatorId);

        if (request.getMemberIds() == null ||
                request.getMemberIds().isEmpty()) {
            throw new IllegalArgumentException(
                    "Select at least one friend"
            );
        }

        Set<Long> memberIds = new HashSet<>(request.getMemberIds());
        memberIds.remove(creatorId);

        if (memberIds.isEmpty()) {
            throw new IllegalArgumentException(
                    "A group must contain at least one other member"
            );
        }

        List<User> members = new ArrayList<>();

        for (Long memberId : memberIds) {
            User member = findUser(memberId);

            Long lowId = Math.min(creatorId, memberId);
            Long highId = Math.max(creatorId, memberId);

            requireFriendship(lowId, highId);
            members.add(member);
        }

        Conversation conversation = new Conversation();
        conversation.setName(request.getName().trim());
        conversation.setType(ConversationType.GROUP);
        conversation.setCreatedBy(creator);

        Conversation saved =
                conversationRepository.saveAndFlush(conversation);

        ConversationMembership ownerMembership =
                new ConversationMembership();

        ownerMembership.setConversation(saved);
        ownerMembership.setUser(creator);
        ownerMembership.setJoinedAt(LocalDateTime.now());
        ownerMembership.setRole(ConversationRole.OWNER.name());

        membershipRepository.save(ownerMembership);

        for (User member : members) {
            ConversationMembership membership =
                    new ConversationMembership();

            membership.setConversation(saved);
            membership.setUser(member);
            membership.setJoinedAt(LocalDateTime.now());
            membership.setRole(ConversationRole.MEMBER.name());

            membershipRepository.save(membership);

            notificationService.createNotification(
                    member.getId(),
                    creatorId,
                    "GROUP_ADDED",
                    "Added to a group",
                    creator.getUsername() + " added you to " +
                            saved.getName() + ".",
                    saved.getId()
            );
        }

        return toResponse(saved, creatorId);
    }

    // -----------------------------------------------------
    // LEGACY CREATE ENDPOINT
    // -----------------------------------------------------

    /*
     * Retained for compatibility with existing clients.
     * New frontend group creation should use createGroup().
     */
    @Transactional
    public ConversationResponse createConversation(
            ConversationRequest request,
            Long userId
    ) {
        User user = findUser(userId);

        Conversation conversation = new Conversation();
        conversation.setName(request.getName().trim());
        conversation.setType(ConversationType.GROUP);
        conversation.setCreatedBy(user);

        Conversation saved =
                conversationRepository.save(conversation);

        ConversationMembership membership =
                new ConversationMembership();

        membership.setConversation(saved);
        membership.setUser(user);
        membership.setJoinedAt(LocalDateTime.now());
        membership.setRole(ConversationRole.OWNER.name());

        membershipRepository.save(membership);

        return toResponse(saved, userId);
    }

    // -----------------------------------------------------
    // LIST / READ
    // -----------------------------------------------------

    @Transactional(readOnly = true)
    public List<ConversationResponse> getAllConversations(Long userId) {
        return membershipRepository.findByUserId(userId)
                .stream()
                .map(m -> toResponse(m.getConversation(), userId))
                .toList();
    }

    @Transactional(readOnly = true)
    public ConversationResponse getConversationById(
            Long conversationId,
            Long userId
    ) {
        requireMembership(conversationId, userId);
        return toResponse(findConversation(conversationId), userId);
    }

    @Transactional(readOnly = true)
    public List<ConversationMemberResponse> getConversationMembers(
            Long conversationId,
            Long userId
    ) {
        requireMembership(conversationId, userId);

        return membershipRepository.findByConversationId(conversationId)
                .stream()
                .map(m -> new ConversationMemberResponse(
                        m.getUser().getId(),
                        m.getUser().getUsername()
                ))
                .toList();
    }

    // -----------------------------------------------------
    // UPDATE GROUP
    // -----------------------------------------------------

    @Transactional
    public ConversationResponse updateConversation(
            Long conversationId,
            ConversationRequest request,
            Long userId
    ) {
        Conversation conversation = findConversation(conversationId);

        requireGroup(conversation);
        requireOwnerOrAdmin(conversationId, userId);

        conversation.setName(request.getName().trim());

        return toResponse(conversation, userId);
    }

    // -----------------------------------------------------
    // ADD GROUP MEMBER
    // -----------------------------------------------------

    @Transactional
    public void addMember(
            Long conversationId,
            AddMemberRequest request,
            Long requesterId
    ) {
        Conversation conversation = findConversation(conversationId);
        requireGroup(conversation);
        requireOwnerOrAdmin(conversationId, requesterId);

        User newUser = findUser(request.getUserId());

        if (membershipRepository.existsByConversationIdAndUserId(
                conversationId,
                newUser.getId()
        )) {
            throw new IllegalArgumentException(
                    "User is already a member of this conversation"
            );
        }

        Long lowId = Math.min(requesterId, newUser.getId());
        Long highId = Math.max(requesterId, newUser.getId());
        requireFriendship(lowId, highId);

        ConversationMembership membership =
                new ConversationMembership();

        membership.setConversation(conversation);
        membership.setUser(newUser);
        membership.setJoinedAt(LocalDateTime.now());
        membership.setRole(ConversationRole.MEMBER.name());

        membershipRepository.save(membership);
        notificationService.createNotification(
                newUser.getId(),
                requesterId,
                "GROUP_MEMBER_ADDED",
                "Added to a group",
                "You were added to " + conversation.getName() + ".",
                conversationId
        );
    }

    // -----------------------------------------------------
    // REMOVE GROUP MEMBER
    // -----------------------------------------------------

    @Transactional
    public void removeMember(
            Long conversationId,
            Long targetUserId,
            Long requesterId
    ) {
        requireGroup(findConversation(conversationId));

        ConversationMembership requester =
                requireMembership(conversationId, requesterId);

        ConversationMembership target =
                requireMembership(conversationId, targetUserId);

        ConversationRole requesterRole = getRole(requester);
        ConversationRole targetRole = getRole(target);

        if (requesterId.equals(targetUserId)) {
            throw new IllegalArgumentException(
                    "Use the leave conversation endpoint instead"
            );
        }

        if (requesterRole == ConversationRole.OWNER) {
            membershipRepository.delete(target);
            return;
        }

        if (requesterRole == ConversationRole.ADMIN &&
                targetRole == ConversationRole.MEMBER) {
            membershipRepository.delete(target);
            return;
        }

        throw new AccessDeniedException(
                "You do not have permission to remove this member"
        );
    }

    // -----------------------------------------------------
    // CHANGE MEMBER ROLE
    // -----------------------------------------------------

    @Transactional
    public void changeMemberRole(
            Long conversationId,
            Long targetUserId,
            ChangeMemberRoleRequest request,
            Long requesterId
    ) {
        requireGroup(findConversation(conversationId));

        requireRole(
                conversationId,
                requesterId,
                ConversationRole.OWNER
        );

        ConversationMembership target =
                requireMembership(conversationId, targetUserId);

        ConversationRole requestedRole;

        try {
            requestedRole = ConversationRole.valueOf(
                    request.getRole().trim().toUpperCase()
            );
        } catch (Exception exception) {
            throw new IllegalArgumentException(
                    "Invalid role. Allowed roles: ADMIN, MEMBER"
            );
        }

        if (requestedRole == ConversationRole.OWNER ||
                getRole(target) == ConversationRole.OWNER) {
            throw new IllegalArgumentException(
                    "The owner's role cannot be changed"
            );
        }

        target.setRole(requestedRole.name());
        membershipRepository.save(target);
    }

    // -----------------------------------------------------
    // LEAVE GROUP
    // -----------------------------------------------------

    @Transactional
    public void leaveConversation(
            Long conversationId,
            Long userId
    ) {
        requireGroup(findConversation(conversationId));

        ConversationMembership membership =
                requireMembership(conversationId, userId);

        if (getRole(membership) == ConversationRole.OWNER) {
            throw new IllegalArgumentException(
                    "Owner cannot leave. Transfer ownership or delete the group."
            );
        }

        membershipRepository.delete(membership);
    }

    // -----------------------------------------------------
    // DELETE GROUP
    // -----------------------------------------------------

    @Transactional
    public void deleteConversation(
            Long conversationId,
            Long userId
    ) {
        Conversation conversation = findConversation(conversationId);
        requireGroup(conversation);

        requireRole(
                conversationId,
                userId,
                ConversationRole.OWNER
        );

        cleanupRepository.clearMessageReplies(conversationId);
        cleanupRepository.deleteReactions(conversationId);
        cleanupRepository.deleteMediaMetadata(conversationId);
        cleanupRepository.deleteMessages(conversationId);
        cleanupRepository.deleteMemberships(conversationId);

        conversationRepository.delete(conversation);
    }

    // -----------------------------------------------------
    // HELPERS
    // -----------------------------------------------------

    private void requireFriendship(Long lowId, Long highId) {
        if (!friendshipRepository
                .existsByUserLow_IdAndUserHigh_Id(lowId, highId)) {
            throw new AccessDeniedException(
                    "You can only start direct conversations with friends"
            );
        }
    }

    private void requireGroup(Conversation conversation) {
        if (conversation.getType() != ConversationType.GROUP) {
            throw new IllegalArgumentException(
                    "This operation is only available for group conversations"
            );
        }
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() ->
                        new UserNotFoundException(
                                "User not found with id: " + userId
                        )
                );
    }

    private Conversation findConversation(Long conversationId) {
        return conversationRepository.findById(conversationId)
                .orElseThrow(() ->
                        new ConversationNotFoundException(
                                "Conversation not found with id: " + conversationId
                        )
                );
    }

    private ConversationMembership requireMembership(
            Long conversationId,
            Long userId
    ) {
        return membershipRepository
                .findByConversationIdAndUserId(conversationId, userId)
                .orElseThrow(() ->
                        new AccessDeniedException(
                                "You are not a member of this conversation"
                        )
                );
    }

    private void requireOwnerOrAdmin(
            Long conversationId,
            Long userId
    ) {
        ConversationRole role = getRole(
                requireMembership(conversationId, userId)
        );

        if (role != ConversationRole.OWNER &&
                role != ConversationRole.ADMIN) {
            throw new AccessDeniedException(
                    "Only the owner or an admin can perform this action"
            );
        }
    }

    private void requireRole(
            Long conversationId,
            Long userId,
            ConversationRole requiredRole
    ) {
        if (getRole(requireMembership(conversationId, userId))
                != requiredRole) {
            throw new AccessDeniedException(
                    "Only the " + requiredRole.name() +
                            " can perform this action"
            );
        }
    }

    private ConversationRole getRole(
            ConversationMembership membership
    ) {
        try {
            return ConversationRole.valueOf(
                    membership.getRole().toUpperCase()
            );
        } catch (Exception exception) {
            throw new IllegalStateException(
                    "Invalid conversation role in database",
                    exception
            );
        }
    }


    private ConversationResponse toResponse(
            Conversation conversation,
            Long currentUserId
    ) {
        List<ConversationMemberResponse> members =
                membershipRepository.findByConversationId(
                                conversation.getId()
                        )
                        .stream()
                        .map(m -> new ConversationMemberResponse(
                                m.getUser().getId(),
                                m.getUser().getUsername()
                        ))
                        .toList();

        boolean canSend = true;
        boolean canCall = false;
        String displayName = conversation.getName();

        if (conversation.getType() == ConversationType.DIRECT) {

            Long lowId = conversation.getDirectUserLow().getId();
            Long highId = conversation.getDirectUserHigh().getId();

            Long peerId = currentUserId.equals(lowId)
                    ? highId
                    : lowId;

            displayName = members.stream()
                    .filter(m -> m.getId().equals(peerId))
                    .map(ConversationMemberResponse::getUsername)
                    .findFirst()
                    .orElse("Direct conversation");

            boolean friends =
                    friendshipRepository
                            .existsByUserLow_IdAndUserHigh_Id(
                                    lowId,
                                    highId
                            );

            canSend = friends;
            canCall = friends;
        }

        // Latest message preview.
        MessagePreviewResponse lastMessage =
                messageRepository
                        .findTopByConversation_IdOrderByCreatedAtDescIdDesc(
                                conversation.getId()
                        )
                        .map(message -> new MessagePreviewResponse(
                                message.getId(),
                                message.getSender().getId(),
                                message.getContent(),
                                message.getCreatedAt(),
                                mediaMetadataRepository.existsByMessageId(
                                        message.getId()
                                )
                        ))
                        .orElse(null);

        // Unread messages are based on the current user's receipts.
        long unreadCount =
                messageReceiptRepository
                        .countByUser_IdAndMessage_Conversation_IdAndStatusNot(
                                currentUserId,
                                conversation.getId(),
                                MessageReceiptStatus.READ
                        );

        return new ConversationResponse(
                conversation.getId(),
                displayName,
                conversation.getCreatedBy().getId(),
                conversation.getType().name(),
                members,
                canSend,
                canCall,
                lastMessage,
                unreadCount
        );
    }
}