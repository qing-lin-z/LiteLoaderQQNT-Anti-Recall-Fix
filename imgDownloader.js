//大部分摘自LLOneBot；图片处理已本地化，并加了下载限速/去重与关闭第三方 rkey 请求
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { statSync } = fs;

const IMAGE_HTTP_HOST = "https://gchat.qpic.cn";
const IMAGE_HTTP_HOST_NT = "https://multimedia.nt.qq.com.cn";

const DEFAULT_LIMIT_PER_MIN = 10;

const recentDownloads = [];
const knownPics = new Map();

function sniffExt(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50) return ".png";
  if (buf[0] === 0xff && buf[1] === 0xd8) return ".jpg";
  if (buf[0] === 0x47 && buf[1] === 0x49) return ".gif";
  if (buf[0] === 0x52 && buf[1] === 0x49) return ".webp";
  if (buf[0] === 0x42 && buf[1] === 0x4d) return ".bmp";
  return null;
}

function loadConfig() {
  try {
    const p = path.join(LiteLoader.path.data, "anti_recall", "config.json");
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch (e) {
    return {};
  }
}

function allowDownload() {
  const cfg = loadConfig();
  const limit = Number(cfg.maxImageDownloadPerMinute) > 0
    ? Number(cfg.maxImageDownloadPerMinute)
    : DEFAULT_LIMIT_PER_MIN;
  const now = Date.now();
  while (recentDownloads.length && now - recentDownloads[0] > 60000) {
    recentDownloads.shift();
  }
  if (recentDownloads.length >= limit) return false;
  recentDownloads.push(now);
  return true;
}

class ImgDownloader {
  get cacheDir() {
    return path.join(LiteLoader.path.data, "anti_recall", "images");
  }

  async getImageUrl(element) {
    if (!element) {
      return "";
    }
    const url = element.originImageUrl;
    const md5HexStr = element.md5HexStr;
    const md5Url = md5HexStr
      ? `${IMAGE_HTTP_HOST}/gchatpic_new/0/0-${md5HexStr.toUpperCase()}/0`
      : "";

    if (url) {
      const parsedUrl = new URL(IMAGE_HTTP_HOST + url);
      const imageAppid = parsedUrl.searchParams.get("appid");
      const isNewPic = imageAppid && ["1406", "1407"].includes(imageAppid);
      if (isNewPic) {
        // 只用 URL 里自带的 rkey，不再向第三方服务要 rkey：
        // 第三方 rkey 服务既不稳定，也会让客户端产生与实际聊天无关的外部请求。
        const rkey = parsedUrl.searchParams.get("rkey");
        if (rkey) {
          return IMAGE_HTTP_HOST_NT + url;
        }
        this.output("No rkey in url, fallback to md5 url");
        return md5Url || IMAGE_HTTP_HOST_NT + url;
      }
      return IMAGE_HTTP_HOST + url;
    } else if (md5HexStr) {
      return md5Url;
    }
    this.output("Pic url get error:", element);
    return "";
  }

  isUsable(localPath) {
    try {
      return !!localPath && fs.existsSync(localPath) && statSync(localPath).size > 100;
    } catch (e) {
      return false;
    }
  }

  isImage(body) {
    return Buffer.isBuffer(body) && body.length > 100 && !!sniffExt(body);
  }

  async downloadPic(msgItem) {
    if (!Array.isArray(msgItem?.elements)) {
      return;
    }
    const thumbs = (p) =>
      new Map([
        [0, p],
        [198, p],
        [720, p],
      ]);

    for (const el of msgItem.elements) {
      const pic = el?.picElement;
      if (!pic) continue;

      if (this.isUsable(pic.sourcePath)) {
        pic.thumbPath = thumbs(pic.sourcePath);
        continue;
      }

      const key = pic.md5HexStr || String(msgItem.msgId);
      const hit = knownPics.get(key);
      if (hit && this.isUsable(hit)) {
        pic.sourcePath = hit;
        pic.thumbPath = thumbs(hit);
        this.output("Pic dedup hit:", hit);
        continue;
      }

      if (!allowDownload()) {
        this.output("Download throttled (per-minute limit reached), skip msgId=", msgItem.msgId);
        continue;
      }

      let body = null;
      try {
        const picUrl = await this.getImageUrl(pic);
        this.output("Download lost pic(s)... url=", picUrl, "msgId=", msgItem.msgId);
        body = await this.request(picUrl);
      } catch (e) {
        this.output("Download error", e);
      }

      if (!this.isImage(body) && pic.md5HexStr) {
        try {
          body = await this.request(`${IMAGE_HTTP_HOST}/gchatpic_new/0/0-${pic.md5HexStr.toUpperCase()}/0`);
        } catch (e) {
          this.output("Download error", e);
        }
      }

      if (!this.isImage(body)) {
        this.output("Picture unavailable, leave it as is. md5=", pic.md5HexStr, "msgId=", msgItem.msgId);
        continue;
      }

      const ext = sniffExt(body) || ".jpg";
      const name = (pic.md5HexStr ? pic.md5HexStr.toLowerCase() : String(msgItem.msgId)) + ext;
      const dir = this.cacheDir;
      fs.mkdirSync(dir, { recursive: true });
      const target = path.join(dir, name);
      fs.writeFileSync(target, body);
      pic.sourcePath = target;
      pic.thumbPath = thumbs(target);
      knownPics.set(key, target);
      this.output("Pic cached:", target);
    }
  }

  async request(url, redirects = 0) {
    if (!url) throw new Error("empty url");
    return new Promise((resolve, reject) => {
      const protocol = url.startsWith("https") ? https : http;
      const req = protocol.get(url);
      req.on("error", (error) => {
        this.output("Download error", error);
        reject(error);
      });
      req.on("response", (res) => {
        if (res.statusCode >= 300 && res.statusCode <= 399 && redirects < 5) {
          return resolve(this.request(res.headers.location, redirects + 1));
        }
        const chunks = [];
        res.on("error", (error) => {
          this.output("Download error", error);
          reject(error);
        });
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve(Buffer.concat(chunks)));
      });
    });
  }

  output(...args) {
    console.log("\x1b[32m%s\x1b[0m", "Anti-Recall:", ...args);
  }
}

module.exports.ImgDownloader = ImgDownloader;
