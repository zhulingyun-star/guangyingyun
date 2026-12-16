# 光影云极光版联调说明

前端取自 guangyingyun 的 7e5c7cd，后端以 AI-saas 的 dc7f57f 为基准。保留新版登录页、极光首页、四种创作入口和活动项目界面。原入口实际加载 ai-saas-source/fronted/src，本版移到根目录 src。不启动旧工作台、源码审查看板或 Express 模拟服务。com.shangzhen.workbench 是现用 Spring 服务的 Java 命名空间。

## 本地启动

使用 JDK 17、Maven 3.9、Node.js 24。以下命令适用于 PowerShell 7。首次启动请使用空数据库。在项目根目录打开两个终端。

后端终端运行

~~~powershell
Set-Location backend
$env:ADMIN_PASSWORD = Read-Host '输入首次初始化密码，至少 12 位' -MaskInput
$env:SERVER_ADDRESS = '127.0.0.1'
mvn spring-boot:run
~~~

前端终端运行

~~~powershell
npm ci
npm run dev
~~~

浏览器打开 http://127.0.0.1:3000/home ，用 admin 和首次设置的密码登录。默认 H2 文件保存在 backend/data。修改环境变量不会重置已有管理员密码。默认关闭公开注册。需要邀请码注册时，在启动后端前设置 ALLOW_PUBLIC_REGISTER=true 并配置 REGISTER_INVITE_CODE。没有短信验证。

本地开发和预览通过 Vite 将 /api 与 /actuator/health 转发到 http://127.0.0.1:8080，可用 LOCAL_API_URL 覆盖。正式部署需单独为 dist 配置 SPA 回退和同源反向代理，保留 Cookie、CSRF 请求头、上传及流式响应。不要公开整个源码目录。

## 创作工作台

前端保留 7e5c7cd 的全部页面和样式。根目录 src/main.tsx 载入同一套 App、gy.css 和 theme-a.css。四种模式分别进入 /create/simple、/create/pro、/create/remake、/create/story。旧的 /p/new 链接根据 mode 参数转到创作画布。审核、设置、任务提示和成片展示留在工作台内。

- Spring Boot 接收创作指令和人工修改的分镜，按工作空间校验商品图、参考视频、活动归属及权限。批量生成 1 至 5 条，任务写入 jobs，由 JobWorker 执行。前端按任务 ID 查询真实结果，完成后更新画廊。关闭页面后可从历史作品查看已完成的成片。取消请求无法保证供应商停止计费。
- 本地验证可在启动 Java 前设置 STUDIO_LOCAL_ROUGH=true 和 FFMPEG_PATH（FFmpeg 可执行文件绝对路径）。这个开关优先使用 720×1280 竖版静态素材粗剪和 SRT，不调用视频模型。默认关闭。未启用粗剪且未配置视频供应商时，生成请求会明确失败。
- 视频模型直出沿用 AI-saas 的供应商校验，当前限竖屏或横屏、4 至 30 秒。外部模型按实际调用收费，开启前核对供应商费用。界面中的预计积分不代表真实扣费。本版本未启用支付、充值或自动结算。
- 分镜预览使用上传的商品图作为初始参考。重绘由可选的服务端 STUDIO_EDIT_URL 和 STUDIO_EDIT_KEY 驱动。服务需接受以 source 文件和 instructions JSON 字符串组成的 multipart POST。/redraw-keyframe 返回 PNG，/regenerate-segment 返回完成局部替换后的完整 MP4。新成片另存版本，保留原片。未配置服务时，不会合成重绘结果。
- 成片支持审片、工作空间入库、下载和导出素材清单。剪映和 Live 导出为含素材链接、镜头和时长的 JSON 清单，尚未验证剪映原生工程和 Apple Live Photo 格式。
- 工作空间是资源隔离边界。分团队控制活动列表、互见和编辑，不提供同一空间内所有文件的独立安全隔离。不同客户请使用独立工作空间。
- 表格导入支持 CSV、TSV，单次最多 300 行。AI 导入需要文字模型。管理员可保存飞书映射并手动导入，需服务端 FEISHU_CLIENT_ID（当前客户空间 ID）及 FEISHU_TENANT_ACCESS_TOKEN。未启用定时同步。用户导入后仍需补充实拍商品图。
- 数据库迁移 V26 新增活动与任务关联，V27 新增分团队、成片入库与飞书配置。升级前请备份现有库并在副本验证迁移。请勿直接使用包含原型 V25 积分迁移的数据库。
- 早期公开版本曾跟踪本地密钥和数据文件。如曾使用真实凭据，请轮换。不要将本地配置或密钥提交到仓库。

## 复验

根目录运行 npm run lint 和 npm run build，进入 backend 运行 mvn package。PG_APP_URL 用于 PostgreSQL 业务测试，PG_MIGRATION_URL 需指向专用空测试库，迁移测试会清空该库。两者使用 PG_USER 和 PG_PASSWORD。未配置时跳过相应测试。
## 容器部署

需要 Docker Compose 2.24 或更新版本。进入 deploy，按 .env.example 在本地设置 .env 或进程环境变量。DATABASE_PASSWORD 和 ADMIN_PASSWORD 使用不同的随机值，管理员密码至少 12 位。不要提交凭据。然后在 deploy 目录执行以下命令。

~~~sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
~~~

默认地址为 http://127.0.0.1:8088/home 。PostgreSQL 和媒体文件使用独立卷，数据库和后端端口不对外映射。公网访问前请在外层代理配置 HTTPS，启用 COOKIE_SECURE=true。容器配置在本次开发环境中未实际启动。

Compose 默认激活 upstream 配置，文本仍为 local，视频调用关闭。非容器启动时如使用下列变量，请显式设置 SPRING_PROFILES_ACTIVE=upstream。接入前核对供应商的接口、授权和价格。

- 文本使用 AI_MODE=openai、AI_BASE_URL、AI_MODEL、AI_API_KEY。
- 视频使用 VIDEO_API_ENABLED、VIDEO_API_BASE_URL、VIDEO_API_MODEL、VIDEO_API_KEY、VIDEO_API_SIZE。
- 私有对象存储可通过 deploy/oss.env 提供 OSS_BUCKET、OSS_ENDPOINT、OSS_ACCESS_KEY_ID、OSS_ACCESS_KEY_SECRET。
