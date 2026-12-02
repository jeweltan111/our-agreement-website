package com.promise_jar.repository;

import com.promise_jar.model.GratitudePhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;

public interface GratitudePhotoRepository extends JpaRepository<GratitudePhoto, Long> {
    @Query("select p.id from GratitudePhoto p where p.note.id = :noteId order by p.id")
    List<Long> idsForNote(Long noteId);
    Optional<GratitudePhoto> findByIdAndNotePromiseId(Long id, Long promiseId);
}
