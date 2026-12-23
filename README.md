# ITCAT

单用户本地浏览器网关。容器运行 Chromium，依赖外部 ITDOG 服务。已核对 Ping、TCPing、HTTP 公开页面和示例表格。未完成真实目标联调。仅对有授权的目标使用，遵守服务条款和频率限制。目标和请求会发送至第三方。

## 启动（Bash）
```sh
docker build -t itcat .
export API_KEY=$(openssl rand -hex 24)
docker run --rm -d --init --name itcat -p 127.0.0.1:3300:3000 \
  -e API_KEY -e TARGETS=example.org,example.com itcat
base=http://127.0.0.1:3300
curl -fsS "$base/health"
auth="Authorization: Bearer $API_KEY"
curl -fsS -H "$auth" -H 'Content-Type: application/json' \
  -d '{"tool":"http","target":"example.org"}' "$base/jobs"
```
将 TARGETS 改为允许的目标，逗号分隔、完整匹配。可选工具名 http、ping、itping（ping 别名）、tcping。dns、trace 为未经验证的旧接口，只返回原始信息。每个任务使用独立会话，最多同时 3 个，创建后 5 分钟清理。201 只表示页面会话已创建。检查截图确认输入和提交情况。

在同一台机器的浏览器打开 http://127.0.0.1:3300/ ，输入上述 API_KEY 和响应 id，加载截图。必要时手动点测试按钮，遇到验证按原页面提示自行完成，刷新检查。页面尚未自动填入时请停止并检查 server.mjs 中的选择器。没有验证码自动识别。不要输入个人账号或敏感信息。

```sh
id='替换为响应中的 id'
curl -fsS -H "$auth" "$base/jobs/$id"
curl -fsS -H "$auth" -X DELETE "$base/jobs/$id"
docker stop itcat
```
读取接口返回当前可见文字 text 和表格 rows，按需再次读取。verificationHint 仅为文字提示，图片验证可能漏检。没有结果完成保证。请勿公开端口，密钥持有者可操作所有浏览器会话。容器浏览器默认禁用 Chromium 沙箱，应在隔离环境运行并限制网络出口，TARGETS 只限制提交参数。

## 离线自测
需要宿主 Node.js 22+，在镜像构建后使用空闲端口 3300。
```sh
export API_KEY=$(openssl rand -hex 24)
docker run --rm -d --init --name itcat-demo -p 127.0.0.1:3300:3000 -e API_KEY -e DEMO=1 -e TARGETS=example.org itcat
curl --retry 5 --retry-all-errors --retry-delay 1 -fsS http://127.0.0.1:3300/health
node smoke.mjs
docker stop itcat-demo
```


## 自动等待与运营商结果
启动普通模式容器，在同一个已导出 API_KEY 的终端用 Node.js 22+ 执行以下任意命令。每条命令创建独立任务。
```sh
node client.mjs ping example.org
node client.mjs tcping example.org
node client.mjs http example.org
```
TCPing 默认端口 80。若要用 443，在 TARGETS 里加入 example.org:443 并传相同参数。
客户端每两秒 GET /jobs/{id}。running 表示等待，verification_required 时保留会话并提示人工验证，通过后继续轮询。completed 表示节点表已变化且页面进度为 100%，timeout 表示等待超过两分钟。任务生命周期最多五分钟，人工验证也计时。客户端输出结果后删除任务。验证码检测依赖可见文字和元素，图片或新弹窗可能漏判。

operators 数组按页面实际可读的节点分组，每组含 carrier、count、nodes。Ping / TCPing 提供 location、ip、ipLocation、loss、sent、latestMs、minMs、maxMs、avgMs。HTTP 提供 status、total、dns、connect、download、redirect。保留页面原始字符串、单位及超时标记，缺失指标为 null。只统计页面节点行，计数可能小于页面标称总数。DEMO=1 时仅 HTTP 模拟人工验证，其他三项直接返回模拟数据。
