// ============================================================
//  XTMC 主网部署脚本（UUPS + AccessControl 终极版）
//  用法: PRIVATE_KEY=你的私钥 node deploy-mainnet.js
// ============================================================

const { ethers } = require("ethers");
const solc = require("solc");
const fs = require("fs");
const path = require("path");

// ========== 你的钱包地址 ==========
const YOUR_ADDRESS = "0xfD9935533de86283e90C3d7D4482896cb0DcA9bc";

// ========== 配置 ==========
const CONFIG = {
    rpcUrls: [
        "https://eth.llamarpc.com",
        "https://ethereum-rpc.publicnode.com",
        "https://eth.drpc.org",
        "https://1rpc.io/eth",
    ],
    deployGasLimit: 6000000,
    proxyGasLimit: 1500000,
};

// ========== 编译（via-IR） ==========
function findImports(importPath) {
    const nodeModules = path.join(__dirname, "node_modules");
    const fullPath = path.join(nodeModules, importPath);
    if (fs.existsSync(fullPath)) return { contents: fs.readFileSync(fullPath, "utf8") };
    return { error: `File not found: ${importPath}` };
}

function compile() {
    console.log("📦 编译 XTMC 合约（via-IR）...");
    const source = fs.readFileSync(path.join(__dirname, "XTMC.sol"), "utf8");

    const input = {
        language: "Solidity",
        sources: { "XTMC.sol": { content: source } },
        settings: {
            outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
            optimizer: { enabled: true, runs: 200 },
            viaIR: true,
        },
    };

    const compiled = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));

    let hasFatal = false;
    if (compiled.errors) {
        compiled.errors.forEach((e) => {
            if (e.severity === "error") { console.error("❌", e.formattedMessage); hasFatal = true; }
            else console.warn("⚠️", e.formattedMessage);
        });
    }
    if (hasFatal) throw new Error("编译失败");

    const c = compiled.contracts["XTMC.sol"]["XTMC"];
    const abi = c.abi;
    const bytecode = "0x" + c.evm.bytecode.object;

    fs.writeFileSync(path.join(__dirname, "XTMC.abi.json"), JSON.stringify(abi, null, 2));
    console.log("✅ Bytecode:", bytecode.length / 2 - 1, "bytes");
    return { abi, bytecode };
}

// ========== 连接 RPC ==========
async function connectRpc() {
    for (const url of CONFIG.rpcUrls) {
        try {
            const provider = new ethers.JsonRpcProvider(url);
            await provider.getBlockNumber();
            console.log(`✅ RPC: ${url}`);
            return provider;
        } catch (e) {
            console.log(`⚠️ 跳过: ${url}`);
        }
    }
    throw new Error("所有 RPC 节点连接失败");
}

// ========== 主流程 ==========
async function main() {
    console.log("═".repeat(60));
    console.log("  🚀 XTMC 以太坊主网部署");
    console.log("═".repeat(60));
    console.log();

    // 1. 编译
    const { abi, bytecode } = compile();

    // 2. 私钥
    const privateKey = process.env.PRIVATE_KEY;
    if (!privateKey || !privateKey.startsWith("0x") || privateKey.length !== 66) {
        console.error("❌ 用法: PRIVATE_KEY=你的私钥 node deploy-mainnet.js");
        process.exit(1);
    }

    // 3. 连接主网
    const provider = await connectRpc();
    const wallet = new ethers.Wallet(privateKey, provider);
    const deployer = wallet.address;
    const balance = await provider.getBalance(deployer);

    console.log();
    console.log(`📍 部署钱包: ${deployer}`);
    console.log(`💰 ETH 余额: ${ethers.formatEther(balance)} ETH`);
    console.log();

    // 检查地址
    if (deployer.toLowerCase() !== YOUR_ADDRESS.toLowerCase()) {
        console.warn(`⚠️ 警告！私钥地址(${deployer})≠预期地址(${YOUR_ADDRESS})`);
        console.warn("   如果这不是你的地址，请立即 Ctrl+C 停止！");
        console.log();
    }

    // 4. Gas
    const feeData = await provider.getFeeData();
    const gasPrice = feeData.gasPrice || ethers.parseUnits("30", "gwei");
    const estimatedCost = gasPrice * BigInt(CONFIG.deployGasLimit + CONFIG.proxyGasLimit);
    console.log(`⛽ Gas 价格: ${ethers.formatUnits(gasPrice, "gwei")} gwei`);
    console.log(`💵 预估: ~${ethers.formatEther(estimatedCost)} ETH`);

    if (balance < estimatedCost) {
        console.error(`❌ ETH 不足！差 ${ethers.formatEther(estimatedCost - balance)} ETH`);
        process.exit(1);
    }

    // ====== 合约参数 ======
    // 所有系统地址 = 你的钱包（部署后可转移）
    const admin = deployer;
    const taxReceiver = deployer;
    const teamWallet = deployer;
    const liquidityWallet = deployer;
    const communityWallet = deployer;
    const treasuryWallet = deployer;

    console.log();
    console.log("═".repeat(60));
    console.log("  📋 部署参数");
    console.log("═".repeat(60));
    console.log();
    console.log("  管理员(你):", admin);
    console.log("  税收地址:  ", taxReceiver);
    console.log("  团队钱包:  ", teamWallet);
    console.log("  流动性钱包:", liquidityWallet);
    console.log("  社区钱包:  ", communityWallet);
    console.log("  金库钱包:  ", treasuryWallet);
    console.log();
    console.log("  总量:     168,888,880 XTMC");
    console.log("  团队 30%: 50,666,664 XTMC (12月锁仓)");
    console.log("  流动 25%: 42,222,220 XTMC");
    console.log("  社区 15%: 25,333,332 XTMC");
    console.log("  金库 20%: 33,777,776 XTMC");
    console.log("  生态 10%: 16,888,888 XTMC (4年线释, 存合约)");
    console.log();
    console.log("  部署: 逻辑合约 → ERC-1967代理 → 自动初始化");
    console.log();

    // 5. 确认
    console.log("⚠️  ⚠️  ⚠️  以太坊主网！真金白银！⚠️  ⚠️  ⚠️");
    console.log();
    console.log("⏳ 5 秒后开始...");
    await new Promise((r) => setTimeout(r, 5000));

    // ════════════════════════════════════════
    // 6. 部署逻辑合约
    // ════════════════════════════════════════
    console.log();
    console.log("📦 1/3 部署逻辑合约...");
    const factory = new ethers.ContractFactory(abi, bytecode, wallet);
    const implementation = await factory.deploy({ gasLimit: CONFIG.deployGasLimit, gasPrice });
    await implementation.waitForDeployment();
    const implAddress = await implementation.getAddress();
    const tx1 = implementation.deploymentTransaction();
    console.log(`✅ 逻辑合约: ${implAddress}`);
    console.log(`   Tx: ${tx1.hash}`);

    // ════════════════════════════════════════
    // 7. 部署 ERC-1967 代理 + 初始化
    // ════════════════════════════════════════
    console.log();
    console.log("📦 2/3 部署代理 + 初始化...");

    // 用 ethers Interface 编码 initialize 调用（6 个参数！）
    const iface = new ethers.Interface(abi);
    const initData = iface.encodeFunctionData("initialize", [
        admin,
        taxReceiver,
        teamWallet,
        liquidityWallet,
        communityWallet,
        treasuryWallet,
    ]);

    const proxyBuild = JSON.parse(fs.readFileSync(path.join(__dirname, "proxy-build.json"), "utf8"));
    const proxyFactory = new ethers.ContractFactory(proxyBuild.abi, proxyBuild.bytecode, wallet);
    const proxy = await proxyFactory.deploy(implAddress, initData, { gasLimit: CONFIG.proxyGasLimit, gasPrice });
    await proxy.waitForDeployment();
    const proxyAddress = await proxy.getAddress();
    const tx2 = proxy.deploymentTransaction();
    console.log(`✅ 代理合约: ${proxyAddress}`);
    console.log(`   Tx: ${tx2.hash}`);

    // ════════════════════════════════════════
    // 8. 验证
    // ════════════════════════════════════════
    console.log();
    console.log("🔍 3/3 验证代币...");
    const token = new ethers.Contract(proxyAddress, abi, wallet);

    const name = await token.name();
    const symbol = await token.symbol();
    const totalSupply = await token.totalSupply();
    const decimals = await token.decimals();
    const yourBalance = await token.balanceOf(deployer);

    // 检查角色
    const DA = "0x0000000000000000000000000000000000000000000000000000000000000000";
    const hasAdmin = await token.hasRole(DA, deployer);
    const hasUpgrader = await token.hasRole(ethers.id("UPGRADER_ROLE"), deployer);

    console.log();
    console.log("═".repeat(60));
    console.log("  🎉 🎉 🎉  XTMC 主网部署成功！ 🎉 🎉 🎉");
    console.log("═".repeat(60));
    console.log();
    console.log("📊 代币信息:");
    console.log(`   名称:       ${name}`);
    console.log(`   符号:       ${symbol}`);
    console.log(`   总量:       ${ethers.formatUnits(totalSupply, decimals)} ${symbol}`);
    console.log(`   精度:       ${decimals}`);
    console.log(`   你的余额:   ${ethers.formatUnits(yourBalance, decimals)} ${symbol}`);
    console.log(`   管理员权限: ${hasAdmin ? "✅" : "❌"}`);
    console.log(`   升级权限:   ${hasUpgrader ? "✅" : "❌"}`);
    console.log();
    console.log("📜 合约地址:");
    console.log(`   🎯 代币:   ${proxyAddress}  ← 所有操作都用这个地址`);
    console.log(`   📦 逻辑:   ${implAddress}  ← 可升级替换`);
    console.log();
    console.log("🔗 查看:");
    console.log(`   https://etherscan.io/token/${proxyAddress}`);
    console.log();
    console.log("═".repeat(60));

    // 9. 保存部署记录
    const deployInfo = {
        network: "Ethereum Mainnet",
        proxyType: "ERC-1967 UUPS (via-IR)",
        tokenAddress: proxyAddress,
        implementationAddress: implAddress,
        deployer: deployer,
        tx1: tx1.hash,
        tx2: tx2.hash,
        name, symbol,
        totalSupply: totalSupply.toString(),
        decimals: Number(decimals),
        deployedAt: new Date().toISOString(),
        allocation: {
            team:      { pct: 30, amount: "50666664000000000000000000", vesting: "365 days linear" },
            liquidity: { pct: 25, amount: "42222220000000000000000000" },
            community: { pct: 15, amount: "25333332000000000000000000" },
            treasury:  { pct: 20, amount: "33777776000000000000000000" },
            ecosystem: { pct: 10, amount: "16888888000000000000000000", vesting: "4 years linear, held by contract" },
        },
        features: ["UUPS","AccessControl","Tax0.3%","Blacklist","Vesting","Airdrop","LiquidityLock","Buyback&Burn","Governance"],
    };
    fs.writeFileSync(path.join(__dirname, "deployment.json"), JSON.stringify(deployInfo, null, 2));
    console.log("💾 部署记录已保存 → deployment.json");
    console.log();
    console.log("📋 接下来你要做的:");
    console.log("  1️⃣ Etherscan 验证合约源码");
    console.log("  2️⃣ Uniswap 建 XTMC/ETH 交易池");
    console.log("  3️⃣ setAMM(池子地址, true) 启用买卖税区分");
    console.log("  4️⃣ 锁仓流动性 LP 代币");
    console.log("  5️⃣ 上传 Logo 到 Etherscan");
    console.log("  6️⃣ 开始社区运营！");
    console.log();
    console.log("🦊 你的钱包: " + deployer);
    console.log("👑 你拥有全部 9 个管理角色");
    console.log("🔑 保护好私钥！");
}

main().catch((err) => {
    console.error();
    console.error("💥 部署失败:", err.message || err);
    process.exit(1);
});
