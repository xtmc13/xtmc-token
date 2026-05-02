# XTMC 代币部署完整教程

> 整理时间：2026-05-01
> 网络：Ethereum Mainnet（以太坊主网）
> 工具：MetaMask + 终端 + Node.js + Uniswap

---

## 一、项目概览

### 代币基本信息

| 项目 | 值 |
|------|-----|
| 代币名称 | XTMC |
| 代币符号 | XTMC |
| 总供应量 | 168,888,880 XTMC |
| 代币精度 | 18 位 |
| 合约地址 | `0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1` |
| 池子地址 | `0x18d843dc00e2C8B3FbD54b7a18f9ac412469E185` |
| 初始价格 | $0.0005 / XTMC |
| 初始市值 | ~$84,444 |
| 流动性 | 0.0025 WETH + 15000 XTMC |

### 分配方案

```
总量      168,888,880 XTMC
────────────────────────────────
👑 团队    30% = 50,666,664  (12个月线性锁仓)
💧 流动性  25% = 42,222,220
🎁 社区    15% = 25,333,332
🏛️ 金库    20% = 33,777,776
🌱 生态    10% = 16,888,888  (4年线性释放, 存于合约)
```

---

## 二、合约功能清单

| 功能 | 说明 |
|------|------|
| UUPS 升级 | 可通过代理升级合约代码 |
| AccessControl 9角色 | 细粒度权限管理 |
| 税收 0.3% | 买卖各 0.3%，最高可调到 5% |
| 黑名单 | 可冻结恶意地址 |
| 防鲸 | 可设置单笔最大交易量 |
| 锁仓 | 团队代币 12 个月线性解锁 |
| 空投 | 批量转账最多 200 人 |
| 流动性锁 | 可锁定 LP 代币 |
| 回购销毁 | 用 ETH 回购 XTMC 并销毁 |
| 治理投票 | 社区提案 + 投票 |
| 暂停 | 紧急情况下暂停转账 |

### 9 个管理角色

| 角色 | 职责 |
|------|------|
| DEFAULT_ADMIN | 最高权限，授予/撤销其他角色 |
| TAX_MANAGER | 调整税率 |
| PAUSER | 暂停/恢复转账 |
| BLACKLIST_MANAGER | 管理黑名单 |
| UPGRADER | 升级合约 |
| CONFIG_MANAGER | 配置 AMM、防鲸限额 |
| EXEMPTION_MANAGER | 管理免税/免限名单 |
| AIRDROP_MANAGER | 执行空投 |
| ECOSYSTEM_MANAGER | 释放生态基金 |
| LIQUIDITY_MANAGER | 锁定/解锁流动性 |
| UPGRADER | 升级合约代码 |

---

## 三、项目文件结构

```
xtmc-token/
├── XTMC.sol                  # 🔥 合约源码（524行）
├── XTMC.abi.json             # ABI 接口文件
├── deploy-mainnet.js         # 部署脚本
├── create-pool.js            # 建池脚本
├── add-liquidity.js          # 添加流动性脚本
├── finish-pool.js            # 完成建池脚本
├── all-in-one.js             # 一键部署+建池脚本
├── setup.js                  # 设置税率+AMM脚本
├── etherscan-input.json      # ✅ Etherscan 验证用文件
├── deployment.json           # 部署记录
├── pool-info.json            # 池子信息
├── proxy-build.json          # ERC-1967 代理 bytecode
├── backups/
│   ├── XTMC_FINAL.sol        # 最终版备份
│   ├── XTMC_v2_XTMC名字.sol  # v2 备份
│   └── ...                   # 其他备份
├── ~/xtmc-backup-1/          # 独立备份 1
├── ~/xtmc-backup-2/          # 独立备份 2
└── ~/xtmc-backup-3/          # 独立备份 3
```

---

## 四、完整部署流程

### 步骤 0：准备工作

```
1. 创建 MetaMask 钱包
2. 记下 12 个助记词，抄在纸上（！不存手机！）
3. 从币安提 ETH 到 MetaMask（ERC20 网络）
   提 0.005-0.01 ETH 即可
```

### 步骤 1：编译合约

```bash
cd /root/.openclaw/workspace/xtmc-token
# 编译已经配置在 deploy-mainnet.js 中，会自动进行
# via-IR 模式，Solidity 0.8.26
```

### 步骤 2：部署合约

```bash
cd /root/.openclaw/workspace/xtmc-token
PRIVATE_KEY=0x你的私钥 node deploy-mainnet.js
```

部署流程：
1. 编译合约 → 2. 部署逻辑合约 → 3. 部署 ERC-1967 代理 → 4. 自动初始化

### 步骤 3：建 Uniswap V2 池子

```bash
cd /root/.openclaw/workspace/xtmc-token
PRIVATE_KEY=0x你的私钥 node all-in-one.js
```

一键完成：
1. 关税 → 2. 创建 pair → 3. 免税池子 → 4. Approve → 5. Wrap ETH → 6. Add Liquidity → 7. 恢复税 → 8. setAMM

### 步骤 4：验证合约（待做，需电脑）

```
1. 打开 etherscan.io 合约页面
2. 点 Verify and Publish
3. 选择 Solidity (Standard JSON Input) → v0.8.26 → MIT
4. 上传 etherscan-input.json
```

---

## 五、关键合约地址

### 🟢 现在使用的（新）

| 用途 | 地址 |
|------|------|
| 代币 | `0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1` |
| 池子 | `0x18d843dc00e2C8B3FbD54b7a18f9ac412469E185` |

### 🔴 已废弃的（旧，已撤回）

| 用途 | 地址 |
|------|------|
| 旧代币 | `0x51e0DAdbcB76371617F8eAF582e3c05f9F24b4b7` |
| 旧池子 | `0xEa67a36B055098b3eF07e3fADAD5B6EC61B22984` |

---

## 六、外部链接

| 平台 | 地址 |
|------|------|
| Etherscan 代币 | https://etherscan.io/token/0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1 |
| DexScreener | https://dexscreener.com/ethereum/0x18d843dc00e2C8B3FbD54b7a18f9ac412469E185 |
| Uniswap 购买 | https://app.uniswap.org/swap?chain=mainnet&inputCurrency=ETH&outputCurrency=0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1 |

---

## 七、合约核心机制详解

### 税收机制

```
买/卖交易 → 扣 0.3% → 转到 taxReceiver（你的地址）
税率可调：0% ~ 5%（MAX_TAX=500 = 5%）
setTax(30, 30) → 买卖各 0.3%
```

### 锁仓机制

```
团队代币 50,666,664 XTMC → 12 个月线性解锁
每天解锁约 138,726 XTMC
通过 releaseVestedTokens() 领取
```

### 生态基金

```
16,888,888 XTMC 存于合约地址
4 年线性释放
只能由 ECOSYSTEM_MANAGER 调用 releaseEcosystemFund()
每次释放不超过 getReleasableEcosystemFund()
```

### 治理投票

```
持有 ≥ 1% 总量可发起提案
投票期 3 天
通过需要 ≥ 5% 投票率
使用 snapshotTotalSupply 防闪电贷
```

---

## 八、常见操作命令

### 查看合约信息

```bash
cd /root/.openclaw/workspace/xtmc-token
node -e "
const{ethers}=require('ethers');
(async()=>{
const p=new ethers.JsonRpcProvider('https://ethereum-rpc.publicnode.com');
const t=new ethers.Contract('0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1',
  ['function name() view returns(string)','function totalSupply() view returns(uint256)','function balanceOf(address) view returns(uint256)','function buyTax() view returns(uint256)'],p);
console.log('名称:',await t.name());
console.log('总量:',ethers.formatEther(await t.totalSupply()));
console.log('税率:',(await t.buyTax()).toString());
})();
"
```

### 改税率

```bash
node -e "
const{ethers}=require('ethers');
(async()=>{
const w=new ethers.Wallet('你的私钥',new ethers.JsonRpcProvider('https://ethereum-rpc.publicnode.com'));
const t=new ethers.Contract('0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1',['function setTax(uint256,uint256) external'],w);
const tx=await t.setTax(30,30);
console.log('tx:',tx.hash);
await tx.wait();
console.log('OK');
})();
"
```

### 空投

```bash
node -e "
const{ethers}=require('ethers');
(async()=>{
const w=new ethers.Wallet('你的私钥',new ethers.JsonRpcProvider('https://ethereum-rpc.publicnode.com'));
const recipients=['0x地址1','0x地址2'];
const amounts=[ethers.parseEther('50'),ethers.parseEther('50')];
const t=new ethers.Contract('0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1',['function multiTransfer(address[],uint256[]) external'],w);
const tx=await t.multiTransfer(recipients,amounts);
await tx.wait();
console.log('空投成功');
})();
"
```

---

## 九、⚠️ 重要注意事项

### 安全第一

1. **私钥绝不在网上发送！** 助记词/私钥只在本地使用
2. **助记词写在纸上**，不要截图，不要存手机
3. **管理员权限集中** — 你一个人拥有全部 9 个角色
4. **以后建议转 Gnosis Safe 多签**

### Gas 费认知

```
每笔交易都消耗 ETH（Gas 费）
- 部署合约：~0.001 ETH
- 改税/设置：~0.0002 ETH
- 建池：~0.001 ETH
- 失败交易也扣 Gas，不退
```

### 交易失败常见原因

- ETH 余额不足
- Gas 太低排队等不到
- tax 没关导致 addLiquidity 失败
- 池子不免税 → 转账被扣税 → Uniswap 收到少 → revert

### 池子建不成的解决方案

```
1. 先把 tax 设为 0
2. 创建 pair（如需要）
3. 把 pair 标记为免税
4. approve XTMC 和 WETH
5. addLiquidity
6. 恢复税率
7. setAMM(pair, true)
```

---

## 十、推广清单

| 事项 | 状态 | 说明 |
|------|------|------|
| X 账号 | ✅ @XTMC13 | |
| 首条推文 | ✅ | 介绍 XTMC |
| 空投推文 | ✅ | 吸引第一批人 |
| Etherscan 验证 | ❌ | 待做 |
| 上传 Logo | ❌ | 待做 |
| TG 群 | ❌ | 有人气了再建 |
| CoinMarketCap | ❌ | 等有交易量 |
| 官网 | ❌ | 可选 |

---

## 十一、知识要点

### 基础概念

- **ERC-20**：以太坊代币标准
- **UUPS**：可升级代理模式，比 TransparentProxy 省 Gas
- **AccessControl**：OpenZeppelin 权限框架，比 Ownable 更安全
- **Uniswap V2**：去中心化交易所，x*y=k 定价
- **LP Token**：流动性提供者证明，代表你在池子里的份额
- **WETH**：包装过的 ETH，ERC-20 格式，可以和别的代币配对
- **零地址**：`0x000...0`，以太坊黑洞，发到这里的币永久销毁

### 价格计算公式

```
价格 = 池子 ETH / 池子 XTMC
市值 = 总供应量 × 价格

例如：
0.0025 ETH / 15000 XTMC = 0.00000017 ETH/XTMC
× $3000/ETH = $0.0005
× 168,888,880 = $84,444 市值
```

---

## 十二、开发账目

```
初始 ETH:  0.0066  (从币安提 $20)
部署合约: -0.0012
建池失败: -0.0008 (多次尝试)
重新部署: -0.0012
建池成功: -0.0020
Gas消耗:  -0.0005 (关税、授权等)
────────────────────────────
剩余 ETH:  0.0012 (≈ $3.6)

旧池撤回: +0.001 WETH + 10000 XTMC
```

---

> 🎭 以上为 XTMC 代币项目完整开发笔记，整理于 2026-05-01 晚。

---

## 十三、推广网站

### 网站概述

部署后需要一个专业的对外展示页面，让社区了解项目。选择了纯 HTML 单页方案：
- ✅ 零依赖，不需要 npm install
- ✅ 一个文件就能跑，`python3 -m http.server 8899`
- ✅ 速度极快，没有任何框架包袱

### 网站地址
- **URL**: `http://43.165.169.27:8899/`
- **文件**: `/root/.openclaw/workspace/xtmc-token/index.html`
- **启动**: `cd xtmc-token && python3 -m http.server 8899`

### 网站结构

| 版块 | 内容 | 亮点 |
|------|------|------|
| Hero | 大标题 + 标签 + 按钮 | 渐变文字、光晕背景 |
| 统计栏 | 总量/价格/市值/税率 | 4 列数据卡片 |
| 关于 | 双语介绍 + 合约地址 | 一键复制按钮 |
| 代币经济 | 彩色分配条 | 可视化占比 |
| 功能 | 9 张功能卡片 | 悬停上浮动画 |
| 路线图 | 4 阶段时间线 | 紫色圆点标记 |
| 安全审计 | 9 项检查结果 | 全部 ✅ |
| FAQ | 4 个常见问题 | 中英双语 |
| 社区 | X + Telegram | 超链接按钮 |

### 技术要点

```css
/* 核心设计系统 */
:root {
  --bg: #08081c;        /* 深色背景 */
  --purple: #8b5cf6;    /* 主色调 */
  --grad: linear-gradient(135deg, #6366f1, #a855f7);
}

/* 中英切换原理 */
.zh, .en { display: none; }           /* 默认隐藏 */
.zh.active, .en.active { display: inline; }  /* JS 切换 */

/* JavaScript */
function L(l) {
  // 移除所有 active，给指定语言加 active
}
```

### 部署到 GitHub Pages（待完成）

```bash
# 1. 在 GitHub 创建空仓库（不要勾选 README）
# 2. 推送
cd xtmc-token
git remote add origin git@github.com:你的用户名/xtmc-token.git
git push -u origin main

# 3. GitHub 仓库 → Settings → Pages
#    Source: Deploy from a branch → main → / (root) → Save
# 4. 等 2 分钟
#    网站出现在: https://你的用户名.github.io/xtmc-token/
```

GitHub Pages 优点：
- 完全免费
- 自动 HTTPS
- 全球 CDN 加速
- 推送即更新，不需要登录服务器

### 学习要点：大文件写入

HTML 文件 20KB+，用 write 工具可能被截断。解决方法：
```bash
# 用 Python 写大文件
python3 << 'EOF'
with open('index.html', 'w') as f:
    f.write(content)
EOF
```

---

## 十四、Git 版本管理

### 初次设置

```bash
cd xtmc-token
git init
git branch -m main          # 改用 main 分支

# .gitignore 排除敏感文件
echo "node_modules/
.env
wallet.json
*.key
*.pem" > .gitignore

# 首次提交
git add index.html .gitignore
git commit -m "网站初版"
```

### ⚠️ 安全提醒

以下文件绝对不能推送到 GitHub：
- `wallet.json` — 包含私钥
- 任何含 `privateKey`、`mnemonic` 的 JS 文件
- 部署脚本如果硬编码了私钥，推送前必须清理

建议做法：
```javascript
// ❌ 危险 — 私钥写死在代码里
const privateKey = "0xabc123...";

// ✅ 安全 — 从环境变量读取
const privateKey = process.env.PRIVATE_KEY;

// ✅ 安全 — 从文件读取（文件在 .gitignore 里）
const wallet = JSON.parse(fs.readFileSync('wallet.json'));
```

---

## 十五、后续计划

### 短期
- [ ] 网站推到 GitHub Pages（需要 GitHub 用户名）
- [ ] 持续在 X 发帖互动
- [ ] 首轮空投给早期关注者
- [ ] 等 ETH 到账后加流动性

### 中期
- [ ] DexScreener 出现第一笔真实交易
- [ ] 社区建 Telegram 群
- [ ] CoinMarketCap / CoinGecko 上架申请
- [ ] 流动性锁仓（增加信任）

### 长期
- [ ] 中心化交易所申请（MEXC, LBank）
- [ ] 社区治理启动
- [ ] 生态合作
- [ ] 跨链桥

---

> 📝 **备份说明**：此文档已有 3 份独立备份，防止丢失。
