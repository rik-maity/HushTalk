
package com.hushtalk.repository;

import com.hushtalk.entity.Friendship;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

public interface FriendshipRepository
        extends JpaRepository<Friendship, Long> {

    boolean existsByUserLow_IdAndUserHigh_Id(
            Long userLowId,
            Long userHighId
    );

    Optional<Friendship> findByUserLow_IdAndUserHigh_Id(
            Long userLowId,
            Long userHighId
    );

    @Query("""
        SELECT f
        FROM Friendship f
        JOIN FETCH f.userLow
        JOIN FETCH f.userHigh
        WHERE f.userLow.id = :userId
           OR f.userHigh.id = :userId
        ORDER BY f.createdAt DESC
    """)
    List<Friendship> findAllForUser(
            @Param("userId") Long userId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT friendship
        FROM Friendship friendship
        WHERE friendship.userLow.id = :userLowId
          AND friendship.userHigh.id = :userHighId
        """)
    Optional<Friendship> findByUserPairForUpdate(
            @Param("userLowId") Long userLowId,
            @Param("userHighId") Long userHighId
    );
}
