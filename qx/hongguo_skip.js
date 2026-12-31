/**
 * 红果短剧 · 倒计时兜底 (仅在广告无法剔除、确认阈值由服务端下发时启用)
 * 放置: Quantumult X/Scripts/hongguo_skip.js
 * 挂载: [rewrite_local]  ^https?:\/\/API_HOST\/.* url script-response-body hongguo_skip.js
 * 说明: 只对"广告对象"(含 ad 特征键或 skip 字段)操作, 把 "看够 N 秒才能跳过" 改为 0, 并压缩广告素材时长;
 *       普通视频对象的 duration 不动; reward/unlock/gold 类接口整体放行
 */
const CFG = {
  SKIP_KEY_RE: /^(skip_?second|skip_?time|skip_?after|skip_?duration|countdown|wait_?time|must_?watch|min_?watch_?time|force_?watch_?time)$/i,
  DUR_KEY_RE: /^(duration|total_?duration|video_?duration|ad_?duration|play_?duration)$/i,
  AD_KEY_RE: /^(ad_id|adid|ad_type|ad_data|ad_info|ad_source|ad_log|creative_id|creative|material_id|cid|cid_list|pangle|click_url|download_url|impression_url|is_ad|isAd|ad_flag)$/i,
  MIN_DURATION: 0,
  SKIP_REWARD: true
};
const REWARD_RE = /(reward|unlock|gold|coin|激励|解锁|金币)/i;

const body = $response.body || "";
const url = $request.url || "";
let changed = 0;
let obj;

try { obj = JSON.parse(body); } catch (e) { $done({}); }

if (obj !== undefined && !(CFG.SKIP_REWARD && REWARD_RE.test(url))) {
  const isAdObject = (o) => {
    for (const k in o) {
      if (CFG.SKIP_KEY_RE.test(k) || CFG.AD_KEY_RE.test(k)) return true;
    }
    return false;
  };
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (!isAdObject(n)) {
      for (const k in n) walk(n[k]);
      return;
    }
    for (const k in n) {
      if (CFG.SKIP_KEY_RE.test(k)) {
        if (typeof n[k] === "number" && n[k] !== 0) { n[k] = 0; changed++; }
      } else if (CFG.DUR_KEY_RE.test(k) && typeof n[k] === "number") {
        if (n[k] > CFG.MIN_DURATION) { n[k] = CFG.MIN_DURATION; changed++; }
      } else {
        walk(n[k]);
      }
    }
  };
  walk(obj);
  if (changed) $done({ body: JSON.stringify(obj) });
  else $done({});
} else {
  $done({});
}
