package com.promise_jar;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
  "spring.datasource.url=jdbc:h2:mem:completion-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
  "spring.datasource.driver-class-name=org.h2.Driver","spring.datasource.username=sa",
  "spring.datasource.password=","spring.jpa.hibernate.ddl-auto=create-drop","spring.jpa.show-sql=false"
})
class PromiseCompletionIntegrationTests {
  @LocalServerPort int port;
  HttpClient browser(){return HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();}
  HttpResponse<String> request(HttpClient client,String method,String path,String body)throws Exception{
    var builder=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+path));
    if(body==null)builder.method(method,HttpRequest.BodyPublishers.noBody());
    else builder.header("Content-Type","application/json").method(method,HttpRequest.BodyPublishers.ofString(body,StandardCharsets.UTF_8));
    return client.send(builder.build(),HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
  }
  long id(String json){var m=Pattern.compile("\"id\"\\s*:\\s*(\\d+)").matcher(json);assertTrue(m.find(),json);return Long.parseLong(m.group(1));}
  String completedAt(String json){var m=Pattern.compile("\"completedAt\":\"([^\"]+)\"").matcher(json);assertTrue(m.find(),json);return m.group(1);}
  void signIn(HttpClient client)throws Exception{
    String body="{\"username\":\"complete_"+UUID.randomUUID().toString().substring(0,8)+"\",\"nickname\":\"Test\",\"password\":\"Test-only-5827\"}";
    assertEquals(201,request(client,"POST","/api/auth/register",body).statusCode());
    assertEquals(200,request(client,"POST","/api/auth/login",body).statusCode());
  }
  @Test void completionPreservesContentIsOwnedAndKeepsItsOriginalCompletionTime()throws Exception{
    var a=browser();var b=browser();signIn(a);signIn(b);
    assertEquals(200,request(a,"GET","/beach/",null).statusCode());
    assertEquals("SAMEORIGIN",request(a,"GET","/jar/index.html",null).headers().firstValue("X-Frame-Options").orElse(""));
    long partner=id(request(a,"POST","/api/partners","{\"name\":\"Star\",\"type\":\"CUSTOM\"}").body());
    var saved=request(a,"POST","/api/promises","{\"title\":\"See the sea\",\"description\":\"Keep this letter\",\"location\":\"Beach\",\"promiseDate\":\"2026-12-12\",\"eraKey\":\"20s\",\"partnerId\":"+partner+"}");
    assertEquals(201,saved.statusCode(),saved.body());String path="/api/promises/"+id(saved.body());
    assertEquals(404,request(b,"PUT",path,"{\"status\":\"COMPLETED\"}").statusCode());
    var done=request(a,"PUT",path,"{\"status\":\"COMPLETED\",\"completedAt\":\"2000-01-01T00:00:00\"}");
    assertEquals(200,done.statusCode(),done.body());
    for(String value:new String[]{"See the sea","Keep this letter","Beach","2026-12-12","\"eraKey\":\"20s\"","\"partnerId\":"+partner,"\"status\":\"COMPLETED\""})assertTrue(done.body().contains(value),done.body());
    String time=completedAt(done.body());assertFalse(time.startsWith("2000"));
    assertEquals(time,completedAt(request(a,"PUT",path,"{\"status\":\"COMPLETED\"}").body()));
    assertEquals(400,request(a,"PUT",path,"{\"title\":null}").statusCode());
    assertEquals(400,request(a,"PUT",path,"{\"promiseDate\":\"invalid\"}").statusCode());
    assertEquals(400,request(a,"PUT",path,"{\"status\":null}").statusCode());
    var cleared=request(a,"PUT",path,"{\"location\":null,\"promiseDate\":\"\",\"status\":\"ACTIVE\"}");
    assertEquals(200,cleared.statusCode(),cleared.body());
    assertTrue(cleared.body().contains("Keep this letter"));assertTrue(cleared.body().contains("\"completedAt\":null"));
    assertTrue(cleared.body().contains("\"promiseDate\":null"));assertTrue(cleared.body().contains("\"location\":null"));
    assertEquals(401,request(browser(),"PUT",path,"{\"status\":\"COMPLETED\"}").statusCode());
  }
}
