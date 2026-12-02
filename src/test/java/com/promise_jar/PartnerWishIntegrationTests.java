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
  HttpResponse<String> gratitude(HttpClient client, String path, int revision, String text, boolean sign, byte[] image) throws Exception {
    String boundary = "Bound" + UUID.randomUUID();
    var bytes = new java.io.ByteArrayOutputStream();
    for (var field : java.util.Map.of("message", text, "sign", String.valueOf(sign), "revision", String.valueOf(revision)).entrySet()) {
      bytes.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + field.getKey()
          + "\"\r\n\r\n" + field.getValue() + "\r\n").getBytes(StandardCharsets.UTF_8));
    }
    if (image != null) {
      bytes.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"photos\"; filename=\"shore.png\"\r\n"
          + "Content-Type: image/png\r\n\r\n").getBytes(StandardCharsets.UTF_8));
      bytes.write(image);
      bytes.write("\r\n".getBytes(StandardCharsets.UTF_8));
    }
    bytes.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
    var query = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
        .header("X-Requested-With", "PromiseJar").header("Content-Type", "multipart/form-data; boundary=" + boundary)
        .POST(HttpRequest.BodyPublishers.ofByteArray(bytes.toByteArray())).build();
    return client.send(query, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
  }

  private tools.jackson.databind.JsonNode directory(HttpClient client) throws Exception {
    var response = request(client, "GET", "/api/partners/directory", null);
    assertEquals(200, response.statusCode(), response.body());
    return tools.jackson.databind.json.JsonMapper.builder().build().readTree(response.body());
  }

  private void assertPeerTotals(HttpClient client, long peer, long total, long completed) throws Exception {
    int matches = 0;
    for (var entry : directory(client)) {
      if (entry.path("accountId").isNumber() && entry.path("accountId").asLong() == peer) {
        matches++;
        assertEquals(total, entry.path("total").asLong());
        assertEquals(completed, entry.path("completed").asLong());
        assertFalse(entry.has("password"));
      }
    }
    assertEquals(1, matches);
  }

  @Test void linkedAccountsShareOneWishAndKeepBothNotesAndPhotos() throws Exception {
    var author = browser(); var friend = browser(); var other = browser();
    signIn(author); String friendLogin = signIn(friend); signIn(other);
    var me = request(friend,"GET","/api/auth/me",null); long friendId = id(me.body());
    var username = Pattern.compile("\"username\":\"([^\"]+)\"").matcher(friendLogin);
    assertTrue(username.find());
    var matches = request(author,"GET","/api/partners/accounts?username="+username.group(1),null);
    assertEquals(friendId,id(matches.body())); assertFalse(matches.body().contains("password"));
    assertEquals("[]",request(friend,"GET","/api/partners/accounts?username="+username.group(1),null).body());
    String binding = "{\"name\":\"My friend\",\"type\":\"USER\",\"linkedUserId\":"+friendId+"}";
    assertEquals(400,request(friend,"POST","/api/partners",binding).statusCode());
    long partnerId = id(request(author,"POST","/api/partners",binding).body());
    long wishId = id(request(author,"POST","/api/promises","{\"title\":\"Photo walk\",\"description\":\"Together\",\"eraKey\":\"30s\",\"partnerId\":"+partnerId+"}").body());
    String path="/api/promises/"+wishId, thanks=path+"/gratitude";
    assertEquals(wishId,id(request(friend,"GET","/api/promises?eraKey=30s",null).body()));
    assertEquals("[]",request(other,"GET","/api/promises",null).body());
    assertEquals(404,request(friend,"DELETE",path,null).statusCode());
    assertEquals(404,request(friend,"PUT",path,"{\"title\":\"changed\"}").statusCode());
    assertEquals(409,request(author,"PUT",path,"{\"status\":\"COMPLETED\"}").statusCode());
    assertEquals(404,request(other,"GET",thanks,null).statusCode());
    var png = new java.io.ByteArrayOutputStream();
    javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(3,3,java.awt.image.BufferedImage.TYPE_INT_RGB),"png",png);
    var first = gratitude(author,thanks,0,"谢谢你陪我出发",true,png.toByteArray());
    assertEquals(200,first.statusCode(),first.body()); assertTrue(first.body().contains("\"completed\":false"));
    var photo = Pattern.compile("\"photos\":\\[(\\d+)").matcher(first.body()); assertTrue(photo.find(),first.body());
    String photoPath=thanks+"/photos/"+photo.group(1);
    assertEquals("image/png",request(friend,"GET",photoPath,null).headers().firstValue("Content-Type").orElse(""));
    assertEquals(404,request(other,"GET",photoPath,null).statusCode());
    assertEquals(401,request(browser(),"GET",photoPath,null).statusCode());
    assertEquals(400,gratitude(friend,thanks,0,"bad photo",true,new byte[]{1,2,3}).statusCode());
    assertEquals(200,gratitude(friend,thanks,0,"明信片草稿",false,null).statusCode());
    assertEquals(409,gratitude(friend,thanks,0,"older",true,null).statusCode());
    var done=gratitude(friend,thanks,1,"谢谢你记得这一天",true,png.toByteArray());
    assertEquals(200,done.statusCode(),done.body());
    assertTrue(done.body().contains("\"completed\":true")); assertTrue(done.body().contains("谢谢你陪我出发"));
    assertTrue(done.body().contains("谢谢你记得这一天"));
    assertTrue(request(author,"GET",path,null).body().contains("COMPLETED"));
    assertEquals(200,request(friend,"POST","/api/auth/logout",null).statusCode());
    assertEquals(200,request(friend,"POST","/api/auth/login",friendLogin).statusCode());
    assertTrue(request(friend,"GET",thanks,null).body().contains("谢谢你陪我出发"));
    long authorId = id(request(author,"GET","/api/auth/me",null).body());
    assertEquals(401,request(browser(),"GET","/api/partners/directory",null).statusCode());
    assertPeerTotals(friend, authorId, 1, 1);
    long secondAlias = id(request(author,"POST","/api/partners",binding).body());
    assertEquals(201,request(author,"POST","/api/promises","{\"title\":\"Next walk\",\"description\":\"Together\",\"partnerId\":"+secondAlias+"}").statusCode());
    long reverseBinding = id(request(friend,"POST","/api/partners","{\"name\":\"Friend\",\"type\":\"USER\",\"linkedUserId\":"+authorId+"}").body());
    assertEquals(201,request(friend,"POST","/api/promises","{\"title\":\"Sky\",\"description\":\"Together\",\"partnerId\":"+reverseBinding+"}").statusCode());
    assertPeerTotals(author, friendId, 3, 1);
    assertPeerTotals(friend, authorId, 3, 1);
    assertPeerTotals(other, authorId, 0, 0);
    assertEquals(204,request(author,"DELETE",path,null).statusCode());
    assertPeerTotals(friend, authorId, 2, 0);
    assertEquals(404,request(friend,"GET",photoPath,null).statusCode());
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
    var ownRows = directory(a);
    var privateRows = java.util.stream.StreamSupport.stream(ownRows.spliterator(), false)
        .filter(row -> row.path("accountId").isNull() && row.path("name").asText().equals("星野")).toList();
    assertEquals(1, privateRows.size());
    assertEquals(1, privateRows.get(0).path("total").asLong());
    assertFalse(directory(b).toString().contains("星野"));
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
