
package com.hushtalk.service;

import com.hushtalk.dto.*;
import com.hushtalk.entity.*;
import com.hushtalk.exception.ConversationNotFoundException;
import com.hushtalk.exception.UserNotFoundException;
import com.hushtalk.repository.*;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Objects;

@Service
public class MessageService {

    private final MessageRepository messageRepository;
    private final ConversationRepository conversationRepository;
    private final UserRepository userRepository;
    private final ConversationMembershipRepository membershipRepository;
    private final MessageReceiptService receiptService;
    private final FriendshipRepository friendshipRepository;
    private final MediaMetadataRepository mediaMetadataRepository;
    private final CloudinaryService cloudinaryService;

    public MessageService(
            MessageRepository messageRepository,
            ConversationRepository conversationRepository,
            UserRepository userRepository,
            ConversationMembershipRepository membershipRepository,
            MessageReceiptService receiptService,
            FriendshipRepository friendshipRepository,
            MediaMetadataRepository mediaMetadataRepository,
            CloudinaryService cloudinaryService
    ) {
        this.messageRepository = messageRepository;
        this.conversationRepository = conversationRepository;
        this.userRepository = userRepository;
        this.membershipRepository = membershipRepository;
        this.receiptService = receiptService;
        this.friendshipRepository = friendshipRepository;
        this.mediaMetadataRepository = mediaMetadataRepository;
        this.cloudinaryService = cloudinaryService;
    }

    // =====================================================
    // 1. CREATE MESSAGE
    // =====================================================

    @Transactional
    public MessageResponse createMessage(
            Long conversationId,
            MessageRequest request,
            Long userId
    ) {

        Conversation conversation =
                conversationRepository.findById(conversationId)
                        .orElseThrow(() ->
                                new ConversationNotFoundException(
                                        "Conversation not found with id: "
                                                + conversationId
                                )
                        );

        verifyMembership(conversationId, userId);

        // Serialize idempotent sends from the same user.
// This makes the subsequent clientMessageId lookup safe
// against concurrent requests.
        User sender;

        if (request.getClientMessageId() != null) {
            sender = userRepository.findByIdForUpdate(userId)
                    .orElseThrow(() ->
                            new UserNotFoundException(
                                    "User not found with id: " + userId
                            )
                    );
        } else {
            sender = userRepository.findById(userId)
                    .orElseThrow(() ->
                            new UserNotFoundException(
                                    "User not found with id: " + userId
                            )
                    );
        }

        String normalizedContent = request.getContent().trim();

        // -------------------------------------------------
        // IDEMPOTENCY CHECK
        // -------------------------------------------------

        if (request.getClientMessageId() != null) {

            var existingMessage =
                    messageRepository
                            .findBySender_IdAndClientMessageId(
                                    userId,
                                    request.getClientMessageId()
                            );

            if (existingMessage.isPresent()) {

                Message previous = existingMessage.get();

                boolean sameRequest =
                        Objects.equals(
                                previous.getConversation().getId(),
                                conversationId
                        )
                                && Objects.equals(
                                previous.getContent(),
                                normalizedContent
                        )
                                && Objects.equals(
                                previous.getReplyToMessage() == null
                                        ? null
                                        : previous.getReplyToMessage().getId(),
                                request.getReplyToMessageId()
                        );

                if (!sameRequest) {
                    throw new IllegalArgumentException(
                            "This client message ID was already used for a different message"
                    );
                }

                return toResponse(previous);
            }
        }

        // -------------------------------------------------
        // FRIENDSHIP VALIDATION
        // -------------------------------------------------

        if (conversation.getType() == ConversationType.DIRECT) {

            Long lowId = conversation.getDirectUserLow().getId();
            Long highId = conversation.getDirectUserHigh().getId();

            boolean stillFriends =
                    friendshipRepository
                            .findByUserPairForUpdate(lowId, highId)
                            .isPresent();

            if (!stillFriends) {
                throw new AccessDeniedException(
                        "You can no longer send messages because this user is not your friend"
                );
            }
        }

        // -------------------------------------------------
        // SENDER
        // -------------------------------------------------
        // -------------------------------------------------
        // CREATE MESSAGE
        // -------------------------------------------------

        Message message = new Message();

        message.setConversation(conversation);
        message.setSender(sender);
        message.setContent(normalizedContent);
        message.setCreatedAt(LocalDateTime.now());
        message.setClientMessageId(request.getClientMessageId());

        // -------------------------------------------------
        // REPLY
        // -------------------------------------------------

        if (request.getReplyToMessageId() != null) {

            Message replyToMessage =
                    messageRepository.findByIdAndConversationId(
                            request.getReplyToMessageId(),
                            conversationId
                    ).orElseThrow(() ->
                            new IllegalArgumentException(
                                    "Reply message not found in this conversation"
                            )
                    );

            message.setReplyToMessage(replyToMessage);
        }

        // -------------------------------------------------
        // PERSIST
        // -------------------------------------------------

        Message savedMessage = messageRepository.save(message);

        // Create one pending receipt for every recipient.
        receiptService.createPendingReceipts(
                savedMessage,
                userId
        );

        return toResponse(savedMessage);
    }

    // =====================================================
    // 2. RECOVER EXISTING MESSAGE AFTER DUPLICATE KEY RACE
    // =====================================================

    @Transactional(readOnly = true)
    public MessageResponse findExistingClientMessage(
            Long conversationId,
            MessageRequest request,
            Long userId
    ) {

        if (request == null
                || request.getClientMessageId() == null) {
            return null;
        }

        verifyMembership(conversationId, userId);

        User sender;

        if (request.getClientMessageId() != null) {
            sender = userRepository.findByIdForUpdate(userId)
                    .orElseThrow(() ->
                            new UserNotFoundException(
                                    "User not found with id: " + userId
                            )
                    );
        } else {
            sender = userRepository.findById(userId)
                    .orElseThrow(() ->
                            new UserNotFoundException(
                                    "User not found with id: " + userId
                            )
                    );
        }

        String normalizedContent = request.getContent().trim();

        return messageRepository
                .findBySender_IdAndClientMessageId(
                        userId,
                        request.getClientMessageId()
                )
                .filter(message ->
                        Objects.equals(
                                message.getConversation().getId(),
                                conversationId
                        )
                                && Objects.equals(
                                message.getContent(),
                                normalizedContent
                        )
                                && Objects.equals(
                                message.getReplyToMessage() == null
                                        ? null
                                        : message.getReplyToMessage().getId(),
                                request.getReplyToMessageId()
                        )
                )
                .map(this::toResponse)
                .orElse(null);
    }

    // =====================================================
    // 3. OFFSET PAGINATION
    // =====================================================

    @Transactional(readOnly = true)
    public Page<MessageResponse> getMessages(
            Long conversationId,
            Pageable pageable,
            Long userId
    ) {

        verifyMembership(conversationId, userId);

        return messageRepository
                .findByConversationIdOrderByCreatedAtDescIdDesc(
                        conversationId,
                        pageable
                )
                .map(this::toResponse);
    }

    // =====================================================
    // 4. CURSOR PAGINATION
    // =====================================================

    @Transactional(readOnly = true)
    public MessagePageResponse getMessagesByCursor(
            Long conversationId,
            String cursor,
            int limit,
            Long userId
    ) {

        verifyMembership(conversationId, userId);

        if (limit < 1 || limit > 100) {
            throw new IllegalArgumentException(
                    "Limit must be between 1 and 100"
            );
        }

        Pageable pageable = PageRequest.of(0, limit + 1);

        List<Message> messages;

        if (cursor == null || cursor.isBlank()) {

            messages = messageRepository.findLatestMessages(
                    conversationId,
                    pageable
            );

        } else {

            MessageCursor decodedCursor = decodeCursor(cursor);

            messages = messageRepository.findOlderMessages(
                    conversationId,
                    decodedCursor.getCreatedAt(),
                    decodedCursor.getMessageId(),
                    pageable
            );
        }

        boolean hasMore = messages.size() > limit;

        if (hasMore) {
            messages = messages.subList(0, limit);
        }

        List<MessageResponse> responses = messages.stream()
                .map(this::toResponse)
                .toList();

        String nextCursor = null;

        if (hasMore && !messages.isEmpty()) {

            Message lastMessage = messages.get(messages.size() - 1);

            nextCursor = encodeCursor(
                    lastMessage.getCreatedAt(),
                    lastMessage.getId()
            );
        }

        return new MessagePageResponse(
                responses,
                nextCursor,
                hasMore
        );
    }

    // =====================================================
    // 5. MEMBERSHIP VALIDATION
    // =====================================================

    private void verifyMembership(
            Long conversationId,
            Long userId
    ) {

        if (!conversationRepository.existsById(conversationId)) {
            throw new ConversationNotFoundException(
                    "Conversation not found with id: " + conversationId
            );
        }

        boolean isMember =
                membershipRepository.existsByConversationIdAndUserId(
                        conversationId,
                        userId
                );

        if (!isMember) {
            throw new AccessDeniedException(
                    "You are not a member of this conversation"
            );
        }
    }

    // =====================================================
    // 6. CURSOR ENCODING
    // =====================================================

    private String encodeCursor(
            LocalDateTime createdAt,
            Long messageId
    ) {

        String raw = createdAt + "|" + messageId;

        return Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(
                        raw.getBytes(StandardCharsets.UTF_8)
                );
    }

    private MessageCursor decodeCursor(String cursor) {

        try {

            byte[] decoded = Base64.getUrlDecoder().decode(cursor);

            String raw = new String(
                    decoded,
                    StandardCharsets.UTF_8
            );

            int separator = raw.lastIndexOf("|");

            if (separator <= 0) {
                throw new IllegalArgumentException("Invalid cursor");
            }

            LocalDateTime createdAt = LocalDateTime.parse(
                    raw.substring(0, separator)
            );

            Long messageId = Long.parseLong(
                    raw.substring(separator + 1)
            );

            return new MessageCursor(createdAt, messageId);

        } catch (Exception exception) {

            throw new IllegalArgumentException(
                    "Invalid cursor",
                    exception
            );
        }
    }

    // =====================================================
    // 7. MESSAGE RESPONSE
    // =====================================================

    @Transactional(readOnly = true)
    public MessageResponse toResponse(Message message) {

        Message reply = message.getReplyToMessage();

        List<MediaAttachmentResponse> attachments =
                mediaMetadataRepository.findByMessageId(
                                message.getId()
                        )
                        .stream()
                        .map(media -> new MediaAttachmentResponse(
                                media.getId(),
                                media.getFileName(),
                                media.getContentType(),
                                media.getFileSize(),
                                media.getResourceType(),
                                media.getResourceType() == null
                                        ? null
                                        : cloudinaryService.generateSignedUrl(
                                        media.getObjectKey(),
                                        media.getResourceType()
                                ),
                                media.getCreatedAt()
                        ))
                        .toList();

        return new MessageResponse(
                message.getId(),
                message.getConversation().getId(),
                message.getSender().getId(),
                message.getContent(),
                message.getCreatedAt(),
                message.getClientMessageId(),

                reply != null ? reply.getId() : null,
                reply != null ? reply.getContent() : null,
                reply != null ? reply.getSender().getId() : null,

                attachments
        );
    }
}
