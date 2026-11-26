package com.promise_jar;

import org.springframework.boot.SpringApplication;

/** Local account preview only; normal startup keeps the existing MySQL configuration. */
public class AccountPreviewApplication {
  public static void main(String[] args) {
    var app = new SpringApplication(PromiseJarApplication.class);
    app.setAdditionalProfiles("account-preview");
    app.run(args);
  }
}
