/**
 * 红果短剧 · 下滑视频广告过滤  (Quantumult X script-response-body)
 * 放置: 文件 App -> 我的 iPhone / iCloud Drive -> Quantumult X/Scripts/hongguo_filter.js
 * 挂载: [rewrite_local]  ^https?:\/\/API_HOST\/.* url script-response-body hongguo_filter.js
 *
 * 特性:
 *   - 自动识别信息流/接口里的广告卡片并剔除, 下滑直接到正片
 *   - 不依赖固定字段名: 广告特征键 + 类型枚举 双重判定
 *   - 遇到 reward/unlock/gold 类接口不改写, 防止激励奖励失败
 *   - 解析失败原样放行, 不破坏页面
 * 调参: 只改 CFG, 不用动逻辑
 */
const CFG = {
  DEBUG: false,            // true: 每次请求都弹通知, 定位阶段再开
  MODE: "remove",          // "remove": 删除广告项 | "neutralize": 保留位置但清空素材
  NORMAL_TYPE: 1,          // neutralize 时把广告项改成普通视频枚举
  AD_TYPE_VALUES: [],      // 探测确认后填入广告枚举, 例如 [2, 3, 4]; 默认只靠特征键识别
  KEEP_IF_EMPTY: true,     // 删完列表为空时放弃改写, 防白屏
  NEUTRALIZE_TAIL: false,  // 广告在数组末尾时不删除而中和, 防分页 cursor 错位导致重复
  SKIP_REWARD: true        // reward/unlock/gold 接口直接放行
};

// ---- 常量 ----
const AD_KEY_RE = /^(ad_id|adid|ad_type|ad_data|ad_info|ad_source|ad_log|ad_url|ad_click|ad_click_url|creative_id|creative|creative_list|material_id|material|cid|pangle|open_url|click_url|deeplink|download_url|impression_url|track_url|log_url|is_ad|isAd|ad_flag)$/i;
const AD_TYPE_STR_RE = /^(ad|ads|advert|advertisement|promo|splash|feed_ad|splash_ad|video_ad)$/i;
const AD_TYPE_FIELD = ["type", "item_type", "card_type", "style", "render_type", "cell_type", "template_type"];
const REWARD_RE = /(reward|unlock|gold|coin|激励|解锁|金币|看广告)/i;

// ---- 判定 ----
function looksLikeAd(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return false;
  if (o.is_ad === true || o.isAd === true) return true;
  for (let i = 0; i < AD_TYPE_FIELD.length; i++) {
    const t = o[AD_TYPE_FIELD[i]];
    if (typeof t === "number" && CFG.AD_TYPE_VALUES.indexOf(t) !== -1) return true;
    if (typeof t === "string" && (AD_TYPE_STR_RE.test(t) || /(^|[_\-\s])ad([_\-\s]|$)/i.test(t))) return true;
  }
  for (const k in o) {
    if (AD_KEY_RE.test(k)) return true;
  }
  return false;
}

// ---- 中和: 保留数组位置, 让客户端认为这不是广告 ----
function neutralize(o) {
  for (let i = 0; i < AD_TYPE_FIELD.length; i++) {
    const k = AD_TYPE_FIELD[i];
    if (!(k in o)) continue;
    if (typeof o[k] === "number") o[k] = CFG.NORMAL_TYPE;
    else if (typeof o[k] === "string") o[k] = "video";
  }
  if ("is_ad" in o) o.is_ad = false;
  if ("isAd" in o) o.isAd = false;
  for (const k in o) {
    if (!AD_KEY_RE.test(k)) continue;
    const v = o[k];
    if (typeof v === "string") o[k] = "";
    else if (typeof v === "number") o[k] = 0;
    else if (Array.isArray(v)) o[k] = [];
    else if (v && typeof v === "object") o[k] = {};
    else o[k] = null;
  }
  const zeroFields = ["skip_second", "skip_time", "skip_after", "countdown", "must_watch", "min_watch_time", "wait_time", "duration", "total_duration", "video_duration"];
  for (let i = 0; i < zeroFields.length; i++) {
    if (zeroFields[i] in o && typeof o[zeroFields[i]] === "number") o[zeroFields[i]] = 0;
  }
  if ("video_url" in o) o.video_url = "";
  if ("play_url" in o) o.play_url = "";
  if ("main_url" in o) o.main_url = "";
  if ("media_url" in o) o.media_url = "";
}

// ---- 递归处理 ----
let stats = { removed: 0, neutralized: 0 };

function handleArray(arr) {
  if (!arr.length) return;
  let objCount = 0;
  let adCount = 0;
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i];
    if (it && typeof it === "object" && !Array.isArray(it)) {
      objCount++;
      if (looksLikeAd(it)) adCount++;
    }
  }
  if (!objCount) return;
  // 整个列表都是广告: 删掉会白屏, 直接不动这个数组
  if (CFG.KEEP_IF_EMPTY && CFG.MODE === "remove" && adCount === objCount) return;
  const before = arr.length;
  for (let i = arr.length - 1; i >= 0; i--) {
    const it = arr[i];
    if (looksLikeAd(it)) {
      const isTail = (i === before - 1) && CFG.NEUTRALIZE_TAIL;
      if (CFG.MODE === "neutralize" || isTail) { neutralize(it); stats.neutralized++; }
      else { arr.splice(i, 1); stats.removed++; }
    } else if (it && typeof it === "object" && !Array.isArray(it)) {
      deepWalk(it);
    }
  }
}

function deepWalk(n) {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) { handleArray(n); return; }
  for (const k in n) {
    const v = n[k];
    if (Array.isArray(v)) handleArray(v);
    else if (v && typeof v === "object") deepWalk(v);
  }
}

// ---- 主流程 ----
const body = $response.body || "";
const url = $request.url || "";

if (!body) {
  $done({});
} else if (CFG.SKIP_REWARD && REWARD_RE.test(url)) {
  $done({});
} else {
  let obj;
  try {
    obj = JSON.parse(body);
  } catch (e) {
    if (CFG.DEBUG) $notify("红果去广告", "解析失败: " + e.message, url);
    $done({});
  }
  if (obj !== undefined) {
    stats = { removed: 0, neutralized: 0 };
    deepWalk(obj);
    if (stats.removed || stats.neutralized) {
      if (CFG.DEBUG) $notify("红果去广告", "删除 " + stats.removed + " / 中和 " + stats.neutralized, url);
      $done({ body: JSON.stringify(obj) });
    } else {
      if (CFG.DEBUG) $notify("红果去广告", "未命中", url);
      $done({});
    }
  }
}
