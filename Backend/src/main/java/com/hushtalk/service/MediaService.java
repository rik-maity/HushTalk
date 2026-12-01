package com.hushtalk.service;

import com.hushtalk.dto.MediaMessageRequest;
import com.hushtalk.dto.MessageRequest;
import com.hushtalk.dto.MessageResponse;
import com.hushtalk.entity.MediaMetadata;
import com.hushtalk.entity.Message;
import com.hushtalk.repository.MediaMetadataRepository;
import com.hushtalk.repository.MessageRepository;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class MediaService {

    private final CloudinaryService cloudinaryService;
    private final MediaMetadataRepository mediaRepository;
    private final MessageRepository messageRepository;
    private final MessageService messageService;

    public MediaService(
            CloudinaryService cloudinaryService,
            MediaMetadataRepository mediaRepository,
            MessageRepository messageRepository,
            MessageService messageService
    ) {
        this.cloudinaryService = cloudinaryService;
        this.mediaRepository = mediaRepository;
        this.messageRepository = messageRepository;
        this.messageService = messageService;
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

        // Validate every file before creating the message
        // or uploading anything.
        for (var file : files) {
            cloudinaryService.validateFile(file);
        }

        MessageRequest messageRequest = new MessageRequest();

        // MessageService trims the content before persistence.
        // An empty string is valid for attachment-only messages.
        messageRequest.setContent(content.isEmpty() ? " " : content);

        messageRequest.setReplyToMessageId(
                request.getReplyToMessageId()
        );

        // Reuse existing membership, friendship, sender,
        // reply and receipt logic.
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

                metadata.setObjectKey(
                        uploaded.publicId()
                );

                metadata.setResourceType(
                        uploaded.resourceType()
                );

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

            // Return the message again, now including attachments.
            return messageService.toResponse(message);

        } catch (Exception exception) {

            // Cloudinary and PostgreSQL do not share a transaction.
            // Remove any already-uploaded resources if DB work fails.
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