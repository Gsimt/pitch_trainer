# 音准练习室 · 网页与安卓共用一个仓库

网页发布和安卓 APK 都使用 `docs/` 中的同一套页面、音准识别与评分代码。`app/` 是安卓离线容器，`.github/workflows/build-apk.yml` 负责在 GitHub 上手动构建测试 APK。无需复制两份网页，无需购买服务器。

## 上传一次

1. 解压到电脑。在 [GitHub](https://github.com/new) 新建一个空仓库，例如 `pitch-lab`。个人免费账号使用 Pages 可选公开仓库；公开仓库中的安卓源码也能被他人查看。不要上传签名密钥、密码、录音等个人文件。
2. 在 GitHub 选择 **uploading an existing file**，或 **Add file → Upload files**。将解压后的内容一起上传并提交到 `main`。不要上传 ZIP 本身，也不要多套一层文件夹。仓库首页必须直接看得到 `docs/`、`app/`、`settings.gradle`、`build.gradle`、`gradle.properties` 和 `test.cjs`。
3. 检查 `.github/workflows/build-apk.yml` 是否存在。网页拖放可能漏掉点开头的目录。如果缺失，选 **Add file → Create new file**，在文件名处输入完整路径 `.github/workflows/build-apk.yml`，粘贴本地同名文件全部文本后提交。也可用 Git 或 GitHub Desktop 提交整个目录以保留隐藏文件。

如果同一仓库已经部署旧版，先备份或用新分支审查改动。不要把旧版根目录网页和新版 `docs/` 混用。切换 Pages 来源后，旧的网页副本不再参与发布。若以前有自己的改动，需先合并到 `docs/`。

## 网页：设置一次，后续随提交发布

进入 **Settings → Pages → Build and deployment**，选择 **Deploy from a branch**，分支 `main`（或实际分支），文件夹 **`/docs`**，点击 **Save**。不是 `/(root)`。等待部署完成，点击 **Visit site**。项目仓库的网址通常是 `https://用户名.github.io/pitch-lab/`，网址不带 `/docs/`。

在安卓 Chrome 中打开 HTTPS 网站，允许麦克风。可选择菜单里的「添加到主屏幕」或「安装应用」。首次加载并缓存成功后可离线使用。若浏览器只显示旧版，联网访问后关闭该站点所有标签页与桌面应用，再打开。清除站点数据会丢失练习记录。

## 安卓：需要安装包时手动构建

1. 在同一个仓库，选择 **Actions → Build Android APK → Run workflow**，选择所需分支并运行。若没有按钮，先检查工作流已提交到默认分支、启用 Actions 且有写入权限。
2. 成功后点击该次运行，在 **Artifacts** 下载 `pitch-lab-debug`，解压得到 `app-debug.apk`。构建产物保留 7 天。流程会运行音准测试，并检查 APK 的签名、麦克风权限和打包资源是否与 `docs/` 一致。
3. 仅安装自己信任的构建。安卓最低 8.0，建议更新系统 WebView。首次测音时授予麦克风权限。APK 内置离线网页，不依赖 Pages 网址，未申请互联网权限。

这是自用测试包，不是正式签名的商店发布包。云端不同构建的临时调试密钥可能不同，更新时可能无法覆盖安装；卸载会清空应用历史。长期分发需自行配置固定的安全签名，不要提交私钥。

## 日常练习和更新

- 测音、模唱、音域、盲听、音阶的使用方法可在应用右上角查看。录音默认关闭，勾选后临时保存最长 60 秒。历史仅保存在当前浏览器或应用，**共用代码不代表同步个人记录**。
- 修改练习界面或逻辑时只改 `docs/`。更新网页资源后递增 `docs/sw.js` 中的缓存版本，例如 `v2` → `v3`。添加新资源还要更新离线资源列表。安卓仅加载根目录允许的资源类型，不使用网页 Service Worker。
- 提交到 Pages 指定分支后网页会重新部署。已安装的 APK 不会自动更新，需重新运行安卓构建并安装。原生权限或容器行为只改 `app/`。
- 运行 `node test.cjs` 测试音高识别及评分。网页本地预览：`python -m http.server 8000 --bind 127.0.0.1 --directory docs`，同一台电脑访问 `http://127.0.0.1:8000/`。
- 本地构建可使用 JDK 17、Gradle 8.9、Android SDK Platform 35 与 Build Tools 34.0.0 / 35.0.0，运行 `gradle --no-daemon :app:assembleDebug`。工程不附 Gradle Wrapper，GitHub Actions 会准备构建工具。
