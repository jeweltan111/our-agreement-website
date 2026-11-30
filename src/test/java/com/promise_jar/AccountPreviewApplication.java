package com.promise_jar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import java.awt.Desktop;
import java.net.URI;
import java.util.Arrays;

/** Local launcher; MySQL mode keeps the existing database configuration. */
public class AccountPreviewApplication {
  public static void main(String[] args) {
    var app = new SpringApplication(PromiseJarApplication.class);
    boolean mysql = Arrays.asList(args).contains("--promisejar.preview.database=mysql");
    if (!mysql) app.setAdditionalProfiles("account-preview");
    app.setHeadless(false);
    app.addListeners((ApplicationListener<ApplicationReadyEvent>) event -> {
      String port = event.getApplicationContext().getEnvironment().getProperty("local.server.port", "8080");
      URI page = URI.create("http://localhost:" + port + "/?intro=1");
      System.out.println("Promise Jar ready: " + page);
      if (!event.getApplicationContext().getEnvironment().getProperty("promisejar.preview.open-browser", Boolean.class, true)) return;
      try {
        if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
          Desktop.getDesktop().browse(page);
        } else System.out.println("Open the URL above in your browser.");
      } catch (Exception error) {
        System.out.println("Browser could not open automatically. Open: " + page);
      }
    });
    app.run(args);
  }
}
