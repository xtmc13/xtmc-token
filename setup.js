const { ethers } = require("ethers");

const TOKEN = "0x51e0DAdbcB76371617F8eAF582e3c05f9F24b4b7";
const PAIR = "0xEa67a36B055098b3eF07e3fADAD5B6EC61B22984";

async function main() {
    const pk = process.env.PRIVATE_KEY;
    if (!pk || pk.length !== 66) { console.error("need PRIVATE_KEY"); process.exit(1); }

    const p = new ethers.JsonRpcProvider("https://ethereum-rpc.publicnode.com");
    const w = new ethers.Wallet(pk, p);
    const gp = (await p.getFeeData()).gasPrice;

    const token = new ethers.Contract(TOKEN, [
        "function buyTax() view returns(uint256)",
        "function sellTax() view returns(uint256)",
        "function setTax(uint256,uint256) external",
        "function setAMM(address,bool) external",
    ], w);

    console.log("当前税: buy=", (await token.buyTax()).toString(), "sell=", (await token.sellTax()).toString());

    // 恢复税率
    console.log("1. 恢复税率...");
    let tx = await token.setTax(30, 30, { gasPrice: gp });
    console.log("tx:", tx.hash);
    await tx.wait();
    console.log("OK");

    // 设置 AMM
    console.log("2. 设置 AMM...");
    tx = await token.setAMM(PAIR, true, { gasPrice: gp });
    console.log("tx:", tx.hash);
    await tx.wait();
    console.log("OK");

    console.log("\n=== DONE ===");
    console.log("税率: 30/30 ✅");
    console.log("AMM: ", PAIR, " ✅");
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
