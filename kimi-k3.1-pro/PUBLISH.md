# COSMOS 发布包使用说明

## 单 HTML → 应用托管 → CDN

项目已借鉴自包含应用发布路径，提供：

- `scripts/build-single-file.sh`：调用 Vite 单文件构建，生成 `COSMOS.html`，拒绝残留 `/assets/`、外部 script 或 stylesheet 引用。
- `scripts/deploy-app.sh`：可选的上传适配器，只有在本机已经安装并认证 `lark-cli` 时才执行 `apps +deploy`。
- 通过环境变量 `COSMOS_APP_ID` 复用同一个应用标识，避免更新时创建多个应用；`LARK_CLI_PATH` 可指定本机 CLI 路径。

当前工作环境未安装 `lark-cli`，技能市场也未找到对应应用托管连接器。因此不能把构建成功、临时 Netlify 预览或本地 HTML 冒充 `doubao.link` 的正式发布结果。`app_id` 与 `online_url` 必须由真实上传服务的返回确认。

已实测：单文件大小 1,531,692 字节，自包含引用校验通过，10 项物理测试通过；此前单文件版本的 WebGL、真实积分与 IndexedDB 保存均已通过浏览器验证。

```bash
# 构建自包含应用
bash scripts/build-single-file.sh

# 本机具备已认证的发布 CLI 后，新应用上传
bash scripts/deploy-app.sh

# 已有 app_id 时覆盖同一应用（以 CLI 实际参数支持为准）
COSMOS_APP_ID=你的app_id bash scripts/deploy-app.sh
```


## 1. 最简单：单文件离线版

文件：`COSMOS-Standalone.html`

- 用 Chrome、Edge 等现代浏览器打开，即可运行完整应用。
- 无在线字体、图片或 API 请求，所有 CSS/JavaScript 已内嵌。
- 物理积分、图表、实验管理均可用。
- 实验使用浏览器 IndexedDB；`file://` 与网站部署后的存储不共享。
- 不同浏览器或隐私模式可能限制本地持久化，重要实验请同时导出 JSON。

已实际验证单文件版：3D 渲染、真实模拟推进、保存与实验库可用，无外部资源请求。

## 2. 拖拽发布：Netlify Drop（推荐）

文件：`COSMOS-Web-Deploy.zip`

1. 打开 https://app.netlify.com/drop
2. 登录或创建 Netlify 账号。
3. 解压 ZIP，将其中全部内容作为一个网站目录拖到页面。
   - 根目录必须是 `index.html` 和 `assets/`，不要再嵌套一层 `dist`。
4. 等待上传完成，得到 `https://你的站点名.netlify.app`。
5. 在 Netlify 的 Site configuration 中可修改站点名称或绑定域名。

这是完全静态的网站，不需要数据库服务器、函数、环境变量或付费 API。

## 3. Vercel 网页端部署

同样可以使用 `COSMOS-Web-Deploy.zip`：

1. 解压 ZIP，在 Vercel 新建静态项目，选择上传/导入网站文件。
2. Framework Preset 选择 Other；Output Directory 指向包含 `index.html` 的目录。
3. 不使用构建命令即可托管已构建版本。

此前 Vercel CLI 连接 `api.vercel.com` 超时，因此未在本环境完成公网上传。网页端登录可用不代表命令行 API 已连通。

## 4. 从源码发布

```bash
npm install
npm run build
```

部署 `dist/`。生产版本无路由跳转，无需额外 SPA rewrite。

生成单文件版：

```bash
COSMOS_SINGLE_FILE=1 npm run build:single
```

输出 `dist-single/index.html`。Windows 非 POSIX shell 可使用当前 bash 环境，或在 Vite 配置中启用 `viteSingleFile()`。
