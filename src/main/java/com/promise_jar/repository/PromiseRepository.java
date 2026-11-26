package com.promise_jar.repository;

import com.promise_jar.model.Promise;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PromiseRepository
    extends JpaRepository<Promise, Long> {

  List<Promise> findByCreatorId(Long creatorId);

  List<Promise> findByCreatorIdAndEraKeyOrderByCreatedAtAscIdAsc(Long creatorId, String eraKey);

  Optional<Promise> findByCreatorIdAndClientRequestId(Long creatorId, String clientRequestId);

}
