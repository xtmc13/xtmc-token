// ============================================================
//  XTMC Uniswap V2 建池 v2 — 支持带税代币
//  用法: PRIVATE_KEY=*** node create-pool.js
// ============================================================

const { ethers } = require("ethers");
const fs = require("fs");

const dep = JSON.parse(fs.readFileSync("deployment.json", "utf8"));
const TOKEN = dep.tokenAddress;
const POOL_ETH = "0.001";
const POOL_XTMC = "10000";

const ROUTER = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
const FACTORY = "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f";
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";

const WETH_ABI = [
    "function deposit() external payable",
    "function balanceOf(address) view returns (uint256)",
    "function approve(address,uint256) external returns (bool)",
];
const ERC20_ABI = [
    "function balanceOf(address) view returns (uint256)",
    "function approve(address,uint256) external returns (bool)",
    "function allowance(address,address) view returns (uint256)",
];
const ROUTER_ABI = [
    "function addLiquidity(address tokenA,address tokenB,uint amountADesired,uint amountBDesired,uint amountAMin,uint amountBMin,address to,uint deadline) external returns (uint amountA,uint amountB,uint liquidity)",
];
const FACTORY_ABI = [
    "function getPair(address,address) view returns (address)",
];

async function main() {
    const privateKey = process.env.PRIVATE_KEY;
    if (!privateKey || !privateKey.startsWith("0x") || privateKey.length !== 66) {
        console.error("❌ 用法: PRIVATE_KEY=你的私钥 node create-pool.js");
        process.exit(1);
    }

    const provider = new ethers.JsonRpcProvider("https://ethereum-rpc.publicnode.com");
    const wallet = new ethers.Wallet(privateKey, provider);
    const deployer = wallet.address;

    console.log("═".repeat(55));
    console.log("  💧 XTMC Uniswap V2 建池 (v2)");
    console.log("═".repeat(55));
    console.log(`🦊 ${deployer}`);
    console.log(`🪙 ${TOKEN}`);
    console.log(`💰 ${POOL_ETH} ETH → WETH`);
    console.log(`🎁 ${POOL_XTMC} XTMC`);
    console.log();

    const feeData = await provider.getFeeData();
    const gasPrice = feeData.gasPrice;
    console.log(`⛽ Gas: ${ethers.formatUnits(gasPrice||0n,'gwei')} gwei`);
    console.log();

    const ethBal = await provider.getBalance(deployer);
    const needETH = ethers.parseEther(POOL_ETH);
    if (ethBal < needETH + ethers.parseEther("0.001")) {
        console.error(`❌ ETH 不足！`);
        process.exit(1);
    }

    const token = new ethers.Contract(TOKEN, ERC20_ABI, wallet);
    const weth = new ethers.Contract(WETH, WETH_ABI, wallet);
    const router = new ethers.Contract(ROUTER, ROUTER_ABI, wallet);
    const factory = new ethers.Contract(FACTORY, FACTORY_ABI, provider);

    const needXTMC = ethers.parseEther(POOL_XTMC);
    const xtmcBal = await token.balanceOf(deployer);
    if (xtmcBal < needXTMC) { console.error("❌ XTMC 不足"); process.exit(1); }

    console.log("✅ 余额足够");
    console.log();

    // ═══ Step 1: Wrap ETH → WETH ═══
    console.log("📦 1/4 将 ETH 包成 WETH...");
    const wrapTx = await weth.deposit({ value: needETH, gasPrice });
    console.log(`   Tx: ${wrapTx.hash}`);
    await wrapTx.wait();
    console.log("   ✅ WETH 完成");
    console.log();

    // ═══ Step 2: Approve XTMC ═══
    console.log("📝 2/4 授权 XTMC...");
    const appTx = await token.approve(ROUTER, needXTMC, { gasPrice });
    console.log(`   Tx: ${appTx.hash}`);
    await appTx.wait();
    console.log("   ✅ 授权完成");
    console.log();

    // ═══ Step 3: Approve WETH ═══
    console.log("📝 3/4 授权 WETH...");
    const appW = await weth.approve(ROUTER, needETH, { gasPrice });
    console.log(`   Tx: ${appW.hash}`);
    await appW.wait();
    console.log("   ✅ 授权完成");
    console.log();

    // ═══ Step 4: Add Liquidity ═══
    console.log("💧 4/4 添加流动性...");
    const deadline = Math.floor(Date.now()/1000) + 600;
    const addTx = await router.addLiquidity(
        TOKEN, WETH,
        needXTMC, needETH,
        needXTMC * 95n / 100n,
        needETH * 95n / 100n,
        deployer,
        deadline,
        { gasPrice, gasLimit: 300000 }
    );
    console.log(`   Tx: ${addTx.hash}`);
    await addTx.wait();
    console.log("   ✅ 建池完成！");
    console.log();

    const pair = await factory.getPair(TOKEN, WETH);
    console.log("═".repeat(55));
    console.log("  🎉🎉🎉 池子建好了！");
    console.log("═".repeat(55));
    console.log(`🌊 ${pair}`);
    console.log();
    console.log(`🔗 https://dexscreener.com/ethereum/${pair}`);
    console.log(`🔗 https://www.dextools.io/app/en/ether/pair-explorer/${pair}`);
    console.log();

    const price = parseFloat(POOL_ETH) / parseFloat(POOL_XTMC);
    console.log(`📊 初始价: ${price.toFixed(8)} ETH ≈ $${(price*3000).toFixed(6)}`);
    console.log();

    // 保存
    const info = { token: TOKEN, pair, poolETH: POOL_ETH, poolXTMC: POOL_XTMC, tx: addTx.hash, at: new Date().toISOString() };
    fs.writeFileSync("pool-info.json", JSON.stringify(info, null, 2));
    console.log("💾 pool-info.json 已保存");
}

main().catch(e => { console.error("💥", e.message); process.exit(1); });
