const { ethers } = require("ethers");

const TOKEN = "0x17Bc84f250c705f5eC941b2b0DBC5FD5748F8Ed1"; // 正确的代币！
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const ROUTER = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
const FACTORY = "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f";

async function main() {
    const pk = process.env.PRIVATE_KEY;
    if (!pk || pk.length !== 66) { console.error("need PRIVATE_KEY"); process.exit(1); }

    const p = new ethers.JsonRpcProvider("https://ethereum-rpc.publicnode.com");
    const w = new ethers.Wallet(pk, p);
    const addr = w.address;
    const gp = (await p.getFeeData()).gasPrice;
    console.log("🦊", addr);
    console.log("🪙", TOKEN);

    const PAIR_HASH = "0x96e8ac4277198ff8b6f785478aa9a39f403cb768dd02cbee326c3e7da348845f";
    const tokens = [TOKEN, WETH].sort();
    const salt = ethers.solidityPackedKeccak256(["address", "address"], [tokens[0], tokens[1]]);
    const pair = ethers.getCreate2Address(FACTORY, salt, PAIR_HASH);
    console.log("🌊", pair);

    const POOL_ETH = "0.0025";
    const POOL_XTMC = "15000";
    const needW = ethers.parseEther(POOL_ETH);
    const needT = ethers.parseEther(POOL_XTMC);

    // 查WETH
    const wethC = new ethers.Contract(WETH, [
        "function balanceOf(address) view returns(uint256)",
        "function deposit() payable",
        "function approve(address,uint256) returns(bool)",
    ], w);
    const wbal = await wethC.balanceOf(addr);
    console.log("WETH:", ethers.formatEther(wbal));
    if (wbal < needW) {
        const diff = needW - wbal;
        console.log("wrap", ethers.formatEther(diff), "ETH");
        const tx = await wethC.deposit({ value: diff, gasPrice: gp });
        console.log("tx:", tx.hash);
        await tx.wait();
    }

    // Check approve XTMC
    const token = new ethers.Contract(TOKEN, [
        "function allowance(address,address) view returns(uint256)",
        "function approve(address,uint256) returns(bool)",
    ], w);
    const al = await token.allowance(addr, ROUTER);
    if (al < needT) {
        console.log("approve XTMC...");
        const tx = await token.approve(ROUTER, ethers.MaxUint256, { gasPrice: gp });
        console.log("tx:", tx.hash);
        await tx.wait();
    }

    // sim first
    console.log("sim addLiquidity...");
    const router = new ethers.Contract(ROUTER, [
        "function addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256) returns(uint256,uint256,uint256)"
    ], p);
    const dl = Math.floor(Date.now() / 1000) + 600;
    try {
        await router.addLiquidity.staticCall(TOKEN, WETH, needT, needW, needT * 90n / 100n, needW * 90n / 100n, addr, dl, { from: addr });
        console.log("✅ sim OK");
    } catch (e) {
        console.log("❌ sim fail:", e.shortMessage, "| data:", e.data?.substring(0, 50));
        // maybe tax not 0?
        const tk2 = new ethers.Contract(TOKEN, ["function buyTax() view returns(uint256)"], p);
        console.log("buyTax:", (await tk2.buyTax()).toString());
        process.exit(1);
    }

    // real addLiquidity
    console.log("addLiquidity...");
    const rw = new ethers.Contract(ROUTER, [
        "function addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256) returns(uint256,uint256,uint256)"
    ], w);
    const tx = await rw.addLiquidity(TOKEN, WETH, needT, needW, needT * 90n / 100n, needW * 90n / 100n, addr, dl, { gasPrice: gp, gasLimit: 500000 });
    console.log("tx:", tx.hash);
    await tx.wait();
    console.log("✅ done");

    // 恢复税 + AMM
    console.log("restore tax + AMM...");
    const tk = new ethers.Contract(TOKEN, ["function setTax(uint256,uint256) external", "function setAMM(address,bool) external"], w);
    const t1 = await tk.setTax(30, 30, { gasPrice: gp });
    console.log("tax:", t1.hash);
    await t1.wait();
    const t2 = await tk.setAMM(pair, true, { gasPrice: gp });
    console.log("amm:", t2.hash);
    await t2.wait();

    const price = parseFloat(POOL_ETH) / parseFloat(POOL_XTMC);
    console.log();
    console.log("═══ DONE ═══");
    console.log("🪙", TOKEN);
    console.log("🌊", pair);
    console.log("💰 $" + (price * 3000).toFixed(6));
    console.log("🏢 $" + Math.floor(168888880 * price * 3000).toLocaleString());
    console.log("🔗 https://dexscreener.com/ethereum/" + pair);
}

main().catch(e => { console.error("💥", e.message || e); process.exit(1); });
