package com.promise_jar.repository;

import com.promise_jar.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository
        extends JpaRepository<User, Long> {

    java.util.List<User> findTop10ByUsernameStartingWithIgnoreCaseAndIdNotOrderByUsernameAsc(String username, Long id);

    interface PublicAccount {
        Long getId();
        String getUsername();
        String getNickname();
    }

    java.util.List<PublicAccount> findByIdNotOrderByUsernameAsc(Long id);

    Optional<User> findByUsername(String username);

    boolean existsByUsername(String username);
}
