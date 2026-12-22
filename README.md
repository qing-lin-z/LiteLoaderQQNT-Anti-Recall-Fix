# LiteLoaderQQNT-Anti-Recall-Fix

基于 [xh321/LiteLoaderQQNT-Anti-Recall](https://github.com/xh321/LiteLoaderQQNT-Anti-Recall) 0.3.0 的修复分支，跑在 [LiteLoaderQQNT](https://github.com/LiteLoaderQQNT/LiteLoaderQQNT) 上，用于 QQNT 的防撤回与撤回图片本地缓存。

原版在 QQNT 9.9.38 上会出现三类问题：部分撤回拦不住、偶尔连带丢掉同批次的其他消息、撤回的图片打不开。这个分支修的就是这些。

## 修了什么

1. 撤回提示不一定在 `msgList[0]`
   原代码只判断 `payload.msgList[0].msgType == 5`，一批更新里撤回提示不在首位时整批跳过。现在扫描整批 `msgList`，取出所有撤回项逐个处理。

2. 命中后 `pop()` 删错对象
   `args[1].payload.msgList.pop()` 删的是数组最后一条，而不是撤回的那条，一批里排在后面的正常消息会被误删。现在按 `msgId` 精确 `splice`。

3. 只在撤回命中时才写数据库
   原实现重启 QQ 后内存缓存清空，旧消息撤回无法恢复。现在收到/发出的消息都会入库（受 `saveAllMsg` 控制），撤回时按 `msgId` 回查。

4. 撤回图片恢复失效
   `imgDownloader.js` 调用了未导入的 `statSync`，异常被空 catch 吞掉，"小于 100 字节的坏图重下"从未生效；同时它只认 QQ 本地缓存路径，缓存被清后无从恢复。现在下载后统一落到插件数据目录 `images/`，并把 `picElement.sourcePath` 与 `thumbPath`（0/198/720）指向该文件，用文件头校验是不是真图片，JSON 错误体不再当成图片写入。

附带改动：

- 不再向第三方 rkey 服务（`llob.linyuchen.net`）请求，只用 URL 里自带的 rkey，缺失时退回 md5 老接口，减少与聊天无关的外部请求
- 图片下载限速（默认 10 张/分钟，可配）、同 md5 去重、失败不无限重试
- 重定向最多 5 跳，修正原实现的无限递归

## 安装

方式一（推荐，直接用 release 包，已带 `node_modules`）：

1. 从 Releases 下载 `qq-anti-recall-fix.zip`
2. 解压到 LiteLoader 的插件目录：`<QQ根目录>/plugins/anti_recall`
3. 重启 QQ

方式二（从源码构建）：

```bash
git clone https://github.com/qing-lin-z/LiteLoaderQQNT-Anti-Recall-Fix.git
cd LiteLoaderQQNT-Anti-Recall-Fix
npm install
```

然后把整个目录放进 `<QQ根目录>/plugins/anti_recall`（目录名必须是 `anti_recall`，与 manifest 的 `slug` 一致）。

注意：`main.js` 直接 `require("level-party")`，源码目录没有 `node_modules` 时主进程会加载失败，表现就是"装了但没效果、设置页空白"。务必用 release 包或自己 `npm install`。

## 配置

配置文件位于 `<插件数据目录>/anti_recall/config.json`，首次启动自动生成。

```json
{
  "saveDb": true,
  "saveAllMsg": true,
  "maxMsgSaveLimit": 10000,
  "deleteMsgCountPerTime": 500,
  "isAntiRecallSelfMsg": false,
  "maxImageDownloadPerMinute": 10,
  "enableTip": true,
  "enableShadow": true,
  "mainColor": "#ff6d6d"
}
```

`saveDb`：是否持久化到 leveldb（重启后仍可恢复）
`saveAllMsg`：是否把收到的每条消息都入库；关掉后只存命中撤回的消息，重启后旧消息恢复能力下降
`maxMsgSaveLimit` / `deleteMsgCountPerTime`：内存缓存条数上限与一次裁剪数量
`isAntiRecallSelfMsg`：是否也拦截自己撤回的消息
`maxImageDownloadPerMinute`：图片下载限速，`<=0` 时使用默认 10

图片缓存目录：`<插件数据目录>/anti_recall/images/`，可以随时清理，不影响文字消息。

## 已知限制

- 语音、视频、文件等附件不会被下载，只保留消息结构与本地缓存路径，原件被清后无法还原
- 图片需要服务端仍可访问或本地已缓存；rkey 过期且 md5 接口也取不到时只剩缩略图，这是服务端限制
- 内存缓存条数外且未入库的历史消息无法恢复
- 与本插件无关但值得注意：同一账号同时挂协议端（NapCat / SnowLuma 等 OneBot 实现）与官方客户端，容易触发账号风控下线，建议主号不要挂协议端

## 鸣谢

- [xh321](https://github.com/xh321)：原插件作者
- [LiteLoaderQQNT](https://github.com/LiteLoaderQQNT/LiteLoaderQQNT)：插件加载器
- LLOneBot / Lite-Tools：`imgDownloader.js` 与 rkey 处理的原始思路来源
- [Mzdyl/LiteLoaderQQNT_Install](https://github.com/Mzdyl/LiteLoaderQQNT_Install)：QQNT 完整性校验特征参考

## License

MIT，见 [LICENSE](LICENSE)。原版权归 XiaoHe321 所有，本分支修改部分版权归 qing-lin-z。

## 相关项目

- [QQNT-LiteLoader-OneClick](https://github.com/qing-lin-z/QQNT-LiteLoader-OneClick)：给 QQNT 一键安装 LiteLoaderQQNT，并统一插件目录

