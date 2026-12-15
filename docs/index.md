# CDE 容器快速入门

CDE 为业务系统提供云端开发容器。通过 HTTP API 可以按模板创建实例、执行命令、连接容器内的应用，以及停止、重开或删除实例。

创建和开关机请求是异步的。收到 HTTP 202 后，使用实例 ID 查询状态。

## 配置凭证

测试环境公网 API 地址为 `https://devbox-test.developer.myhuaweicloud.com`。Scheduler 的业务接口走 HTTPS 443，路径从 `/v1/instances` 开始。访问来源须在测试 ELB 白名单中。向接入方获取测试环境的 API Key 和可用模板 ID。Bash 示例需要 curl、jq 和 uuidgen。

::: code-group
~~~bash [Linux / macOS]
export CDE_API_URL="https://devbox-test.developer.myhuaweicloud.com"
read -r -s -p 'CDE API Key: ' CDE_API_KEY
export CDE_API_KEY
~~~

~~~powershell [PowerShell]
$env:CDE_API_URL = "https://devbox-test.developer.myhuaweicloud.com"
$env:CDE_API_KEY = Read-Host "CDE API Key" -MaskInput
~~~
:::

下方命令使用 Bash。先用查询接口检查入口和 API Key。HTTP 200 表示请求已到达 Scheduler 并通过鉴权。切换环境时更新 API 地址和对应的 API Key。保管好 API Key 和连接令牌，避免写入源码、日志或 Git。

~~~bash
curl -fsS "$CDE_API_URL/v1/instances?limit=1" \
  -H "X-API-Key: $CDE_API_KEY" | jq
~~~

## 选择模板

创建请求用 `templateId` 指定模板。镜像、启动命令、容器申请量和工作盘由模板定义。

| 模板示例 | 适用场景 |
| --- | --- |
| `base` | 基础开发环境，适合先验证创建、执行命令和重开 |
| `shell2` | 需要 Shell2 环境的开发任务 |
| `shell2-x86` | 需要 x86 执行环境的开发任务 |

可用模板和规格取决于接入环境。开启预热的模板优先领取符合条件的实例。没有可领取库存时，Scheduler 会尝试创建新容器。

## 创建容器

将示例中的 `base` 换成你的模板 ID。使用同一个 `Idempotency-Key` 重试同一次创建请求。发起另一笔创建时，生成一个新值。

~~~bash
CDE_REQUEST_ID="$(uuidgen)"
CDE_INSTANCE_ID="$(
  curl -fsS -X POST "$CDE_API_URL/v1/instances" \
    -H "X-API-Key: $CDE_API_KEY" \
    -H "Idempotency-Key: $CDE_REQUEST_ID" \
    -H "Content-Type: application/json" \
    -d '{"templateId":"base"}' | jq -er '.id'
)"
~~~

查询实例详情。

~~~bash
curl -fsS "$CDE_API_URL/v1/instances/$CDE_INSTANCE_ID" \
  -H "X-API-Key: $CDE_API_KEY" | jq
~~~

等 `phase` 变为 `RUNNING` 后执行命令。连接容器内的应用还需要 `access` 变为 `ready`。

## 执行命令

向 `exec` 发送参数数组。下面的命令在远端容器内执行，打印工作目录和一行文本。

~~~bash
curl -fsS -X POST "$CDE_API_URL/v1/instances/$CDE_INSTANCE_ID/exec" \
  -H "X-API-Key: $CDE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":["/bin/sh","-c","pwd && printf \"hello from CDE\\n\""]}' | jq
~~~

HTTP 200 表示已取得执行结果。检查 `exitCode` 判断命令是否成功，读取 `stdout` 和 `stderr` 获取输出。`exec` 适合短命令。命令超时时可能已经执行了部分操作，重试前先检查结果。

## 连接容器

容器内的应用开始监听模板指定端口后，调用 `connect` 获取访问地址和短期访客令牌。

~~~bash
CDE_CONNECTION="$(
  curl -fsS -X POST "$CDE_API_URL/v1/instances/$CDE_INSTANCE_ID/connect" \
    -H "X-API-Key: $CDE_API_KEY"
)"
CDE_APP_URL="$(jq -er '.url' <<<"$CDE_CONNECTION")"
CDE_CONNECT_TOKEN="$(jq -er '.connectToken' <<<"$CDE_CONNECTION")"

curl -fsS "$CDE_APP_URL" \
  -H "X-Bridge-Authorization: Tunnel $CDE_CONNECT_TOKEN"

unset CDE_CONNECTION CDE_CONNECT_TOKEN
~~~

`connect` 返回的 `expiresAt` 是 Unix 时间戳，单位为秒。令牌过期后重新调用 `connect`。应用启动慢时先在容器内确认监听端口，再重试访问。

## 生命周期

| 操作 | 结果 |
| --- | --- |
| 停止 | 释放当前工作负载。带工作盘的实例保留盘上的文件。 |
| 启动 | 用同一个实例 ID 重新启动工作负载。应用和进程需要重新启动。 |
| 删除 | 清理实例及其工作盘。删除前请备份需要保留的文件。 |

停止后，通过详情接口等待 `phase` 变为 `STOPPED`，再发起启动。重开后，从工作盘读回需要的文件，再启动应用和获取新的连接信息。

## API 参考

业务接口使用 `X-API-Key`。实例访问范围由 API Key 对应的团队和命名空间决定。

| 方法与路径 | 用途 | 成功状态 |
| --- | --- | --- |
| `POST /v1/instances` | 按 templateId 创建实例 | 202 |
| `GET /v1/instances` | 查询当前身份可见的实例 | 200 |
| `GET /v1/instances/{id}` | 查询单个实例状态 | 200 |
| `POST /v1/instances/{id}/connect` | 获取访问地址与访客令牌 | 200 |
| `POST /v1/instances/{id}/exec` | 执行单次命令 | 200 |
| `POST /v1/instances/{id}/stop` | 停止实例 | 202 |
| `POST /v1/instances/{id}/start` | 启动已停止的实例 | 202 |
| `DELETE /v1/instances/{id}` | 删除实例 | 202 |

列表接口支持 `limit` 和 `after`。`limit` 默认 50，范围 1–200。有下一页时，把返回的 `next` 作为下一次请求的 `after`。

## 问题排查

| HTTP / 错误码 | 处理方式 |
| --- | --- |
| 401 / `invalid_api_key` | 检查密钥和 API 地址是否属于同一环境。 |
| 403 / `access_denied` | 检查 API Key 的权限及团队状态。 |
| 404 / `not_found` | 检查实例 ID 和调用身份。 |
| 409 / `access_not_ready` | 等待实例运行且连接就绪，再调用 `connect`。 |
| 409 / `state_conflict` | 查询实例当前状态，再决定能否开机或关机。 |
| 429 / `rate_limited` | 按 `Retry-After` 退避。 |
| 503 / `no_capacity` | 当前没有能满足模板的空闲容量，稍后重试。 |
| 504 / `exec_timeout` | 先检查命令是否已经执行，再决定是否重试。 |
