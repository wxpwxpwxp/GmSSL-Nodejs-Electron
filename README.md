# Electron Vue GMSSL

An Electron + Vue application demonstrating GMSSL (TLCP) national cryptography HTTPS support.

## Versions

Electron v11.5.0
Chromium v87.0.4280.141
Node v12.18.3

## GMSSL / TLCP page

The app loads `https://test1.gmssl.cn/` using the `gmssl-nodejs-https` native addon. HTTPS page and resource requests are routed through an Electron `gmssl:` protocol handler and sent using the TLCP profile. The example root and intermediate CA certificates are bundled in `resources/gmssl-root-ca` and used to verify the server. The package is installed from the sibling `GmSSL-Nodejs-https` directory via the local file dependency in `package.json`.

The native addon includes a Windows x64 prebuild. Other platforms require a matching package prebuild or a native build as described in the package's README. In development the app reads CA certificates from `resources/gmssl-root-ca`; packaged builds load the same files from `resources/app.asar.unpacked/resources/gmssl-root-ca`. Certificate verification remains enabled.

## 中文说明：Electron 集成并支持 GMSSL（TLCP）

本项目演示了在 Electron 中通过 `@lxrwwxp/gmssl-nodejs-https` 原生模块使用国密 TLCP 协议访问 `https://test1.gmssl.cn/`。Electron 内置的 Chromium 网络栈不支持国密 TLCP，因此需要将页面和资源请求交给 Node.js 原生模块处理。

### 1. 安装依赖

```bash
$ pnpm install
```

`package.json` 中的关键依赖：

```json
{
  "dependencies": {
    "@lxrwwxp/gmssl-nodejs-https": "1.1.0",
    "electron-log": "4.x"
  }
}
```

该模块使用 N-API，Windows x64 已包含预编译二进制；其他平台需要匹配的预编译包或参考该模块 README 自行编译。请将用于校验服务端的 CA 证书放入 `resources/gmssl-root-ca` 目录。

### 2. 注册自定义协议

在创建窗口前，将 `gmssl` 注册为安全的标准协议：

```js
import { app, BrowserWindow, protocol, session } from 'electron'
import { registerGmsslProtocol } from './gmssl-protocol'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'gmssl',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }
])
```

应用就绪后注册协议处理器，并将所有 `https://` 请求重定向到 `gmssl:`：

```js
app.whenReady().then(() => {
  registerGmsslProtocol(protocol, session.defaultSession.webRequest)
  const win = new BrowserWindow({ width: 900, height: 670 })
  win.loadURL('gmssl://test1.gmssl.cn/')
})
```

### 3. 使用 GMSSL 发送请求

`src/main/gmssl-protocol.js` 通过 `protocol.registerBufferProtocol` 拦截 `gmssl://` 请求，将其还原为 `https://` 地址后，使用 `profile: 'tlcp'` 发起请求：

```js
import gmssl from '@lxrwwxp/gmssl-nodejs-https'
const { axios } = gmssl

const caDirectory = app.isPackaged
  ? join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'gmssl-root-ca')
  : join(app.getAppPath(), 'resources', 'gmssl-root-ca')

protocol.registerBufferProtocol('gmssl', async (request, callback) => {
  const upstreamUrl = request.url.replace(/^gmssl:/, 'https:')
  const response = await axios.request({
    url: upstreamUrl,
    method: request.method.toLowerCase(),
    headers: request.headers,
    profile: 'tlcp',
    caDirectory,
    responseType: 'arraybuffer',
    validateStatus: () => true
  })
  callback({
    statusCode: response.status,
    headers: response.headers,
    data: Buffer.from(response.data)
  })
})
```

页面内的 `https://` 资源和接口请求由 `webRequest.onBeforeRequest` 自动重写为 `gmssl://`，同样走 TLCP 通道。证书校验始终开启，不可通过 API 关闭。

### 4. 打包配置

由于原生模块和 CA 证书需要从 `app.asar` 中解包，`electron-builder.yml` 中配置：

```yaml
asarUnpack:
  - resources/**
```

开发环境下从 `resources/gmssl-root-ca` 读取 CA，打包后从 `resources/app.asar.unpacked/resources/gmssl-root-ca` 读取。

### 5. 日志

启用 `electron-log` 后，请求日志会写入 `main.log`（Windows 为 `%APPDATA%/electron-vue/logs/main.log`）。日志包含请求方法、脱敏后的 URL 与请求头、响应状态、协商协议与密码套件、耗时和错误信息，不记录请求/响应正文，Authorization、Cookie、Token、Secret、API Key 等敏感头会被替换为 `[redacted]`。

## Logs

`electron-log` writes application and detailed GmSSL request/response debug logs to `main.log` in Electron's logs directory (on Windows, `%APPDATA%/electron-vue/logs/main.log`). Logs include request method, URL, safe headers, body size, response status, negotiated protocol/cipher, response size, duration, and errors. Authorization, cookie, token, secret, and API-key headers are redacted; request and response bodies are not logged.

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar)

## Project Setup

### Install

```bash
$ pnpm install
```

### Development

```bash
$ pnpm dev
```

### Build

```bash
# For windows
$ pnpm build:win

# For macOS
$ pnpm build:mac

# For Linux
$ pnpm build:linux
```
