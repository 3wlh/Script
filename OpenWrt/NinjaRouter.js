// ======================= 配置常量 =======================
const AUTO_GROUPS = [
  { name: "🤖 自动选择(香港)", keywords: ["香港", "hk"] },
  // { name: "🤖 自动选择(台湾)", keywords: ["台湾", "tw"] },
];

// 过滤已有分组时，节点名需命中以下关键词才保留
const KEEP_KEYWORDS = ["香港", "hk", "台湾", "tw", "v3"];

// 不参与过滤的组
const SKIP_GROUPS = ["GLOBAL"];

// 不走代理的设备（来源 IP）
const BYPASS_DEVICES = [
  "10.10.10.100/32",
];

// 不走代理的直连域名
const DIRECT_DOMAINS = [
  "19970101.xyz",
  "snssdk.com",
  "cloudflare.com",
  "muguacloud.ninja",
  "appstorrent.ru",
  "trae.cn",
  "cnb.cool",
  "deepseek.com",
  "bigmodel.cn",
];

// 不走代理的端口
const DIRECT_PORTS = ["65010"];

// 内置直连域名（腾讯/CF 等固定列表）
const BUILTIN_DIRECT = [
  "cloudflare.com",
  "qq.com", "tencentgames.com", "tencentyun.com", "myqcloud.com",
  "qcloud.com", "tencent-cloud.net", "gtimg.com", "idqqimg.com",
  "qpic.cn", "wegame.com", "sngsdk.com", "tcdnos.com",
];

// DNS 需返回真实 IP 的域名（直接列表，会与 DIRECT_DOMAINS 合并去重）
const REAL_IP_DOMAINS = [
  "qq.com", "tencentgames.com", "myqcloud.com",
  "gtimg.com", "tencentyun.com", "qcloud.com",
  "pool.ntp.org", "ntp.org.cn", "time.windows.com", "s1c.time.edu.cn",
];

// ======================= 工具函数 =======================
/** 名称匹配：keywords 传空则用 KEEP_KEYWORDS */
function matchNode(name, keywords) {
  if (typeof name !== "string") return false;
  const list = keywords && keywords.length ? keywords : KEEP_KEYWORDS;
  const lower = name.toLowerCase();
  return list.some(k => lower.includes(k.toLowerCase()));
}

/** 数组去重 */
function uniq(arr) {
  return [...new Set(arr)];
}

// ======================= 子函数 =======================
/**
 * 第一步：过滤已有分组，只保留命中 KEEP_KEYWORDS 的节点；
 * 再新建 AUTO_GROUPS 中定义的自动选择组，并插入"节点选择"最前。
 */
function addAutoSelectGroups(config) {
  config["proxy-groups"] ??= [];
  config.proxies ??= [];

  const nodeNames = new Set(
    config.proxies
      .filter(p => p && typeof p.name === "string")
      .map(p => p.name)
  );

  // 1. 过滤已有分组
  for (const g of config["proxy-groups"]) {
    if (!g || !Array.isArray(g.proxies)) continue;
    if (SKIP_GROUPS.includes(g.name)) continue;

    g.proxies = g.proxies.filter(item => {
      // 非节点引用（组名 / DIRECT / REJECT / PASS）保留
      if (!nodeNames.has(item)) return true;
      return matchNode(item);
    });

    if (g.proxies.length === 0) g.proxies = ["DIRECT"];
  }

  // 2. 新建自动选择组
  const target = config["proxy-groups"].find(g => g.name.includes("节点选择"));
  if (target) target.proxies ??= [];

  for (const g of AUTO_GROUPS) {
    const selectedNodes = config.proxies
      .filter(p => p && typeof p.name === "string" && matchNode(p.name, g.keywords))
      .map(p => p.name);

    if (!config["proxy-groups"].some(x => x.name === g.name)) {
      config["proxy-groups"].push({
        name: g.name,
        type: "url-test",
        url: "http://www.gstatic.com/generate_204", // 注意：无空格
        interval: 600,
        tolerance: 150,
        proxies: selectedNodes.length ? selectedNodes : ["DIRECT"],
      });
    }

    if (target && !target.proxies.includes(g.name)) {
      target.proxies.unshift(g.name);
    }
  }
}

/**
 * 第二步：向 config.rules 顶部插入直连规则。
 * 顺序：来源 IP > 直连域名 > 直连端口 > 原规则
 */
function addDirectRules(config) {
  const sourceRules = BYPASS_DEVICES.map(ip => `SRC-IP-CIDR,${ip},DIRECT`);
  const portRules   = DIRECT_PORTS.map(p => `DST-PORT,${p},DIRECT`);
  const directRules = [
    ...DIRECT_DOMAINS.map(d => `DOMAIN-SUFFIX,${d},DIRECT`),
    ...BUILTIN_DIRECT.map(d => `DOMAIN-SUFFIX,${d},DIRECT`),
    "GEOIP,CN,DIRECT,no-resolve",
  ];

  if (!Array.isArray(config.rules)) config.rules = [];

  // 去掉旧规则里可能存在的重复（防止脚本重复运行堆叠）
  const injected = uniq([...sourceRules, ...directRules, ...portRules]);
  const existing = config.rules.filter(r => !injected.includes(r));

  config.rules = [...injected, ...existing];
}

/**
 * 第三步：把直连域名加入 fake-ip-filter，确保 DNS 返回真实 IP。
 */
function updateFakeIpFilter(config) {
  if (!config.dns || !Array.isArray(config.dns["fake-ip-filter"])) return;

  const extra = [
    ...REAL_IP_DOMAINS.map(d => `+.${d}`),
    ...DIRECT_DOMAINS.map(d => `+.${d}`),
  ];
  
   extra.push("ntp.*.com", "1.ntp.*.com");

  config.dns["fake-ip-filter"] = uniq([
    ...config.dns["fake-ip-filter"],
    ...extra,
  ]);
}

// ======================= 主函数 =======================
function main(config) {
  addAutoSelectGroups(config);
  addDirectRules(config);
  updateFakeIpFilter(config);
  return config;
}
