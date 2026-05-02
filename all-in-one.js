// ============================================================
//  XTMC 一键部署+建池 (v2: 名字=XTMC, 池子=18000 XTMC + 0.003 ETH)
//  用法: PRIVATE_KEY=*** node all-in-one.js
// ============================================================

const { ethers } = require("ethers");
const solc = require("solc");
const fs = require("fs");
const path = require("path");

const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const ROUTER = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
const FACTORY = "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f";
const POOL_ETH = "0.003";
const POOL_XTMC = "18000";

function findImports(ip) {
    const f = path.join(__dirname, "node_modules", ip);
    return fs.existsSync(f) ? { contents: fs.readFileSync(f, "utf8") } : { error: "not found" };
}

async function main() {
    const pk = process.env.PRIVATE_KEY;
    if (!pk || pk.length !== 66) { console.error("need PRIVATE_KEY"); process.exit(1); }

    const p = new ethers.JsonRpcProvider("https://ethereum-rpc.publicnode.com");
    const w = new ethers.Wallet(pk, p);
    const addr = w.address;
    const gp = (await p.getFeeData()).gasPrice;
    console.log("🦊", addr);
    console.log("💰", ethers.formatEther(await p.getBalance(addr)), "ETH");
    console.log("⛽", parseFloat(ethers.formatUnits(gp, "gwei")).toFixed(1), "gwei");
    console.log();

    // ============ 1. 编译 ============
    console.log("📦 编译...");
    const src = fs.readFileSync("XTMC.sol", "utf8");
    const input = { language: "Solidity", sources: { "XTMC.sol": { content: src } }, settings: { outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } }, optimizer: { enabled: true, runs: 200 }, viaIR: true } };
    const compiled = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
    let hasErr = false;
    if (compiled.errors) compiled.errors.forEach(e => { if (e.severity === "error") { console.error("❌", e.formattedMessage); hasErr = true; } });
    if (hasErr) process.exit(1);
    const c = compiled.contracts["XTMC.sol"]["XTMC"];
    const abi = c.abi;
    const bc = "0x" + c.evm.bytecode.object;
    console.log("✅ OK", (bc.length / 2 / 1024).toFixed(1), "KB");

    // ============ 2. 部署逻辑合约 ============
    console.log("📦 部署逻辑合约...");
    const f1 = new ethers.ContractFactory(abi, bc, w);
    const impl = await f1.deploy({ gasPrice: gp, gasLimit: 6000000 });
    await impl.waitForDeployment();
    const implAddr = await impl.getAddress();
    console.log("✅", implAddr);

    // ============ 3. 部署代理+初始化 ============
    console.log("📦 部署代理+初始化...");
    const iface = new ethers.Interface(abi);
    const initData = iface.encodeFunctionData("initialize", [addr, addr, addr, addr, addr, addr]);
    const proxyBuild = JSON.parse(fs.readFileSync("proxy-build.json", "utf8"));
    const f2 = new ethers.ContractFactory(proxyBuild.abi, proxyBuild.bytecode, w);
    const proxy = await f2.deploy(implAddr, initData, { gasPrice: gp, gasLimit: 1500000 });
    await proxy.waitForDeployment();
    const proxyAddr = await proxy.getAddress();
    console.log("✅", proxyAddr);

    // ============ 4. 验证 ============
    const token = new ethers.Contract(proxyAddr, abi, w);
    const [name, symbol, ts, dec, bal] = await Promise.all([token.name(), token.symbol(), token.totalSupply(), token.decimals(), token.balanceOf(addr)]);
    console.log("✅", name, "(", symbol, ") 总量:", ethers.formatUnits(ts, dec), "余额:", ethers.formatUnits(bal, dec));

    // ============ 5. 关税 → 建池 → 恢复税 ============
    console.log();
    console.log("💧 建池 (关税 → createPair → 免税 → approve → addLiquidity → 恢复税)");

    // 关税
    const bTax = await token.buyTax();
    if (bTax > 0n) {
        console.log("关税...");
        const tx = await token.setTax(0, 0, { gasPrice: gp });
        console.log("tx:", tx.hash);
        await tx.wait();
        console.log("OK");
    }

    // 算 pair 地址
    const PAIR_HASH = "0x96e8ac4277198ff8b6f785478aa9a39f403cb768dd02cbee326c3e7da348845f";
    const tokens = [proxyAddr, WETH].sort();
    const salt = ethers.solidityPackedKeccak256(["address", "address"], [tokens[0], tokens[1]]);
    const pairAddr = ethers.getCreate2Address(FACTORY, salt, PAIR_HASH);

    // 检查是否已存在（上次遗留？用新地址不会）
    const fab = new ethers.Contract(FACTORY, ["function getPair(address,address) view returns(address)","function createPair(address,address) returns(address)"], w);
    let pair = await fab.getPair(proxyAddr, WETH);
    if (pair === "0x0000000000000000000000000000000000000000") {
        console.log("createPair...");
        const tx = await fab.createPair(proxyAddr, WETH, { gasPrice: gp, gasLimit: 3000000 });
        console.log("tx:", tx.hash);
        await tx.wait();
        pair = pairAddr;
        console.log("OK", pair);
    } else {
        console.log("pair已存在:", pair);
    }

    // 免税
    console.log("免税池子...");
    let tx = await token.excludeFromTax(pair, true, { gasPrice: gp });
    console.log("excludeTax:", tx.hash);
    await tx.wait();
    tx = await token.excludeFromMaxTx(pair, true, { gasPrice: gp });
    console.log("excludeMaxTx:", tx.hash);
    await tx.wait();
    console.log("OK");

    // Approve
    console.log("approve...");
    tx = await token.approve(ROUTER, ethers.MaxUint256, { gasPrice: gp });
    console.log("approve XTMC:", tx.hash);
    await tx.wait();
    const wethC = new ethers.Contract(WETH, ["function approve(address,uint256) returns(bool)"], w);
    tx = await wethC.approve(ROUTER, ethers.MaxUint256, { gasPrice: gp });
    console.log("approve WETH:", tx.hash);
    await tx.wait();

    // Wrap ETH
    const needW = ethers.parseEther(POOL_ETH);
    const wBal = await wethC.balanceOf(addr);
    if (wBal < needW) {
        const diff = needW - wBal;
        console.log("wrap", ethers.formatEther(diff), "ETH → WETH...");
        const wethW = new ethers.Contract(WETH, ["function deposit() payable"], w);
        tx = await wethW.deposit({ value: diff, gasPrice: gp });
        console.log("tx:", tx.hash);
        await tx.wait();
        console.log("OK");
    }

    // Add Liquidity
    const needT = ethers.parseEther(POOL_XTMC);
    console.log("addLiquidity", POOL_XTMC, "XTMC +", POOL_ETH, "WETH...");
    const router = new ethers.Contract(ROUTER, ["function addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256) returns(uint256,uint256,uint256)"], w);
    const dl = Math.floor(Date.now() / 1000) + 600;
    tx = await router.addLiquidity(proxyAddr, WETH, needT, needW, needT * 90n / 100n, needW * 90n / 100n, addr, dl, { gasPrice: gp, gasLimit: 500000 });
    console.log("tx:", tx.hash);
    await tx.wait();
    console.log("OK");

    // 恢复税
    console.log("恢复税...");
    tx = await token.setTax(30, 30, { gasPrice: gp });
    console.log("tx:", tx.hash);
    await tx.wait();

    // AMM
    console.log("setAMM...");
    tx = await token.setAMM(pair, true, { gasPrice: gp });
    console.log("tx:", tx.hash);
    await tx.wait();
    console.log("OK");

    // 验证
    const ptoken = new ethers.Contract(pair, ["function getReserves() view returns(uint112,uint112,uint32)"], p);
    const r = await ptoken.getReserves();
    const price = parseFloat(POOL_ETH) / parseFloat(POOL_XTMC);
    console.log();
    console.log("═══════════════════════════════════");
    console.log("  🎉🎉🎉 XTMC 全部完成！");
    console.log("═══════════════════════════════════");
    console.log("🪙 代币:", proxyAddr);
    console.log("🌊 池子:", pair);
    console.log("📊 XTMC:", ethers.formatEther(r[0]), "WETH:", ethers.formatEther(r[1]));
    console.log("💰 价格:", price.toFixed(8), "WETH ≈ $" + (price * 3000).toFixed(6));
    console.log("🏢 市值: $" + Math.floor(168888880 * price * 3000).toLocaleString());
    console.log();
    console.log("🔗 https://dexscreener.com/ethereum/" + pair);
    console.log("🔗 https://etherscan.io/token/" + proxyAddr);

    fs.writeFileSync("deployment.json", JSON.stringify({
        network: "Ethereum Mainnet",
        tokenAddress: proxyAddr,
        implementationAddress: implAddr,
        pair, deployer: addr,
        name, symbol,
        totalSupply: ts.toString(), decimals: Number(dec),
        poolETH: POOL_ETH, poolXTMC: POOL_XTMC,
        deployedAt: new Date().toISOString(),
    }, null, 2));
    console.log("💾 deployment.json 已保存");
    console.log();
    console.log("⚠️  别忘了去 Uniswap 把旧池子的 WETH+XTMC 撤回来！");
}

main().catch(e => { console.error("💥", e.message || e); process.exit(1); });
