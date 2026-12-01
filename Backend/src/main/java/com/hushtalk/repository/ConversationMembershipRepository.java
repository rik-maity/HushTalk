
package com.hushtalk.repository;

import com.hushtalk.entity.ConversationMembership;

import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;

public interface ConversationMembershipRepository
        extends JpaRepository<ConversationMembership, Long> {


    // =====================================================
    // 1. CHECK CONVERSATION MEMBERSHIP
    // =====================================================

    boolean existsByConversationIdAndUserId(
            Long conversationId,
            Long userId
    );


    // =====================================================
    // 2. FIND MEMBERSHIPS BY CONVERSATION
    // =====================================================

    List<ConversationMembership> findByConversationId(
            Long conversationId
    );


    // =====================================================
    // 3. FIND MEMBERSHIPS BY USER
    // =====================================================

    List<ConversationMembership> findByUserId(
            Long userId
    );


    // =====================================================
    // 4. FIND SPECIFIC MEMBERSHIP
    // =====================================================

    Optional<ConversationMembership> findByConversationIdAndUserId(
            Long conversationId,
            Long userId
    );


    // =====================================================
    // 5. GET ALL CONVERSATION IDS FOR A USER
    // =====================================================

    @Query("""
            SELECT membership.conversation.id
            FROM ConversationMembership membership
            WHERE membership.user.id = :userId
            """)
    List<Long> findConversationIdsByUserId(
            @Param("userId") Long userId
    );


    // =====================================================
    // 6. GET ALL USER IDS IN A CONVERSATION
    // =====================================================

    @Query("""
            SELECT membership.user.id
            FROM ConversationMembership membership
            WHERE membership.conversation.id = :conversationId
            """)
    List<Long> findUserIdsByConversationId(
            @Param("conversationId") Long conversationId
    );

    @Modifying
    @Query(value = """
        INSERT INTO conversation_memberships
            (conversation_id, user_id, joined_at, role)
        VALUES
            (:conversationId, :userId, CURRENT_TIMESTAMP, 'MEMBER')
        ON CONFLICT (conversation_id, user_id)
        DO NOTHING
        """, nativeQuery = true)
    int insertMemberIfAbsent(
            @Param("conversationId") Long conversationId,
            @Param("userId") Long userId
    );
}