package com.promise_jar.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class JarPageController {
  @GetMapping({"/jar", "/jar/"})
  public String jar() { return "forward:/jar/index.html"; }
  @GetMapping({"/beach", "/beach/"})
  public String beach() { return "forward:/beach/index.html"; }
}
