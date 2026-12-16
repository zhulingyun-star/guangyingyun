# 光影云极光版联调说明

前端取自 guangyingyun 的 7e5c7cd，后端以 AI-saas 的 dc7f57f 为基准。保留新版登录页、极光首页、四种创作入口和活动项目界面。原入口实际加载 ai-saas-source/fronted/src，本版移到根目录 src。旧工作台、源码审查看板、Express 模拟服务和旧页面路由已移除。com.shangzhen.workbench 是现用 Spring 服务的 Java 命名空间。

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

## 接口范围

- 真实登录、会话、工作空间、商品、参考视频、资产、知识库、团队成员和费用记录使用 Spring 接口。团队、成片详情和费用页采用 AI-saas 中兼容接口的光影云组件。
- 活动使用 /api/clients/{client}/gy-campaigns。V26 新增活动、商品关联、创作任务关联三张表，删除活动保留创作任务。旧交付项目不自动导入。权限按客户空间控制，不提供分团队隔离或跨团队共享。
- 简易、专业、复刻、短剧通过新建项目页核对商品事实，再进入项目详情。一次一个商品。传递模式、商品、活动、参考视频、画幅、分辨率、模型及创作文字。时长、数量、配音等高级项需在后续步骤核对。尚未实现原型的直接批量出片、局部重绘、公共库发布、剪映和 Live 导出。未接入充值。
- 本地默认不启用付费视频服务。模型和存储配置见 backend/.env.example 和 application.yml，使用进程环境变量。未验证外部模型、付费生成、线上存储和生产部署。
- 以全新 H2 实例验证。请勿直接连接已有 V25 积分迁移的原型库。正式升级前先在数据库副本核对 Flyway 历史与备份。
- 公开源仓库曾跟踪 .workbench-enc.key 和 .workbench-data.json。交付包不含二者。若曾存入真实凭据，需要在供应商侧撤销并换新，删除文件无法清除 Git 历史。

## 复验

根目录运行 npm run lint 和 npm run build。进入 backend 运行 mvn package。测试依赖 demo-data/media，未附带旧数据库。在 H2 和两个隔离的 PostgreSQL 16 实例上，Maven 共运行 148 项，全部通过。未配置 PostgreSQL 时有 24 项自动跳过。PG_APP_URL 用于业务测试，PG_MIGRATION_URL 必须指向专用的空测试库，迁移测试会清空该库。两者使用 PG_USER 和 PG_PASSWORD。浏览器验证了登录、工作空间读写、表格导入两条 SKU、补图、专业项目创建、活动工作台回查任务和 16 个页面地址。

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

## 新版接口的实际行为

- 首页助手读取客户空间数据。创意提问可带入专业项目，核对商品后在项目内生成方向。创作要求和商品事实分开存储。未配置外部模型时，部分流程仅能使用本地模板。
- 支持 CSV、TSV 和从飞书复制粘贴的表格。每批最多 300 行，重复款号或错误数据会回滚整批。导入后在商品详情补充图片。没有飞书定时同步或自动拆解任意文案。
- 人像、品牌 IP 的文字设定和音乐收藏按档案保存，音乐链接不会下载音频。上传真实文件仍使用 multipart/form-data。
