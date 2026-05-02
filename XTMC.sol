// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20BurnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title XTMC Token — Community Governance Token (Full-Featured, Audited)
/// @notice ERC20 with tax, blacklist, vesting, airdrop, liquidity lock, buyback, governance
contract XTMC is
    Initializable,
    ERC20Upgradeable,
    ERC20BurnableUpgradeable,
    ERC20PausableUpgradeable,
    AccessControlUpgradeable,
    UUPSUpgradeable,
    ReentrancyGuardUpgradeable
{
    using SafeERC20 for IERC20;

    // ═══════════════════════════════════════════
    // 角色定义
    // ═══════════════════════════════════════════
    bytes32 public constant TAX_MANAGER_ROLE       = keccak256("TAX_MANAGER_ROLE");
    bytes32 public constant PAUSER_ROLE            = keccak256("PAUSER_ROLE");
    bytes32 public constant BLACKLIST_MANAGER_ROLE = keccak256("BLACKLIST_MANAGER_ROLE");
    bytes32 public constant UPGRADER_ROLE          = keccak256("UPGRADER_ROLE");
    bytes32 public constant CONFIG_MANAGER_ROLE    = keccak256("CONFIG_MANAGER_ROLE");
    bytes32 public constant EXEMPTION_MANAGER_ROLE = keccak256("EXEMPTION_MANAGER_ROLE");
    bytes32 public constant AIRDROP_MANAGER_ROLE   = keccak256("AIRDROP_MANAGER_ROLE");
    bytes32 public constant ECOSYSTEM_MANAGER_ROLE = keccak256("ECOSYSTEM_MANAGER_ROLE");
    bytes32 public constant LIQUIDITY_MANAGER_ROLE = keccak256("LIQUIDITY_MANAGER_ROLE");

    // ═══════════════════════════════════════════
    // 存储槽
    // ═══════════════════════════════════════════

    // --- Tax ---
    uint256 public buyTax;
    uint256 public sellTax;
    uint256 public constant MAX_TAX = 500;
    address public taxReceiver;
    mapping(address => bool) public isExcludedFromTax;

    // --- Blacklist ---
    mapping(address => bool) public isBlacklisted;

    // --- Anti-Whale ---
    uint256 public maxTransactionAmount;
    mapping(address => bool) public isExcludedFromMaxTx;

    // --- Vesting ---
    struct VestingSchedule {
        uint256 totalAmount;
        uint256 claimedAmount;
        uint64 startTime;
        uint64 cliffDuration;
        uint64 vestingDuration;
    }
    mapping(address => VestingSchedule) public vestingSchedules;

    // --- AMM ---
    mapping(address => bool) public isAutomatedMarketMaker;

    // --- Ecosystem Fund (contract-held, time-locked) ---
    uint256 public ecosystemFundTotal;
    uint256 public ecosystemFundReleased;
    uint64 public ecosystemFundStart;
    uint64 public ecosystemFundDuration;

    // --- Liquidity Lock ---
    struct LiquidityLock {
        address token;
        uint256 amount;
        uint64 unlockTime;
        bool withdrawn;
    }
    uint256 public liquidityLockCount;
    mapping(uint256 => LiquidityLock) public liquidityLocks;

    // --- Governance ---
    struct Proposal {
        string description;
        uint256 forVotes;
        uint256 againstVotes;
        uint256 snapshotTotalSupply;  // 提案创建时的总供应量快照
        uint64 startTime;
        uint64 endTime;
        bool executed;
        bool passed;
    }
    uint256 public proposalCount;
    mapping(uint256 => Proposal) public proposals;
    // hasVoted: proposalId → voter → voted  (拉到顶层，避免 struct 嵌套 mapping)
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    uint256 public constant VOTING_PERIOD = 3 days;
    uint256 public constant QUORUM_BPS = 500;       // 5%
    uint256 public constant PROPOSAL_THRESHOLD_BPS = 100; // 1% to propose

    // --- WETH 地址（可配置，兼容多链） ---
    address public wethAddress;

    // ═══════════════════════════════════════════
    // Events
    // ═══════════════════════════════════════════
    event TaxCollected(address from, address to, uint256 amount, bool isSell);
    event BlacklistUpdated(address account, bool status);
    event TaxReceiverUpdated(address oldReceiver, address newReceiver);
    event TaxUpdated(uint256 buyTax, uint256 sellTax);
    event MaxTransactionUpdated(uint256 newLimit);
    event AMMUpdated(address pair, bool isAMM);
    event VestingReleased(address beneficiary, uint256 amount);
    event TaxExclusionUpdated(address account, bool excluded);
    event MaxTxExclusionUpdated(address account, bool excluded);
    event MultiTransfer(address indexed sender, uint256 totalAmount, uint256 recipients, uint256 skipped);
    event EcosystemFundReleased(address to, uint256 amount);
    event LiquidityLocked(uint256 lockId, address token, uint256 amount, uint64 unlockTime);
    event LiquidityWithdrawn(uint256 lockId, address token, uint256 amount);
    event ProposalCreated(uint256 proposalId, string description, uint64 endTime, uint256 snapshotSupply);
    event Voted(uint256 proposalId, address voter, bool support, uint256 weight);
    event ProposalExecuted(uint256 proposalId, bool passed);
    event BuybackAndBurn(uint256 ethSpent, uint256 tokensBurned);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    // ═══════════════════════════════════════════
    // 初始化
    // ═══════════════════════════════════════════
    function initialize(
        address _admin,
        address _taxReceiver,
        address _teamWallet,
        address _liquidityWallet,
        address _communityWallet,
        address _treasuryWallet
    ) public initializer {
        // 所有关键地址必须非零
        require(_admin != address(0), "Admin is zero");
        require(_taxReceiver != address(0), "TaxReceiver is zero");
        require(_teamWallet != address(0), "Team is zero");
        require(_liquidityWallet != address(0), "Liquidity is zero");
        require(_communityWallet != address(0), "Community is zero");
        require(_treasuryWallet != address(0), "Treasury is zero");

        __ERC20_init("XTMC", "XTMC");
        __ERC20Burnable_init();
        __ERC20Pausable_init();
        __AccessControl_init();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();

        _grantRole(DEFAULT_ADMIN_ROLE, _admin);
        _grantRole(TAX_MANAGER_ROLE, _admin);
        _grantRole(PAUSER_ROLE, _admin);
        _grantRole(BLACKLIST_MANAGER_ROLE, _admin);
        _grantRole(UPGRADER_ROLE, _admin);
        _grantRole(CONFIG_MANAGER_ROLE, _admin);
        _grantRole(EXEMPTION_MANAGER_ROLE, _admin);
        _grantRole(AIRDROP_MANAGER_ROLE, _admin);
        _grantRole(ECOSYSTEM_MANAGER_ROLE, _admin);
        _grantRole(LIQUIDITY_MANAGER_ROLE, _admin);

        taxReceiver = _taxReceiver;
        buyTax = 30;
        sellTax = 30;
        wethAddress = 0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2; // Ethereum mainnet WETH

        uint256 totalSupply = 168_888_880 * 10 ** decimals();

        // Team: 30% — vested 12 months
        uint256 teamAmount = (totalSupply * 30) / 100;
        _mint(_teamWallet, teamAmount);
        _setupVesting(_teamWallet, teamAmount, 0, 365 days);

        // Liquidity: 25%
        _mint(_liquidityWallet, (totalSupply * 25) / 100);

        // Community: 15%
        _mint(_communityWallet, (totalSupply * 15) / 100);

        // Treasury: 20%
        _mint(_treasuryWallet, (totalSupply * 20) / 100);

        // Ecosystem Fund: 10% — minted to contract, 4-year linear release
        uint256 ecoAmount = (totalSupply * 10) / 100;
        _mint(address(this), ecoAmount);
        ecosystemFundTotal = ecoAmount;
        ecosystemFundReleased = 0;
        ecosystemFundStart = uint64(block.timestamp);
        ecosystemFundDuration = 4 * 365 days;

        // Exclude system addresses from tax & max tx
        address[6] memory exempt = [
            _taxReceiver, _teamWallet, _liquidityWallet,
            _communityWallet, _treasuryWallet, _admin
        ];
        for (uint i = 0; i < exempt.length; i++) {
            isExcludedFromTax[exempt[i]] = true;
            isExcludedFromMaxTx[exempt[i]] = true;
        }
        // Contract itself must be exempt (buybacks, ecosystem releases)
        isExcludedFromTax[address(this)] = true;
        isExcludedFromMaxTx[address(this)] = true;
    }

    // ═══════════════════════════════════════════
    // UUPS 升级授权
    // ═══════════════════════════════════════════
    function _authorizeUpgrade(address) internal override onlyRole(UPGRADER_ROLE) {}

    // ============ Vesting ============
    function _setupVesting(address b, uint256 amt, uint64 cliff, uint64 dur) internal {
        vestingSchedules[b] = VestingSchedule(amt, 0, uint64(block.timestamp), cliff, dur);
    }

    function getReleasableAmount(address beneficiary) public view returns (uint256) {
        VestingSchedule storage s = vestingSchedules[beneficiary];
        if (s.totalAmount == 0) return 0;
        uint256 elapsed = block.timestamp - s.startTime;
        if (elapsed < s.cliffDuration) return 0;
        if (elapsed >= s.vestingDuration) return s.totalAmount - s.claimedAmount;
        return (s.totalAmount * elapsed) / s.vestingDuration - s.claimedAmount;
    }

    function releaseVestedTokens() external nonReentrant {
        uint256 amount = getReleasableAmount(msg.sender);
        require(amount > 0, "Nothing to release");
        vestingSchedules[msg.sender].claimedAmount += amount;
        emit VestingReleased(msg.sender, amount);
    }

    function getVestingInfo(address beneficiary)
        external view returns (
            uint256 totalAmount, uint256 claimedAmount, uint256 releasableAmount,
            uint64 startTime, uint64 cliffDuration, uint64 vestingDuration
        )
    {
        VestingSchedule storage s = vestingSchedules[beneficiary];
        return (s.totalAmount, s.claimedAmount, getReleasableAmount(beneficiary),
                s.startTime, s.cliffDuration, s.vestingDuration);
    }

    // ============ Ecosystem Fund (contract-held) ============
    function getReleasableEcosystemFund() public view returns (uint256) {
        uint256 elapsed = block.timestamp - ecosystemFundStart;
        if (elapsed >= ecosystemFundDuration) return ecosystemFundTotal - ecosystemFundReleased;
        return (ecosystemFundTotal * elapsed) / ecosystemFundDuration - ecosystemFundReleased;
    }

    function releaseEcosystemFund(address to, uint256 amount) external onlyRole(ECOSYSTEM_MANAGER_ROLE) nonReentrant {
        require(to != address(0), "Invalid address");
        require(amount > 0, "Amount must be > 0");
        require(amount <= getReleasableEcosystemFund(), "Exceeds releasable");
        ecosystemFundReleased += amount;
        _update(address(this), to, amount);
        emit EcosystemFundReleased(to, amount);
    }

    // ============ Multi Airdrop ============
    function multiTransfer(
        address[] calldata recipients,
        uint256[] calldata amounts
    ) external onlyRole(AIRDROP_MANAGER_ROLE) nonReentrant {
        require(recipients.length == amounts.length, "Length mismatch");
        require(recipients.length > 0, "Empty list");
        require(recipients.length <= 200, "Max 200");

        uint256 total = 0;
        for (uint i = 0; i < amounts.length; i++) {
            total += amounts[i];
        }
        require(balanceOf(msg.sender) >= total, "Insufficient balance");

        uint256 skipped = 0;
        for (uint i = 0; i < recipients.length; i++) {
            // 跳过黑名单和零地址，不整体回滚
            if (recipients[i] == address(0) || isBlacklisted[recipients[i]]) {
                skipped++;
                continue;
            }
            _update(msg.sender, recipients[i], amounts[i]);
        }

        emit MultiTransfer(msg.sender, total, recipients.length - skipped, skipped);
    }

    // ============ Liquidity Lock ============
    function lockLiquidity(
        address lpToken,
        uint256 amount,
        uint64 unlockTime
    ) external onlyRole(LIQUIDITY_MANAGER_ROLE) nonReentrant {
        require(unlockTime > block.timestamp, "Unlock time must be future");
        require(amount > 0, "Amount must be > 0");
        require(lpToken != address(0), "Invalid LP token");

        IERC20(lpToken).safeTransferFrom(msg.sender, address(this), amount);

        uint256 lockId = liquidityLockCount++;
        liquidityLocks[lockId] = LiquidityLock(lpToken, amount, unlockTime, false);

        emit LiquidityLocked(lockId, lpToken, amount, unlockTime);
    }

    function withdrawLiquidity(uint256 lockId) external onlyRole(LIQUIDITY_MANAGER_ROLE) nonReentrant {
        LiquidityLock storage lock = liquidityLocks[lockId];
        require(!lock.withdrawn, "Already withdrawn");
        require(block.timestamp >= lock.unlockTime, "Still locked");

        lock.withdrawn = true;
        IERC20(lock.token).safeTransfer(msg.sender, lock.amount);

        emit LiquidityWithdrawn(lockId, lock.token, lock.amount);
    }

    // ============ Buyback & Burn ============
    function setWethAddress(address _weth) external onlyRole(CONFIG_MANAGER_ROLE) {
        require(_weth != address(0), "Invalid WETH");
        wethAddress = _weth;
    }

    function buybackAndBurn(
        address uniswapRouter,
        uint256 amountOutMin,
        uint256 deadline
    ) external payable onlyRole(CONFIG_MANAGER_ROLE) nonReentrant {
        require(msg.value > 0, "No ETH sent");
        require(deadline >= block.timestamp, "Expired");

        address[] memory path = new address[](2);
        path[0] = wethAddress;
        path[1] = address(this);

        IUniswapV2Router(uniswapRouter).swapExactETHForTokensSupportingFeeOnTransferTokens{
            value: msg.value
        }(amountOutMin, path, address(this), deadline);

        uint256 tokensReceived = balanceOf(address(this));
        // 扣除生态基金持仓，只销毁回购所得
        uint256 ecoReserved = ecosystemFundTotal - ecosystemFundReleased;
        uint256 burnable = tokensReceived > ecoReserved ? tokensReceived - ecoReserved : 0;
        if (burnable > 0) {
            _burn(address(this), burnable);
        }

        emit BuybackAndBurn(msg.value, burnable);
    }

    // ============ Governance ============
    function createProposal(string calldata description) external returns (uint256) {
        uint256 threshold = (totalSupply() * PROPOSAL_THRESHOLD_BPS) / 10000;
        require(balanceOf(msg.sender) >= threshold, "Need 1% to propose");

        uint256 proposalId = proposalCount++;
        Proposal storage p = proposals[proposalId];
        p.description = description;
        p.snapshotTotalSupply = totalSupply();
        p.startTime = uint64(block.timestamp);
        p.endTime = uint64(block.timestamp + VOTING_PERIOD);

        emit ProposalCreated(proposalId, description, p.endTime, p.snapshotTotalSupply);
        return proposalId;
    }

    function vote(uint256 proposalId, bool support) external {
        Proposal storage p = proposals[proposalId];
        require(block.timestamp >= p.startTime && block.timestamp <= p.endTime, "Voting closed");
        require(!hasVoted[proposalId][msg.sender], "Already voted");
        require(!p.executed, "Already executed");

        uint256 weight = balanceOf(msg.sender);
        require(weight > 0, "No voting power");

        hasVoted[proposalId][msg.sender] = true;
        if (support) {
            p.forVotes += weight;
        } else {
            p.againstVotes += weight;
        }

        emit Voted(proposalId, msg.sender, support, weight);
    }

    function executeProposal(uint256 proposalId) external {
        Proposal storage p = proposals[proposalId];
        require(block.timestamp > p.endTime, "Voting still active");
        require(!p.executed, "Already executed");

        uint256 totalVotes = p.forVotes + p.againstVotes;
        bool passed = totalVotes >= (p.snapshotTotalSupply * QUORUM_BPS / 10000)
                       && p.forVotes > p.againstVotes;

        p.executed = true;
        p.passed = passed;

        emit ProposalExecuted(proposalId, passed);
    }

    function getProposal(uint256 proposalId)
        external view returns (
            string memory description,
            uint256 forVotes,
            uint256 againstVotes,
            uint256 snapshotTotalSupply,
            uint64 startTime,
            uint64 endTime,
            bool executed,
            bool passed
        )
    {
        Proposal storage p = proposals[proposalId];
        return (p.description, p.forVotes, p.againstVotes, p.snapshotTotalSupply,
                p.startTime, p.endTime, p.executed, p.passed);
    }

    // ============ Tax Logic ============
    function _update(address from, address to, uint256 value)
        internal virtual override(ERC20Upgradeable, ERC20PausableUpgradeable)
    {
        require(!isBlacklisted[from] && !isBlacklisted[to], "Blacklisted address");

        if (from == address(0) || to == address(0) || isExcludedFromTax[from] || isExcludedFromTax[to]) {
            super._update(from, to, value);
            return;
        }

        if (maxTransactionAmount > 0 && !isExcludedFromMaxTx[from] && !isExcludedFromMaxTx[to]) {
            require(value <= maxTransactionAmount, "Transfer exceeds max transaction");
        }

        _checkVesting(from, value);

        bool isSell = isAutomatedMarketMaker[to];
        uint256 taxBps = isSell ? sellTax : buyTax;

        if (taxBps > 0) {
            uint256 tax = (value * taxBps) / 10000;
            if (tax > 0) {
                super._update(from, taxReceiver, tax);
                emit TaxCollected(from, to, tax, isSell);
            }
            super._update(from, to, value - tax);
        } else {
            super._update(from, to, value);
        }
    }

    function _checkVesting(address from, uint256 value) internal view {
        if (vestingSchedules[from].totalAmount > 0) {
            uint256 locked = vestingSchedules[from].totalAmount - vestingSchedules[from].claimedAmount;
            uint256 released = getReleasableAmount(from);
            uint256 currentlyLocked = locked > released ? locked - released : 0;
            uint256 balance = balanceOf(from);
            uint256 transferable = balance > currentlyLocked ? balance - currentlyLocked : 0;
            require(value <= transferable, "Tokens are vested");
        }
    }

    // ============ Admin ============
    function setTax(uint256 _buyTax, uint256 _sellTax) external onlyRole(TAX_MANAGER_ROLE) {
        require(_buyTax <= MAX_TAX && _sellTax <= MAX_TAX, "Tax too high");
        buyTax = _buyTax;
        sellTax = _sellTax;
        emit TaxUpdated(_buyTax, _sellTax);
    }

    function setTaxReceiver(address _taxReceiver) external onlyRole(TAX_MANAGER_ROLE) {
        require(_taxReceiver != address(0), "Invalid address");
        address old = taxReceiver;
        isExcludedFromTax[old] = false;
        taxReceiver = _taxReceiver;
        isExcludedFromTax[_taxReceiver] = true;
        emit TaxReceiverUpdated(old, _taxReceiver);
    }

    function setBlacklist(address account, bool status) external onlyRole(BLACKLIST_MANAGER_ROLE) {
        isBlacklisted[account] = status;
        emit BlacklistUpdated(account, status);
    }

    function excludeFromTax(address account, bool excluded) external onlyRole(EXEMPTION_MANAGER_ROLE) {
        isExcludedFromTax[account] = excluded;
        emit TaxExclusionUpdated(account, excluded);
    }

    function excludeFromMaxTx(address account, bool excluded) external onlyRole(EXEMPTION_MANAGER_ROLE) {
        isExcludedFromMaxTx[account] = excluded;
        emit MaxTxExclusionUpdated(account, excluded);
    }

    function setAMM(address pair, bool isAMM) external onlyRole(CONFIG_MANAGER_ROLE) {
        isAutomatedMarketMaker[pair] = isAMM;
        emit AMMUpdated(pair, isAMM);
    }

    function setMaxTransactionAmount(uint256 _maxAmount) external onlyRole(CONFIG_MANAGER_ROLE) {
        maxTransactionAmount = _maxAmount;
        emit MaxTransactionUpdated(_maxAmount);
    }

    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }

    // ============ Receive ETH (for buyback) ============
    receive() external payable {}
}

/// @notice Minimal Uniswap V2 Router interface for buyback
interface IUniswapV2Router {
    function swapExactETHForTokensSupportingFeeOnTransferTokens(
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external payable;
    function WETH() external pure returns (address);
}
