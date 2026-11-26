# our-agreement-website
A website for our shared agreements

## 星星愿望罐与个人账号

已完成的岁月航图、高清分层玻璃罐、拔塞/飞星/折纸动画和星星回顾位于 `src/main/resources/static/jar/`。主菜单增加“岁月航图 · 星星愿望罐”入口，也可以直接打开 `/jar/`；未登录时会返回现有登录页面。

愿望通过现有 `/api/promises` 接口保存到数据库，并使用当前 Session 用户作为所属账号。每颗已保存星星对应一条数据库记录；只有服务器确认保存后才开始折纸入罐。卡片与回顾显示标题、原文和时间。

- `eraKey`：10s / 20s / 30s / 40s / 50s，查询使用 `/api/promises?eraKey=20s`。
- `clientRequestId`：按用户唯一，重试和重复导入不会生成重复记录。
- 创建接口使用独立请求类型，只复制可编辑字段，记录 ID 和所属用户由服务器生成。
- `imported`、`originalCreatedAt`：保留旧愿望原始时间；没有原始时间时如实显示“许愿时间未记录”。
- 浏览器只缓存按“账号 ID + 年代”区分的未提交草稿，不用本地星星数量代替数据库结果。
- 旧数据库中没有 `eraKey` 的约定仍可以在原“我的约定”页面查看，不会被自动分配年代。

### 正常运行（原有 MySQL 配置）

需要 JDK 21、Maven 和可访问的 MySQL，继续使用原有 `application.properties` 配置。

```text
mvn test
mvn spring-boot:run
```

### 独立本地预览

MySQL 未启动时，可以用独立的本地持久 H2 测试库验证同一套账号和愿望接口。此模式仅在测试运行入口启用，不改变正常启动的 MySQL 配置。

```text
mvn spring-boot:test-run -Dspring-boot.run.main-class=com.promise_jar.AccountPreviewApplication
```

打开 `http://localhost:8080/jar/`，注册测试账号后使用。预览数据库保存在 `target/account-preview.mv.db`，与正式 MySQL 账户分开。`mvn test` 使用独立的内存库，不接触正式数据。

### 带入旧预览的愿望

在原来保存愿望的浏览器与预览来源中，通过配套 `PromiseJar-export.html` 导出 JSON。登录账号版后点击“导入旧愿望”选择文件。导入只归入当前登录账号，保留原年代和已知的许愿时间。旧记录缺失的正文不会被伪造。

### 验证

`AccountJarIntegrationTests` 覆盖注册登录、按账号/年代筛选、越权读取/修改/删除拒绝、创建接口 ID 覆盖防护、重复提交防重、旧表单兼容、导入时间保留及退出重登恢复。浏览器流程检查也覆盖了注册、登录、拔塞写信、数据库保存、回顾和旧愿望文件导入。
