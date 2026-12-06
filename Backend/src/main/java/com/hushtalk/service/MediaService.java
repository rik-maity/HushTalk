
package com.hushtalk.service;

import com.hushtalk.dto.MediaMessageRequest;
import com.hushtalk.dto.MessageRequest;
import com.hushtalk.dto.MessageResponse;
import com.hushtalk.entity.MediaMetadata;
import com.hushtalk.entity.Message;
import com.hushtalk.exception.UserNotFoundException;
import com.hushtalk.repository.ConversationMembershipRepository;
import com.hushtalk.repository.MediaMetadataRepository;
import com.hushtalk.repository.MessageRepository;
import com.hushtalk.repository.UserRepository;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Service
public class MediaService {

    private final CloudinaryService cloudinaryService;
    private final MediaMetadataRepository mediaRepository;
    private final MessageRepository messageRepository;
    private final MessageService messageService;
    private final ConversationMembershipRepository membershipRepository;
    private final UserRepository userRepository;

    public MediaService(
            CloudinaryService cloudinaryService,
            MediaMetadataRepository mediaRepository,
            MessageRepository messageRepository,
            MessageService messageService,
            ConversationMembershipRepository membershipRepository,
            UserRepository userRepository
    ) {
        this.cloudinaryService = cloudinaryService;
        this.mediaRepository = mediaRepository;
        this.messageRepository = messageRepository;
        this.messageService = messageService;
        this.membershipRepository = membershipRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public MessageResponse uploadMessage(
            Long conversationId,
            Long userId,
            MediaMessageRequest request
    ) {
        List<org.springframework.web.multipart.MultipartFile> files =
                request.getFiles() == null
                        ? List.of()
                        : request.getFiles();

        String content = request.getContent() == null
                ? ""
                : request.getContent().trim();

        if (files.size() > 10) {
            throw new IllegalArgumentException(
                    "Maximum 10 attachments are allowed per message"
            );
        }

        if (content.isEmpty() && files.isEmpty()) {
            throw new IllegalArgumentException(
                    "A message must contain text or at least one attachment"
            );
        }

        // Verify membership before looking up an idempotency key.
        if (!membershipRepository.existsByConversationIdAndUserId(
                conversationId,
                userId
        )) {
            throw new AccessDeniedException(
                    "You are not a member of this conversation"
            );
        }

        // Validate every file before creating the message
        // or uploading anything.
        for (var file : files) {
            cloudinaryService.validateFile(file);
        }

        String clientMessageId = request.getClientMessageId();

        // Serialize media retries using the same database lock
        // used by MessageService for text-message idempotency.
        if (clientMessageId != null) {
            userRepository.findByIdForUpdate(userId)
                    .orElseThrow(() ->
                            new UserNotFoundException(
                                    "User not found with id: " + userId
                            )
                    );

            var existingMessage =
                    messageRepository.findBySender_IdAndClientMessageId(
                            userId,
                            clientMessageId
                    );

            if (existingMessage.isPresent()) {
                Message existing = existingMessage.get();

                Long existingReplyId =
                        existing.getReplyToMessage() == null
                                ? null
                                : existing.getReplyToMessage().getId();

                boolean sameRequest =
                        Objects.equals(
                                existing.getConversation().getId(),
                                conversationId
                        )
                                && Objects.equals(
                                existing.getContent(),
                                content
                        )
                                && Objects.equals(
                                existingReplyId,
                                request.getReplyToMessageId()
                        );

                if (!sameRequest) {
                    throw new IllegalArgumentException(
                            "This client message ID was already used for a different message"
                    );
                }

                // A committed media message already has its attachments.
                // Return it instead of uploading those files again.
                if (mediaRepository.existsByMessageId(existing.getId())) {
                    return messageService.toResponse(existing);
                }

                // Do not attach files to an existing text-only message
                // that happens to have the same client message ID.
                throw new IllegalArgumentException(
                        "This client message ID already belongs to a message without media"
                );
            }
        }

        MessageRequest messageRequest = new MessageRequest();

        // MessageService trims content before persistence.
        // An empty string is valid for attachment-only messages.
        messageRequest.setContent(content.isEmpty() ? " " : content);

        messageRequest.setReplyToMessageId(
                request.getReplyToMessageId()
        );

        messageRequest.setClientMessageId(clientMessageId);

        // Reuse existing membership, friendship, sender,
        // reply, idempotency and receipt logic.
        MessageResponse baseMessage =
                messageService.createMessage(
                        conversationId,
                        messageRequest,
                        userId
                );

        List<CloudinaryService.UploadedMedia> uploadedAssets =
                new ArrayList<>();

        try {
            Message message = messageRepository.findById(
                    baseMessage.getId()
            ).orElseThrow(() ->
                    new IllegalStateException(
                            "Created message could not be found"
                    )
            );

            for (var file : files) {
                CloudinaryService.UploadedMedia uploaded =
                        cloudinaryService.upload(
                                file,
                                conversationId
                        );

                uploadedAssets.add(uploaded);

                MediaMetadata metadata = new MediaMetadata();

                metadata.setMessage(message);
                metadata.setObjectKey(uploaded.publicId());
                metadata.setResourceType(uploaded.resourceType());

                String originalName = Paths.get(
                        file.getOriginalFilename() == null
                                ? "attachment"
                                : file.getOriginalFilename()
                ).getFileName().toString();

                metadata.setFileName(originalName);

                metadata.setContentType(
                        cloudinaryService.detectContentType(file)
                );

                metadata.setFileSize(file.getSize());
                metadata.setCreatedAt(LocalDateTime.now());

                mediaRepository.save(metadata);
            }

            return messageService.toResponse(message);

        } catch (Exception exception) {
            // Cloudinary and PostgreSQL do not share a transaction.
            // Remove uploaded resources if database work fails.
            for (CloudinaryService.UploadedMedia uploaded : uploadedAssets) {
                try {
                    cloudinaryService.delete(
                            uploaded.publicId(),
                            uploaded.resourceType()
                    );
                } catch (Exception cleanupException) {
                    exception.addSuppressed(cleanupException);
                }
            }

            throw new RuntimeException(
                    "Could not complete media message upload",
                    exception
            );
        }
    }

    @Transactional
    public void deleteMedia(
            Long mediaId,
            Long userId
    ) {
        MediaMetadata metadata = mediaRepository.findById(mediaId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Media attachment not found"
                        )
                );

        Message message = metadata.getMessage();

        // Only the original sender can delete an attachment.
        if (!message.getSender().getId().equals(userId)) {
            throw new AccessDeniedException(
                    "You cannot delete another user's attachment"
            );
        }

        cloudinaryService.delete(
                metadata.getObjectKey(),
                metadata.getResourceType()
        );

        mediaRepository.delete(metadata);
    }
}
