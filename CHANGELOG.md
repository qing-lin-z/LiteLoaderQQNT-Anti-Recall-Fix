# Changelog

## 0.3.1

修复（fault fixes）

- 撤回提示不在 `msgList[0]` 时漏拦：改为扫描整批 `msgList`
- 命中后用 `pop()` 误删同批次其他消息：改为按 `msgId` 精确 `splice`
- 仅撤回命中才写库，重启后旧消息无法恢复：改为收到即入库，新增 `saveAllMsg` 开关
- `insertDb` 用 `error.status == 404` 判断，成功时 `error` 为 null 会抛异常：改用 `notFound / LEVEL_NOT_FOUND`，键统一转字符串

图片（images）

- 补上 `statSync` 引用，修复"坏图重下"判断永远失效
- 下载落盘到 `anti_recall/images/`，并改写 `picElement.sourcePath` / `thumbPath`
- 用文件头（PNG/JPG/GIF/WEBP/BMP）校验，JSON 错误体不再写入
- 下载限速与 md5 去重，失败不无限重试
- 重定向限制 5 跳

其他（others）

- 不再请求第三方 rkey 服务，改用 URL 自带 rkey 或 md5 回退

## 0.3.0

上游版本，见 [xh321/LiteLoaderQQNT-Anti-Recall](https://github.com/xh321/LiteLoaderQQNT-Anti-Recall)。
