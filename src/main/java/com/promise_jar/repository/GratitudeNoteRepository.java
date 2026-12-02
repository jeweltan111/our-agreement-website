package com.promise_jar.repository;

import com.promise_jar.model.GratitudeNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface GratitudeNoteRepository extends JpaRepository<GratitudeNote, Long> {
    List<GratitudeNote> findByPromiseId(Long id);
    Optional<GratitudeNote> findByPromiseIdAndAuthorId(Long promiseId, Long authorId);
}
