# 0.3.1 修复版

适用于 QQNT 9.9.38（Electron 40 / Node 24）+ LiteLoaderQQNT 1.4.1，理论上兼容其它仍用 `onMsgInfoListUpdate` 回撤事件结构的版本。

## 修复内容

- 撤回提示不在 `msgList[0]` 时漏拦 → 扫描整批
- `pop()` 误删同批次其他消息 → 按 `msgId` 精确 `splice`
- 仅命中撤回才写库 → 收到即入库（`saveAllMsg`），重启后仍可恢复
- `insertDb` 的 `error.status` 空指针判断 → `notFound / LEVEL_NOT_FOUND`
- 撤回图片：补 `statSync`、落盘 `images/`、改写 `sourcePath` 与 `thumbPath`、文件头校验、限速与去重、重定向限 5 跳

## 安装

解压本包，把 `anti_recall` 整个目录放到 LiteLoader 插件目录（`<QQ根目录>/plugins/anti_recall`），重启 QQ。

包内已包含 `node_modules`，不要再单独 `npm install`；源码版本需要自行安装依赖，否则主进程 `require("level-party")` 会失败。

## 已验证

- 图片下载：本地 HTTP 服务模拟，362 字节 PNG 落盘并改写元素路径；返回 JSON 错误体时不写文件
- 安装/卸载：LiteLoader 1.4.1 + QQNT 9.9.38 实机环境
- 撤回拦截：实测图片与文字消息均能恢复

语音、视频、文件等附件不会被下载，撤回后只剩消息结构与本地缓存路径。
