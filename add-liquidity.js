const { ethers } = require("ethers");
const fs = require("fs");

const dep = JSON.parse(fs.readFileSync("deployment.json", "utf8"));
const TOKEN = dep.tokenAddress;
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
    console.log("addr:", addr);

    // 查pair地址 (已存在！)
    const PAIR_HASH = "0x96e8ac4277198ff8b6f785478aa9a39f403cb768dd02cbee326c3e7da348845f";
    const tokens = [TOKEN, WETH].sort();
    const salt = ethers.solidityPackedKeccak256(["address", "address"], [tokens[0], tokens[1]]);
    const pair = ethers.getCreate2Address(FACTORY, salt, PAIR_HASH);
    console.log("pair:", pair);
    console.log();

    const token = new ethers.Contract(TOKEN, [
        "function isExcludedFromTax(address) view returns(bool)",
        "function isExcludedFromMaxTx(address) view returns(bool)",
        "function excludeFromTax(address,bool) external",
        "function excludeFromMaxTx(address,bool) external",
        "function approve(address,uint256) returns(bool)",
        "function balanceOf(address) view returns(uint256)",
    ], w);

    const wethC = new ethers.Contract(WETH, [
        "function balanceOf(address) view returns(uint256)",
        "function approve(address,uint256) returns(bool)",
    ], w);

    // Step 1: 免税池子
    console.log("Step 1: 免税池子");
    let tx;
    if (!(await token.isExcludedFromTax(pair))) {
        tx = await token.excludeFromTax(pair, true, { gasPrice: gp });
        console.log("excludeTax:", tx.hash);
        await tx.wait();
        console.log("OK");
    } else { console.log("already excluded"); }
    if (!(await token.isExcludedFromMaxTx(pair))) {
        tx = await token.excludeFromMaxTx(pair, true, { gasPrice: gp });
        console.log("excludeMaxTx:", tx.hash);
        await tx.wait();
        console.log("OK");
    } else { console.log("already excluded"); }
    console.log();

    // Step 2: Approve
    console.log("Step 2: Approve");
    tx = await token.approve(ROUTER, ethers.MaxUint256, { gasPrice: gp });
    console.log("approveXTMC:", tx.hash);
    await tx.wait();
    tx = await wethC.approve(ROUTER, ethers.MaxUint256, { gasPrice: gp });
    console.log("approveWETH:", tx.hash);
    await tx.wait();
    console.log();

    // Step 3: addLiquidity
    const needT = ethers.parseEther("10000");
    const needW = ethers.parseEther("0.001");
    console.log("Step 3: addLiquidity");
    console.log("XTMC:", ethers.formatEther(needT), "WETH:", ethers.formatEther(needW));
    const router = new ethers.Contract(ROUTER, [
        "function addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256) returns(uint256,uint256,uint256)"
    ], w);
    const dl = Math.floor(Date.now() / 1000) + 600;
    tx = await router.addLiquidity(TOKEN, WETH, needT, needW, needT * 90n / 100n, needW * 90n / 100n, addr, dl, {
        gasPrice: gp, gasLimit: 500000
    });
    console.log("tx:", tx.hash);
    await tx.wait();
    console.log("OK");
    console.log();

    const price = parseFloat("0.001") / 10000;
    console.log("=== DONE ===");
    console.log("pair:", pair);
    console.log("price:", price.toFixed(8), "WETH ≈ $" + (price * 3000).toFixed(6));
    console.log("dexscreener:", "https://dexscreener.com/ethereum/" + pair);
    fs.writeFileSync("pool-info.json", JSON.stringify({ token: TOKEN, pair, price, at: new Date().toISOString() }, null, 2));
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
