function main(config) {
  // ################ 新增：节点自动选择组 ################
  config["proxy-groups"] ??= [];
  config.proxies ??= [];

  const myGroup = "🤖 自动选择(香港)";
  // 名称中只要出现以下任一关键词（不区分大小写）
  const KEYWORDS = ["香港", "hk"];
  const matchNode = (name) => {
    if (typeof name !== "string") return false;
    const lower = name.toLowerCase();
    return KEYWORDS.some((k) => lower.includes(k.toLowerCase()));
  };

  // 自动查找所有包含香港关键词的节点
  const selectedNodes = config.proxies
    .filter((p) => p && typeof p.name === "string" && matchNode(p.name))
    .map((p) => p.name);

  // 如果还没有这个组，就创建一个
  if (!config["proxy-groups"].some((g) => g.name === myGroup)) {
    config["proxy-groups"].push({
      name: myGroup,
      type: "url-test",
      url: "http://www.gstatic.com/generate_204",
      interval: 600,
      tolerance: 150,
      proxies: selectedNodes.length ? selectedNodes : ["DIRECT"],
    });
  }

  // 把它插入「节点选择」组的最前面
  const target = config["proxy-groups"].find((g) => g.name.includes("节点选择"));
  if (target) {
    target.proxies ??= [];
    if (!target.proxies.includes(myGroup)) {
      target.proxies.unshift(myGroup);
    }
  }
  // ################ 新增结束 ################

  // 自定义：直连 + 指定局域网设备不走代理
  // 不走代理的设备（来源 IP）
  const bypassDevices = [
    // 这台设备的所有流量直连
    "10.10.10.100/32",
  ];

  // 不走代理的直连域名
  const myDirectDomains = [
    // "example.com",
    "19970101.xyz",
    "snssdk.com",
    "muguacloud.ninja",
    "appstorrent.ru",
    "trae.cn",
    "cnb.cool",
    "deepseek.com",
  ];

  // 不走代理的设备直连端口
  const myDirectPorts = ["65010"];

  // ################ 生成规则 ################
  // IP 规则
  const sourceRules = bypassDevices.map((ip) => `SRC-IP-CIDR,${ip},DIRECT`);

  // 端口规则
  const portRules = myDirectPorts.map((p) => `DST-PORT,${p},DIRECT`);

  // 直连规则
  const directRules = [
    ...myDirectDomains.map((d) => `DOMAIN-SUFFIX,${d},DIRECT`),
    // Cloudflare
    "DOMAIN-SUFFIX,cloudflare.com,DIRECT",
    // 腾讯服务
    "DOMAIN-SUFFIX,qq.com,DIRECT",
    "DOMAIN-SUFFIX,tencentgames.com,DIRECT",
    "DOMAIN-SUFFIX,tencentyun.com,DIRECT",
    "DOMAIN-SUFFIX,myqcloud.com,DIRECT",
    "DOMAIN-SUFFIX,qcloud.com,DIRECT",
    "DOMAIN-SUFFIX,tencent-cloud.net,DIRECT",
    "DOMAIN-SUFFIX,gtimg.com,DIRECT",
    "DOMAIN-SUFFIX,idqqimg.com,DIRECT",
    "DOMAIN-SUFFIX,qpic.cn,DIRECT",
    "DOMAIN-SUFFIX,wegame.com,DIRECT",
    "DOMAIN-SUFFIX,sngsdk.com,DIRECT",
    "DOMAIN-SUFFIX,tcdnos.com,DIRECT",
    // 所有中国 IP 直连
    "GEOIP,CN,DIRECT,no-resolve",
  ];

  if (!Array.isArray(config.rules)) config.rules = [];

  // 来源 IP 规则放在最前面（优先级最高），再接域名直连规则，最后是订阅原规则
  config.rules = sourceRules.concat(directRules, portRules, config.rules);

  // ################ DNS 返回真实 IP ################
  if (config.dns && Array.isArray(config.dns["fake-ip-filter"])) {
    const realIp = [
      "+.qq.com", "+.tencentgames.com", "+.myqcloud.com",
      "+.gtimg.com", "+.tencentyun.com", "+.qcloud.com",
      "+.pool.ntp.org", "+.ntp.org.cn", "ntp.*.com","1.ntp.*.com",
      ...myDirectDomains.map(d => `+.${d}`),
    ];
    config.dns["fake-ip-filter"] = config.dns["fake-ip-filter"].concat(realIp);
  }

  return config;
}
