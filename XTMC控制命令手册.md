# XTMC 合约控制命令大全

> 钱包: `0xfD9935533de86283e90C3d7D4482896cb0DcA9bc`
> 合约: `0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1`
> Uniswap 池: `0x18d843dc00e2C8B3FbD54b7a18f9ac412469E185`
> Uniswap Router: `0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D`
> WETH: `0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2`

---

## 一、9 个管理角色

| 角色 | 英文名 | 权限范围 |
|------|--------|----------|
| 👑 超级管理员 | DEFAULT_ADMIN_ROLE | 可以分配/撤销所有角色 |
| 💸 税务管理 | TAX_MANAGER_ROLE | 调整税率、税收到账地址 |
| ⏸️ 暂停管理 | PAUSER_ROLE | 暂停/恢复所有转账 |
| 🚫 黑名单 | BLACKLIST_MANAGER_ROLE | 冻结/解冻地址 |
| 🔧 升级管理 | UPGRADER_ROLE | 升级合约代码 |
| ⚙️ 配置管理 | CONFIG_MANAGER_ROLE | 防鲸限额、AMM 标记、WETH 地址、回购销毁 |
| 🏷️ 豁免管理 | EXEMPTION_MANAGER_ROLE | 免税/额度豁免 |
| 🪂 空投管理 | AIRDROP_MANAGER_ROLE | 批量发送代币 |
| 🌱 生态管理 | ECOSYSTEM_MANAGER_ROLE | 释放生态基金 |
| 💧 流动性管理 | LIQUIDITY_MANAGER_ROLE | 锁仓 LP / 解锁 LP |

---

## 二、税务控制 💸

### 2.1 调整税率
```
setTax(买入税率, 卖出税率)
权限: TAX_MANAGER_ROLE
税率单位: 基点 (100 = 1%)
最大值: 500 (5%)
```

**当前:** 买入 30 (0.3%), 卖出 30 (0.3%)

```bash
# 示例：调到 1% 买入 + 2% 卖出
setTax(100, 200)

# 示例：取消所有税
setTax(0, 0)

# 示例：恢复默认
setTax(30, 30)
```

### 2.2 修改税收到账地址
```
setTaxReceiver(新地址)
权限: TAX_MANAGER_ROLE
```
税收自动打入这个地址，旧地址免税标记自动清除，新地址自动免税。

---

## 三、暂停/恢复 ⏸️

### 3.1 暂停所有转账
```
pause()
权限: PAUSER_ROLE
```
紧急情况冻结所有代币转账（买卖都停）。

### 3.2 恢复转账
```
unpause()
权限: PAUSER_ROLE
```

---

## 四、黑名单控制 🚫

### 4.1 拉黑地址
```
setBlacklist(地址, true)
权限: BLACKLIST_MANAGER_ROLE
```
被拉黑的地址不能收发 XTMC。

### 4.2 解除黑名单
```
setBlacklist(地址, false)
权限: BLACKLIST_MANAGER_ROLE
```

---

## 五、防鲸控制 ⚙️

### 5.1 设置单笔交易上限
```
setMaxTransactionAmount(数量)
权限: CONFIG_MANAGER_ROLE
单位: wei (带 18 位小数)
```
```bash
# 限制每笔最多 1,000,000 XTMC
setMaxTransactionAmount(1000000000000000000000000)

# 取消限制
setMaxTransactionAmount(0)
```

### 5.2 豁免某地址的限额
```
excludeFromMaxTx(地址, true)   # 不受单笔上限限制
excludeFromMaxTx(地址, false)  # 恢复限制
权限: EXEMPTION_MANAGER_ROLE
```
通常用来豁免团队地址、空投地址、合约地址。

---

## 六、免税控制 🏷️

### 6.1 免税地址
```
excludeFromTax(地址, true)   # 该地址转账不收税
excludeFromTax(地址, false)  # 恢复收税
权限: EXEMPTION_MANAGER_ROLE
```
**当前已免税:** deployer 钱包、Uniswap 池子。

⚠️ 重要: 如果要给池子加流动性，必须先免税！

---

## 七、AMM 池子标记 ⚙️

### 7.1 标记/取消 AMM
```
setAMM(地址, true)   # 标记为 AMM 池子（卖出税生效）
setAMM(地址, false)  # 取消标记
权限: CONFIG_MANAGER_ROLE
```
被标记为 AMM 的地址，别人往这个地址转代币时会触发**卖出税**。

---

## 八、空投 🪂

### 8.1 批量发送
```
multiTransfer([地址数组], [数量数组])
权限: AIRDROP_MANAGER_ROLE
限制: 一次最多 200 人
```

```bash
# 示例：给 3 个人各发 5000 XTMC
multiTransfer(
  ["0xaaa...", "0xbbb...", "0xccc..."],
  ["5000000000000000000000", "5000000000000000000000", "5000000000000000000000"]
)
```
跳过黑名单和零地址，不会因为一个地址出错而整体回滚。

---

## 九、流动性锁仓 💧

### 9.1 锁定 LP 代币
```
lockLiquidity(LP代币地址, 数量, 解锁时间戳)
权限: LIQUIDITY_MANAGER_ROLE
```
锁定后无法提前取出，到期才能解锁。增加社区信任。

### 9.2 提取锁定的 LP
```
withdrawLiquidity(锁仓ID)
权限: LIQUIDITY_MANAGER_ROLE
```
只能提取已到期的锁仓。

---

## 十、回购销毁 🔥

### 10.1 用 ETH 回购并销毁
```
buybackAndBurn(UniswapRouter地址, 最小输出, 截止时间)
权限: CONFIG_MANAGER_ROLE
发送 ETH 调用 → 自动在 Uniswap 买 XTMC → 销毁
```
```bash
# 用 0.01 ETH 回购销毁
buybackAndBurn("0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D", 0, 9999999999)
```

---

## 十一、生态基金 🌱

### 11.1 查看可释放额度
```
getReleasableEcosystemFund()
```
返回当前可以提取的数量（4 年线性，每秒释放一点点）。

### 11.2 提取生态基金
```
releaseEcosystemFund(接收地址, 数量)
权限: ECOSYSTEM_MANAGER_ROLE
```
不能超过可释放额度。用来发工资、合作、营销等。

---

## 十二、团队锁仓 🔒

### 12.1 查看可解锁额度
```
getReleasableAmount(受益人地址)
```
### 12.2 提取已解锁代币
```
releaseVestedTokens()
```
任何已解锁的都可以提，12 个月线性。

### 12.3 查看完整锁仓信息
```
getVestingInfo(受益人地址)
```
返回: 总量、已领取、解锁时间等。

---

## 十三、治理 🗳️

### 13.1 创建提案
```
createProposal("提案描述")
需要: 持有 ≥ 1% 总供应量
```
### 13.2 投票
```
vote(提案ID, true/false)
```
### 13.3 执行提案
```
executeProposal(提案ID)
需要: 投票期结束 + 赞成 > 反对 + ≥ 5% 参与率
```
### 13.4 查看提案
```
getProposal(提案ID)
```
投票期: 3 天 | 通过门槛: 5% | 提案门槛: 1%

---

## 十四、合约升级 🔧

### 14.1 升级合约
```
upgradeToAndCall(新实现地址, 初始化数据)
权限: UPGRADER_ROLE
```
UUPS 模式，地址不变，逻辑可以换。需要先部署新版本合约。

---

## 十五、角色管理 👑

### 15.1 授予角色
```
grantRole(角色哈希, 地址)
权限: DEFAULT_ADMIN_ROLE
```
### 15.2 撤销角色
```
revokeRole(角色哈希, 地址)
权限: DEFAULT_ADMIN_ROLE
```
### 15.3 放弃自己的角色
```
renounceRole(角色哈希, 自己地址)
```

---

## 十六、当前配置速查

| 配置项 | 当前值 |
|--------|--------|
| 买入税 | 30 (0.3%) |
| 卖出税 | 30 (0.3%) |
| 最高税率 | 500 (5%) |
| 单笔限额 | 0 (无限制) |
| 税收到账地址 | deployer 钱包 |
| 已有 AMM | Uniswap 池子 |
| 已有免税 | deployer、Uniswap 池子 |
| 暂停状态 | 未暂停 |

---

## 十七、常用脚本模板

```javascript
const { ethers } = require('ethers');
const fs = require('fs');

const wallet = JSON.parse(fs.readFileSync('wallet.json'));
const ABI = JSON.parse(fs.readFileSync('XTMC.abi.json'));
const ADDR = '0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1';
const RPC = 'https://eth-mainnet.g.alchemy.com/v2/demo';

async function call(contract, method, ...args) {
    const provider = new ethers.JsonRpcProvider(RPC);
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const c = new ethers.Contract(ADDR, ABI, signer);
    const tx = await c[method](...args);
    console.log('TX:', tx.hash);
    await tx.wait();
    console.log('✅ Done');
}

// 使用:
// call('setTax', 30, 30);
// call('multiTransfer', [addr1, addr2], [amt1, amt2]);
// call('setBlacklist', badAddr, true);
```

---

> 🎭 完整命令手册，随时查阅。更新于 2026-05-01。
