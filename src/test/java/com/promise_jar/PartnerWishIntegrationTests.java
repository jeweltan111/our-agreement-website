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
    "spring.datasource.url=jdbc:h2:mem:partner-wish-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa",
    "spring.datasource.password=", "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.jpa.show-sql=false"
})
class PartnerWishIntegrationTests {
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
    var matcher = Pattern.compile("\"id\"\\s*:\\s*(\\d+)").matcher(json);
    assertTrue(matcher.find(), json);
    return Long.parseLong(matcher.group(1));
  }
  String signIn(HttpClient client) throws Exception {
    var username = "partner_" + UUID.randomUUID().toString().substring(0,8);
    var body = "{\"username\":\""+username+"\",\"nickname\":\"Partner test\",\"password\":\"Test-only-9274\"}";
    assertEquals(201,request(client,"POST","/api/auth/register",body).statusCode());
    assertEquals(200,request(client,"POST","/api/auth/login",body).statusCode());
    return body;
  }
  @Test void chosenPartnerSurvivesWishReviewAndCannotCrossAccounts() throws Exception {
    var a=browser(); var b=browser(); var anonymous=browser();
    String login=signIn(a); signIn(b);
    assertEquals(401,request(anonymous,"GET","/api/partners",null).statusCode());
    var partner=request(a,"POST","/api/partners","{\"name\":\"星野\",\"type\":\"CHARACTER\"}");
    assertEquals(201,partner.statusCode(),partner.body());
    long partnerId=id(partner.body());
    String profile="{\"avatar\":\"☾\",\"personality\":\"温柔认真\",\"relationshipType\":\"挚友\",\"nicknameForUser\":\"小朋友\",\"speakingStyle\":\"语气轻柔\"}";
    assertEquals(201,request(a,"POST","/api/partners/"+partnerId+"/profile",profile).statusCode());
    assertTrue(request(a,"GET","/api/partners/"+partnerId+"/profile",null).body().contains("小朋友"));
    assertEquals(404,request(b,"GET","/api/partners/"+partnerId+"/profile",null).statusCode());
    String wish="{\"title\":\"Together at the sea\",\"description\":\"A letter with someone\",\"eraKey\":\"20s\",\"clientRequestId\":\"with-partner\",\"partnerId\":"+partnerId+"}";
    var saved=request(a,"POST","/api/promises",wish);
    assertEquals(201,saved.statusCode(),saved.body());
    long wishId=id(saved.body());
    assertTrue(saved.body().contains("\"partnerId\":"+partnerId),saved.body());
    assertTrue(saved.body().contains("\"partnerName\":\"星野\""));
    assertFalse(saved.body().contains("password")); assertFalse(saved.body().contains("owner"));
    assertEquals(wishId,id(request(a,"POST","/api/promises",wish).body()));
    assertTrue(request(a,"GET","/api/promises/"+wishId,null).body().contains("星野"));
    assertTrue(request(a,"GET","/api/promises?eraKey=20s",null).body().contains("星野"));
    assertEquals("[]",request(a,"GET","/api/promises?eraKey=30s",null).body());
    assertEquals("[]",request(b,"GET","/api/promises?eraKey=20s",null).body());
    assertEquals(400,request(b,"POST","/api/promises",wish).statusCode());
    assertEquals(400,request(a,"POST","/api/promises",wish.replace("\"partnerId\":"+partnerId,"\"partnerId\":0").replace("with-partner","invalid-partner")).statusCode());
    var blockedDelete=request(a,"DELETE","/api/partners/"+partnerId,null);
    assertEquals(409,blockedDelete.statusCode(),blockedDelete.body());
    assertTrue(blockedDelete.body().contains("已有珍藏的愿望"));
    assertEquals(200,request(a,"GET","/api/partners/"+partnerId,null).statusCode());
    assertTrue(request(a,"GET","/api/promises/"+wishId,null).body().contains("星野"));
    var unused=request(a,"POST","/api/partners","{\"name\":\"Unused object\",\"type\":\"CUSTOM\"}");
    assertEquals(201,unused.statusCode(),unused.body());
    assertEquals(200,request(a,"DELETE","/api/partners/"+id(unused.body()),null).statusCode());
    assertEquals(201,request(a,"POST","/api/promises","{\"title\":\"My own wish\",\"description\":\"No partner selected\",\"eraKey\":\"20s\"}").statusCode());
    assertEquals(200,request(a,"POST","/api/auth/logout",null).statusCode());
    assertEquals(200,request(a,"POST","/api/auth/login",login).statusCode());
    assertTrue(request(a,"GET","/api/promises/"+wishId,null).body().contains("星野"));
  }
}
