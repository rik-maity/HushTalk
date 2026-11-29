package com.hushtalk.repository;

import com.hushtalk.entity.OAuthAccount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface OAuthAccountRepository
        extends JpaRepository<OAuthAccount, Long> {

    Optional<OAuthAccount> findByProviderAndProviderSubject(
            String provider,
            String providerSubject
    );

    boolean existsByProviderAndProviderSubject(
            String provider,
            String providerSubject
    );

    boolean existsByUserIdAndProvider(
            Long userId,
            String provider
    );
}