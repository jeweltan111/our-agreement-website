package com.promise_jar.controller;

import com.promise_jar.model.*;
import com.promise_jar.repository.*;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.io.IOException;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/promises/{id}/gratitude")
public class GratitudeController {
    private final PromiseRepository promises;
    private final GratitudeNoteRepository notes;
    private final GratitudePhotoRepository photos;

    public GratitudeController(PromiseRepository promises, GratitudeNoteRepository notes, GratitudePhotoRepository photos) {
        this.promises = promises;
        this.notes = notes;
        this.photos = photos;
    }

    record Contribution(String nickname, boolean mine, String message, boolean signed, int revision, List<Long> photos) {}
    record Letter(String title, boolean completed, List<Contribution> entries) {}

    private Letter letter(Promise wish, Long me) {
        var saved = notes.findByPromiseId(wish.getId());
        List<User> participants = new ArrayList<>();
        participants.add(wish.getCreator());
        if (wish.getLinkedUserId() != null) participants.add(wish.getPartner().getLinkedUser());
        var entries = participants.stream().map(user -> {
            var note = saved.stream().filter(n -> user.getId().equals(n.getAuthor().getId())).findFirst();
            return note.map(n -> new Contribution(user.getNickname(), user.getId().equals(me), n.getMessage(),
                        n.isSigned(), n.getRevision(), photos.idsForNote(n.getId())))
                    .orElseGet(() -> new Contribution(user.getNickname(), user.getId().equals(me), "", false, 0, List.of()));
        }).toList();
        return new Letter(wish.getTitle(), wish.getStatus() == PromiseStatus.COMPLETED, entries);
    }

    private ResponseEntity<?> error(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message));
    }

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<?> read(@PathVariable Long id, HttpSession session) {
        Long me = (Long) session.getAttribute("USER_ID");
        if (me == null) return error(HttpStatus.UNAUTHORIZED, "请先登录");
        var wish = promises.findById(id).filter(p -> p.visibleTo(me)).orElse(null);
        return wish == null ? ResponseEntity.notFound().build() : ResponseEntity.ok(letter(wish, me));
    }

    private record Image(String contentType, byte[] bytes) {}

    private Image readPhoto(MultipartFile file) throws IOException {
        if (file.isEmpty() || file.getSize() > 4L * 1024 * 1024) throw new IOException();
        byte[] bytes = file.getBytes();
        try (var input = new MemoryCacheImageInputStream(new java.io.ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw new IOException();
            var reader = readers.next();
            try {
                reader.setInput(input);
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (!Set.of("jpeg", "png").contains(format)) throw new IOException();
                int w = reader.getWidth(0), h = reader.getHeight(0);
                if (w <= 0 || h <= 0 || (long) w * h > 32_000_000L) throw new IOException();
                var params = reader.getDefaultReadParam();
                int sample = Math.max(1, Math.max(w, h) / 512);
                params.setSourceSubsampling(sample, sample, 0, 0);
                reader.read(0, params);
                return new Image("image/" + format, bytes);
            } finally { reader.dispose(); }
        }
    }

    @PostMapping(headers = "X-Requested-With=PromiseJar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<?> save(@PathVariable Long id, @RequestParam String message,
            @RequestParam boolean sign, @RequestParam int revision,
            @RequestParam(required = false, defaultValue = "") List<Long> remove,
            @RequestParam(name = "photos", required = false) List<MultipartFile> files, HttpSession session) {
        Long me = (Long) session.getAttribute("USER_ID");
        if (me == null) return error(HttpStatus.UNAUTHORIZED, "请先登录");
        var wish = promises.lockById(id).filter(p -> p.visibleTo(me)).orElse(null);
        if (wish == null) return ResponseEntity.notFound().build();
        if (wish.getStatus() == PromiseStatus.COMPLETED) return ResponseEntity.ok(letter(wish, me));
        if (message.length() > 3000) return error(HttpStatus.BAD_REQUEST, "感谢文字最多 3000 字");
        var note = notes.findByPromiseIdAndAuthorId(id, me).orElseGet(GratitudeNote::new);
        if (revision != note.getRevision()) return error(HttpStatus.CONFLICT, "这份留言已经更新，请重新打开感谢信再修改");
        var existing = note.getId() == null ? List.<Long>of() : photos.idsForNote(note.getId());
        var removed = new HashSet<>(remove);
        if (!existing.containsAll(removed)) return error(HttpStatus.BAD_REQUEST, "请选择自己上传的照片");
        if (files == null) files = List.of();
        if (existing.size() - removed.size() + files.size() > 4) return error(HttpStatus.BAD_REQUEST, "每个人最多可留下 4 张照片");
        List<Image> images = new ArrayList<>();
        try {
            for (var file : files) images.add(readPhoto(file));
        } catch (IOException | IllegalArgumentException invalid) {
            return error(HttpStatus.BAD_REQUEST, "请选择可打开的 JPG 或 PNG 照片，每张最多 4 MB、3200 万像素");
        }
        note.setPromise(wish);
        note.setAuthor(me.equals(wish.authorId()) ? wish.getCreator() : wish.getPartner().getLinkedUser());
        note.setMessage(message.strip());
        note.setSigned(sign);
        note.setRevision(note.getRevision() + 1);
        notes.save(note);
        photos.deleteAllById(removed);
        for (var image : images) {
            var photo = new GratitudePhoto();
            photo.setNote(note);
            photo.setContentType(image.contentType());
            photo.setImage(image.bytes());
            photos.save(photo);
        }
        var current = letter(wish, me);
        if (current.entries().stream().allMatch(Contribution::signed)) {
            wish.setStatus(PromiseStatus.COMPLETED);
            wish.setCompletedAt(LocalDateTime.now().truncatedTo(ChronoUnit.MICROS));
            return ResponseEntity.ok(new Letter(current.title(), true, current.entries()));
        }
        return ResponseEntity.ok(current);
    }

    @GetMapping("/photos/{photoId}")
    @Transactional(readOnly = true)
    public ResponseEntity<?> photo(@PathVariable Long id, @PathVariable Long photoId, HttpSession session) {
        Long me = (Long) session.getAttribute("USER_ID");
        if (me == null) return error(HttpStatus.UNAUTHORIZED, "请先登录");
        if (promises.findById(id).filter(p -> p.visibleTo(me)).isEmpty()) return ResponseEntity.notFound().build();
        return photos.findByIdAndNotePromiseId(photoId, id)
                .map(p -> ResponseEntity.ok().cacheControl(CacheControl.noStore())
                        .contentType(MediaType.parseMediaType(p.getContentType())).body(p.getImage()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
