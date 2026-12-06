package com.hushtalk.repository;

import com.hushtalk.entity.MessageReceipt;
import com.hushtalk.entity.MessageReceiptStatus;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface MessageReceiptRepository
        extends JpaRepository<MessageReceipt, Long> {

    Optional<MessageReceipt> findByMessageIdAndUserId(
            Long messageId,
            Long userId
    );

    List<MessageReceipt> findByMessageIdOrderByUserIdAsc(
            Long messageId
    );

    long countByUser_IdAndMessage_Conversation_IdAndStatusNot(
            Long userId,
            Long conversationId,
            MessageReceiptStatus status
    );

    @Modifying(
            flushAutomatically = true,
            clearAutomatically = true
    )
    @Query("""
            UPDATE MessageReceipt receipt
            SET receipt.status = :deliveredStatus,
                receipt.deliveredAt = :now
            WHERE receipt.message.id = :messageId
              AND receipt.user.id = :userId
              AND receipt.status = :sentStatus
            """)
    int markDeliveredIfSent(
            @Param("messageId") Long messageId,
            @Param("userId") Long userId,
            @Param("sentStatus") MessageReceiptStatus sentStatus,
            @Param("deliveredStatus") MessageReceiptStatus deliveredStatus,
            @Param("now") LocalDateTime now
    );

    @Modifying(
            flushAutomatically = true,
            clearAutomatically = true
    )
    @Query("""
            UPDATE MessageReceipt receipt
            SET receipt.status = :readStatus,
                receipt.deliveredAt = COALESCE(receipt.deliveredAt, :now),
                receipt.readAt = COALESCE(receipt.readAt, :now)
            WHERE receipt.message.id = :messageId
              AND receipt.user.id = :userId
              AND receipt.status <> :readStatus
            """)
    int markReadIfNotAlreadyRead(
            @Param("messageId") Long messageId,
            @Param("userId") Long userId,
            @Param("readStatus") MessageReceiptStatus readStatus,
            @Param("now") LocalDateTime now
    );
}