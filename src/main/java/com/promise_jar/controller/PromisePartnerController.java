package com.promise_jar.controller;

import com.promise_jar.model.PartnerType;
import com.promise_jar.model.PromisePartner;
import com.promise_jar.model.User;
import com.promise_jar.repository.PromisePartnerRepository;
import com.promise_jar.repository.UserRepository;
import com.promise_jar.repository.PromiseRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.servlet.http.HttpSession;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/partners")
@Tag(name = "约定对象管理", description = "管理用户创建的约定对象")
public class PromisePartnerController {

  private final PromisePartnerRepository partnerRepository;
  private final UserRepository userRepository;

  private final PromiseRepository promises;

  public PromisePartnerController(
      PromisePartnerRepository partnerRepository,
      UserRepository userRepository, PromiseRepository promises) {
    this.promises = promises;
    this.partnerRepository = partnerRepository;
    this.userRepository = userRepository;
  }

  /**
   * 获取当前登录用户 ID
   */
  private Long getCurrentUserId(HttpSession session) {
    Object userId = session.getAttribute("USER_ID");

    if (userId instanceof Number) {
      return ((Number) userId).longValue();
    }

    return null;
  }

  /**
   * 统一构建错误响应
   */
  private ResponseEntity<Map<String, Object>> error(
      HttpStatus status,
      String message) {
    Map<String, Object> result = new HashMap<>();
    result.put("success", false);
    result.put("message", message);

    return ResponseEntity.status(status).body(result);
  }

  /**
   * 转换为安全的响应数据。
   * 不直接返回完整的 User 实体，避免暴露密码等信息。
   */
  private Map<String, Object> toResponse(PromisePartner partner) {
    Map<String, Object> result = new HashMap<>();

    result.put("id", partner.getId());
    result.put("name", partner.getName());
    result.put("type", partner.getType());

    if (partner.getLinkedUser() != null) {
      result.put("linkedUserId", partner.getLinkedUser().getId());
      result.put("linkedUserNickname",
          partner.getLinkedUser().getNickname());
    } else {
      result.put("linkedUserId", null);
      result.put("linkedUserNickname", null);
    }

    return result;
  }

  public record Binding(long id, String name) {}

  public record DirectoryEntry(Long accountId, String username, String name, PartnerType type,
                               List<Binding> bindings, long total, long completed) {
    DirectoryEntry withTally(PromiseRepository.PartnerTally tally) {
      return new DirectoryEntry(accountId, username, name, type, bindings,
          total + tally.getTotal(), completed + tally.getCompleted());
    }
  }

  @GetMapping("/directory")
  @org.springframework.transaction.annotation.Transactional(readOnly = true)
  @Operation(summary = "查看愿望对象和与我共同许下的愿望数")
  public ResponseEntity<?> directory(HttpSession session) {
    Long me = getCurrentUserId(session);
    if (me == null) return error(HttpStatus.UNAUTHORIZED, "请先登录");

    Map<Long, DirectoryEntry> accounts = new LinkedHashMap<>();
    Map<Long, DirectoryEntry> characters = new LinkedHashMap<>();
    for (var account : userRepository.findByIdNotOrderByUsernameAsc(me)) {
      accounts.put(account.getId(), new DirectoryEntry(account.getId(), account.getUsername(),
          account.getNickname(), PartnerType.USER, new ArrayList<>(), 0, 0));
    }
    for (var partner : partnerRepository.findByOwnerId(me)) {
      var binding = new Binding(partner.getId(), partner.getName());
      if (partner.getLinkedUser() == null) {
        characters.put(partner.getId(), new DirectoryEntry(null, null, partner.getName(),
            partner.getType(), List.of(binding), 0, 0));
      } else {
        var entry = accounts.get(partner.getLinkedUser().getId());
        if (entry != null) entry.bindings().add(binding);
      }
    }
    for (var tally : promises.tallyByPartner(me)) {
      if (tally.getAccountId() == null) {
        characters.computeIfPresent(tally.getPartnerId(), (id, entry) -> entry.withTally(tally));
      } else {
        Long peer = me.equals(tally.getCreatorId()) ? tally.getAccountId() : tally.getCreatorId();
        accounts.computeIfPresent(peer, (id, entry) -> entry.withTally(tally));
      }
    }
    var rows = new ArrayList<>(accounts.values());
    rows.addAll(characters.values());
    rows.sort(Comparator.comparingLong(DirectoryEntry::total).reversed()
        .thenComparing(entry -> entry.bindings().isEmpty())
        .thenComparing(DirectoryEntry::name));
    return ResponseEntity.ok(rows);
  }

  @GetMapping("/accounts")
  public ResponseEntity<?> searchAccounts(@RequestParam String username, HttpSession session) {
    Long me = getCurrentUserId(session);
    if (me == null) return error(HttpStatus.UNAUTHORIZED, "请先登录");
    if (username.isBlank() || username.length() > 50) return ResponseEntity.ok(List.of());
    var matches = userRepository.findTop10ByUsernameStartingWithIgnoreCaseAndIdNotOrderByUsernameAsc(username.trim(), me);
    return ResponseEntity.ok(matches.stream().map(user -> Map.of(
        "id", user.getId(), "username", user.getUsername(), "nickname", user.getNickname())).toList());
  }

  /**
   * 创建约定对象
   *
   * POST /api/partners
   */
  @PostMapping
  @Operation(summary = "创建约定对象")
  public ResponseEntity<?> createPartner(
      @RequestBody Map<String, String> request,
      HttpSession session) {
    Long userId = getCurrentUserId(session);

    if (userId == null) {
      return error(HttpStatus.UNAUTHORIZED, "请先登录");
    }

    User owner = userRepository.findById(userId).orElse(null);

    if (owner == null) {
      return error(HttpStatus.UNAUTHORIZED, "用户不存在，请重新登录");
    }

    String name = request.get("name");
    String typeText = request.get("type");

    if (name == null || name.trim().isEmpty()) {
      return error(HttpStatus.BAD_REQUEST, "约定对象名称不能为空");
    }

    if (name.trim().length() > 100) {
      return error(HttpStatus.BAD_REQUEST, "名称不能超过100个字符");
    }

    if (typeText == null || typeText.trim().isEmpty()) {
      return error(HttpStatus.BAD_REQUEST, "请指定约定对象类型");
    }

    PartnerType type;

    try {
      type = PartnerType.valueOf(typeText.trim().toUpperCase());
    } catch (IllegalArgumentException e) {
      return error(
          HttpStatus.BAD_REQUEST,
          "对象类型不正确，可选值为 USER、CHARACTER、CUSTOM");
    }

    User linked = null;
    if (type == PartnerType.USER) {
      try {
        linked = userRepository.findById(Long.parseLong(request.get("linkedUserId"))).orElse(null);
      } catch (NumberFormatException invalid) {
        return error(HttpStatus.BAD_REQUEST, "请选择一个已有账号");
      }
      if (linked == null || userId.equals(linked.getId())) {
        return error(HttpStatus.BAD_REQUEST, "请选择另一个已有账号");
      }
    }

    PromisePartner partner = new PromisePartner();

    partner.setOwner(owner);
    partner.setName(name.trim());
    partner.setType(type);
    partner.setLinkedUser(linked);

    PromisePartner saved = partnerRepository.save(partner);

    return ResponseEntity
        .status(HttpStatus.CREATED)
        .body(toResponse(saved));
  }

  /**
   * 查看当前用户创建的所有约定对象
   *
   * GET /api/partners
   */
  @GetMapping
  @Operation(summary = "查看我的约定对象列表")
  public ResponseEntity<?> getMyPartners(HttpSession session) {
    Long userId = getCurrentUserId(session);

    if (userId == null) {
      return error(HttpStatus.UNAUTHORIZED, "请先登录");
    }

    List<Map<String, Object>> result = partnerRepository.findByOwnerId(userId)
        .stream()
        .map(this::toResponse)
        .toList();

    return ResponseEntity.ok(result);
  }

  /**
   * 查看单个约定对象
   *
   * GET /api/partners/{id}
   */
  @GetMapping("/{id}")
  @Operation(summary = "查看单个约定对象")
  public ResponseEntity<?> getPartner(
      @PathVariable Long id,
      HttpSession session) {
    Long userId = getCurrentUserId(session);

    if (userId == null) {
      return error(HttpStatus.UNAUTHORIZED, "请先登录");
    }

    PromisePartner partner = partnerRepository
        .findByIdAndOwnerId(id, userId)
        .orElse(null);

    if (partner == null) {
      return error(
          HttpStatus.NOT_FOUND,
          "约定对象不存在，或你没有查看权限");
    }

    return ResponseEntity.ok(toResponse(partner));
  }

  /**
   * 修改约定对象名称
   *
   * PUT /api/partners/{id}
   */
  @PutMapping("/{id}")
  @Operation(summary = "修改约定对象")
  public ResponseEntity<?> updatePartner(
      @PathVariable Long id,
      @RequestBody Map<String, String> request,
      HttpSession session) {
    Long userId = getCurrentUserId(session);

    if (userId == null) {
      return error(HttpStatus.UNAUTHORIZED, "请先登录");
    }

    PromisePartner partner = partnerRepository
        .findByIdAndOwnerId(id, userId)
        .orElse(null);

    if (partner == null) {
      return error(
          HttpStatus.NOT_FOUND,
          "约定对象不存在，或你没有修改权限");
    }

    String name = request.get("name");

    if (name == null || name.trim().isEmpty()) {
      return error(HttpStatus.BAD_REQUEST, "名称不能为空");
    }

    if (name.trim().length() > 100) {
      return error(HttpStatus.BAD_REQUEST, "名称不能超过100个字符");
    }

    partner.setName(name.trim());

    PromisePartner saved = partnerRepository.save(partner);

    return ResponseEntity.ok(toResponse(saved));
  }

  /**
   * 删除约定对象
   *
   * DELETE /api/partners/{id}
   */
  @DeleteMapping("/{id}")
  @Operation(summary = "删除约定对象")
  public ResponseEntity<?> deletePartner(
      @PathVariable Long id,
      HttpSession session) {
    Long userId = getCurrentUserId(session);

    if (userId == null) {
      return error(HttpStatus.UNAUTHORIZED, "请先登录");
    }

    PromisePartner partner = partnerRepository
        .findByIdAndOwnerId(id, userId)
        .orElse(null);

    if (partner == null) {
      return error(
          HttpStatus.NOT_FOUND,
          "约定对象不存在，或你没有删除权限");
    }

    try {
      partnerRepository.delete(partner);
    } catch (DataIntegrityViolationException inUse) {
      return error(
          HttpStatus.CONFLICT,
          "这个对象已有珍藏的愿望，暂时不能删除；愿望和对象已保留。");
    }

    Map<String, Object> result = new HashMap<>();
    result.put("success", true);
    result.put("message", "约定对象已删除");

    return ResponseEntity.ok(result);
  }
}
