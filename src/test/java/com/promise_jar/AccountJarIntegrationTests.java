package com.promise_jar;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "spring.datasource.url=jdbc:h2:mem:account-jar-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa",
    "spring.datasource.password=", "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.jpa.show-sql=false"
})
class AccountJarIntegrationTests {
  @LocalServerPort int port;

  HttpClient browser() {
    return HttpClient.newBuilder().cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL)).build();
  }
  HttpResponse<String> request(HttpClient client, String method, String path, String body) throws Exception {
    var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
    if (body == null) builder.method(method, HttpRequest.BodyPublishers.noBody());
    else builder.header("Content-Type", "application/json").method(method,
        HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
    return client.send(builder.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
  }
  long id(String json) {
    var match = Pattern.compile("\"id\"\\s*:\\s*(\\d+)").matcher(json);
    assertTrue(match.find(), json);
    return Long.parseLong(match.group(1));
  }
  void signIn(HttpClient client, String username) throws Exception {
    String payload = "{\"username\":\""+username+"\",\"nickname\":\"Jar test\",\"password\":\"Test-only-9274\"}";
    assertEquals(201, request(client,"POST","/api/auth/register",payload).statusCode());
    assertEquals(200, request(client,"POST","/api/auth/login",payload).statusCode());
    var me=request(client,"GET","/api/auth/me",null);
    assertEquals(200,me.statusCode()); assertTrue(me.body().contains(username));
  }

  @Test void accountsOwnTheirEraStarsAndRetriesCannotDuplicateOrOverwrite() throws Exception {
    var anonymous=browser(); var a=browser(); var b=browser();
    assertEquals(401,request(anonymous,"GET","/api/promises?eraKey=20s",null).statusCode());
    String suffix=UUID.randomUUID().toString().substring(0,8);
    signIn(a,"jar_a_"+suffix); signIn(b,"jar_b_"+suffix);
    String wish="{\"title\":\"Together at the sea\",\"description\":\"A complete saved letter\",\"eraKey\":\"20s\",\"clientRequestId\":\"save-1\"}";
    var saved=request(a,"POST","/api/promises",wish);
    assertEquals(201,saved.statusCode(),saved.body());
    long aId=id(saved.body()); assertTrue(saved.body().contains("createdAt"));
    assertFalse(saved.body().contains("password")); assertFalse(saved.body().contains("creator"));
    var retry=request(a,"POST","/api/promises",wish);
    assertEquals(200,retry.statusCode()); assertEquals(aId,id(retry.body()));
    var own=request(a,"GET","/api/promises?eraKey=20s",null);
    assertTrue(own.body().contains("Together at the sea"));
    assertEquals(1,Pattern.compile("\"id\"\\s*:").matcher(own.body()).results().count());
    assertEquals("[]",request(a,"GET","/api/promises?eraKey=30s",null).body());
    assertEquals("[]",request(b,"GET","/api/promises?eraKey=20s",null).body());
    assertEquals(404,request(b,"GET","/api/promises/"+aId,null).statusCode());
    assertEquals(404,request(b,"PUT","/api/promises/"+aId,wish).statusCode());
    assertEquals(404,request(b,"DELETE","/api/promises/"+aId,null).statusCode());
    var forged=request(b,"POST","/api/promises",wish.replace("{","{\"id\":"+aId+","));
    assertTrue(forged.statusCode()==201 || forged.statusCode()==400,forged.body());
    if(forged.statusCode()==201) assertNotEquals(aId,id(forged.body()));
    assertTrue(request(a,"GET","/api/promises/"+aId,null).body().contains("Together at the sea"));
    assertEquals(400,request(a,"GET","/api/promises?eraKey=other",null).statusCode());
    assertEquals(400,request(a,"POST","/api/promises",wish.replace("20s","other")).statusCode());
    assertEquals(400,request(a,"POST","/api/promises",wish.replace("A complete saved letter","")).statusCode());
    var legacy=request(a,"POST","/api/promises","{\"title\":\"Old form\",\"description\":\"Still works\"}");
    assertEquals(201,legacy.statusCode());
    var imported=request(a,"POST","/api/promises","{\"title\":\"Old star\",\"description\":\"Original letter\",\"eraKey\":\"10s\",\"clientRequestId\":\"import:old-1\",\"imported\":true,\"originalCreatedAt\":\"2026-11-17T12:00:00Z\"}");
    assertEquals(201,imported.statusCode(),imported.body()); assertTrue(imported.body().contains("2026-11-17T12:00:00Z"));
    assertEquals(200,request(a,"GET","/jar/",null).statusCode());
    assertEquals(200,request(a,"POST","/api/auth/logout",null).statusCode());
    assertEquals(401,request(a,"GET","/api/promises?eraKey=20s",null).statusCode());
    String login="{\"username\":\"jar_a_"+suffix+"\",\"password\":\"Test-only-9274\"}";
    assertEquals(200,request(a,"POST","/api/auth/login",login).statusCode());
    assertTrue(request(a,"GET","/api/promises?eraKey=20s",null).body().contains("Together at the sea"));
  }
}
