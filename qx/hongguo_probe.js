/**
 * 红果短剧 · 广告字段探测 (只观察, 不改写)
 * 放置: Quantumult X/Scripts/hongguo_probe.js
 * 挂载: [rewrite_local]  ^https?:\/\/API_HOST\/.* url script-response-body hongguo_probe.js
 * 注意: 探测和 hongguo_filter.js 一次只开一个; 探测时先关掉其他 reject 规则, 否则抓不到原始响应
 */
const CFG = { MAX_HITS: 20, BODY_PREVIEW: 400, CHUNK: 700 };

const body = $response.body || "";
const url = $request.url || "";
const status = ($response.statusCode !== undefined) ? $response.statusCode : 0;

let msg = "URL: " + url + "\n状态: " + status + "\n长度: " + body.length + "\n";

try {
  const obj = JSON.parse(body);
  const hits = [];
  const walk = (n, path) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach((v, i) => walk(v, path + "[" + i + "]")); return; }
    for (const k in n) {
      if (/^(ad|ads|ad_id|adid|ad_type|ad_data|ad_info|ad_source|ad_log|ad_flag|creative|creative_id|material|material_id|cid|cname|promo|splash|skip_second|skip_time|skip_after|countdown|duration|must_watch|min_watch_time|reward|unlock|item_type|card_type|cell_type|template_type|type|style|is_ad|isAd)$/i.test(k)) {
        const v = n[k];
        const s = (v && typeof v === "object") ? JSON.stringify(v).slice(0, 100) : String(v);
        hits.push(path + "." + k + " = " + s);
      }
      walk(n[k], path + "." + k);
    }
  };
  walk(obj, "$");
  msg += "命中字段(" + hits.length + "):\n" + hits.slice(0, CFG.MAX_HITS).join("\n") + "\n\n响应开头:\n" + body.slice(0, CFG.BODY_PREVIEW);
} catch (e) {
  msg += "非 JSON 响应(" + e.message + ")\n原文开头:\n" + body.slice(0, CFG.BODY_PREVIEW);
}

let i = 0;
while (i < msg.length) {
  $notify("红果探测", i === 0 ? "抓包结果" : "续", msg.slice(i, i + CFG.CHUNK));
  i += CFG.CHUNK;
}
$done({}); // 原样放行
