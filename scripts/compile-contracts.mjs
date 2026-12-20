import solc from 'solc';
import fs from 'fs';
import path from 'path';

const SHARED_ERC20 = `interface IERC20 {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}`;

const SIMPLE_MILESTONE_SOL = `// SPDX-License-Identifier: MIT
pragma solidity >=0.8.20 <0.10.0;

${SHARED_ERC20}

/**
 * @title SimpleMilestoneEscrow
 * @notice Trust-minimized milestone escrow for native zkLTC or ERC-20 tokens on LitVM.
 *         No admin withdraw, no pause-and-seize, protocol fee hard-capped at 10% (1000 bps).
 */
contract SimpleMilestoneEscrow {
    enum State { Created, Funded, Disputed, Completed, Refunded, Cancelled }

    uint16 public constant MAX_PROTOCOL_FEE_BPS = 1000; // 10% hard cap
    uint16 public constant BPS_DENOMINATOR = 10000;

    address public immutable payer;
    address public immutable payee;
    address public immutable token; // address(0) = native zkLTC
    address public immutable feeRecipient;
    uint16 public immutable protocolFeeBps;
    uint64 public immutable refundDeadline;
    uint256 public immutable totalAmount;

    State public state;
    uint256 public releasedAmount;
    uint256 public milestoneCount;
    mapping(uint256 => uint16) public milestoneBps;
    mapping(uint256 => bool) public milestoneReleased;

    bool public payerAgreedCancel;
    bool public payeeAgreedCancel;
    uint256 private _locked = 1;

    event Funded(address indexed payer, uint256 amount);
    event MilestoneReleased(uint256 indexed index, uint256 payeeAmount, uint256 protocolFee);
    event Refunded(address indexed payer, uint256 amount);
    event Disputed(address indexed caller);
    event Resolved(uint256 payeeAmount, uint256 payerAmount, uint256 protocolFee);
    event CancelAgreed(address indexed party);
    event Cancelled(uint256 refundAmount);

    modifier nonReentrant() {
        require(_locked == 1, "REENTRANCY");
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(
        address _payer,
        address _payee,
        address _token,
        address _feeRecipient,
        uint16 _protocolFeeBps,
        uint64 _refundDeadline,
        uint256 _totalAmount,
        uint16[] memory _milestoneBps
    ) {
        require(_payer != address(0) && _payee != address(0), "ZERO_PARTY");
        require(_payer != _payee, "SAME_PARTY");
        require(_protocolFeeBps <= MAX_PROTOCOL_FEE_BPS, "FEE_CAP_EXCEEDED");
        require(_protocolFeeBps == 0 || _feeRecipient != address(0), "ZERO_FEE_RECIPIENT");
        require(_totalAmount > 0, "ZERO_AMOUNT");
        require(_refundDeadline > block.timestamp, "PAST_DEADLINE");
        require(_milestoneBps.length > 0 && _milestoneBps.length <= 10, "INVALID_MILESTONES");

        uint256 sum;
        for (uint256 i = 0; i < _milestoneBps.length; i++) {
            require(_milestoneBps[i] > 0, "ZERO_MILESTONE");
            milestoneBps[i] = _milestoneBps[i];
            sum += _milestoneBps[i];
        }
        require(sum == BPS_DENOMINATOR, "MILESTONES_MUST_SUM_10000");

        payer = _payer;
        payee = _payee;
        token = _token;
        feeRecipient = _feeRecipient;
        protocolFeeBps = _protocolFeeBps;
        refundDeadline = _refundDeadline;
        totalAmount = _totalAmount;
        milestoneCount = _milestoneBps.length;
        state = State.Created;
    }

    function fund() external payable nonReentrant {
        require(state == State.Created, "NOT_CREATED");
        require(msg.sender == payer, "ONLY_PAYER");

        if (token == address(0)) {
            require(msg.value == totalAmount, "INVALID_ZKLTC_VALUE");
        } else {
            require(msg.value == 0, "UNEXPECTED_ZKLTC");
            require(IERC20(token).transferFrom(payer, address(this), totalAmount), "ERC20_TRANSFER_FAILED");
        }

        state = State.Funded;
        emit Funded(payer, totalAmount);
    }

    function release(uint256 milestoneIndex) external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer, "ONLY_PAYER");
        require(milestoneIndex < milestoneCount, "BAD_INDEX");
        require(!milestoneReleased[milestoneIndex], "ALREADY_RELEASED");

        milestoneReleased[milestoneIndex] = true;
        uint256 tranche = (totalAmount * milestoneBps[milestoneIndex]) / BPS_DENOMINATOR;
        uint256 remaining = totalAmount - releasedAmount;
        if (tranche > remaining) tranche = remaining;

        releasedAmount += tranche;
        if (releasedAmount >= totalAmount) {
            state = State.Completed;
        }

        uint256 fee = (tranche * protocolFeeBps) / BPS_DENOMINATOR;
        uint256 netPayee = tranche - fee;

        _payout(payee, netPayee);
        if (fee > 0) _payout(feeRecipient, fee);

        emit MilestoneReleased(milestoneIndex, netPayee, fee);
    }

    function refund() external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer, "ONLY_PAYER");
        require(block.timestamp >= refundDeadline, "DEADLINE_NOT_REACHED");

        uint256 remaining = totalAmount - releasedAmount;
        require(remaining > 0, "NOTHING_TO_REFUND");

        state = State.Refunded;
        _payout(payer, remaining);
        emit Refunded(payer, remaining);
    }

    function dispute() external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer || msg.sender == payee, "ONLY_PARTY");
        state = State.Disputed;
        emit Disputed(msg.sender);
    }

    function resolve(uint256 payeeShareBps) external nonReentrant {
        require(state == State.Disputed, "NOT_DISPUTED");
        require(msg.sender == payer, "SIMPLE_ESCROW_PAYER_SETTLES");
        require(payeeShareBps <= BPS_DENOMINATOR, "INVALID_BPS");

        uint256 remaining = totalAmount - releasedAmount;
        state = State.Completed;

        uint256 grossPayee = (remaining * payeeShareBps) / BPS_DENOMINATOR;
        uint256 payerBack = remaining - grossPayee;
        uint256 fee = (grossPayee * protocolFeeBps) / BPS_DENOMINATOR;
        uint256 netPayee = grossPayee - fee;

        if (netPayee > 0) _payout(payee, netPayee);
        if (fee > 0) _payout(feeRecipient, fee);
        if (payerBack > 0) _payout(payer, payerBack);

        emit Resolved(netPayee, payerBack, fee);
    }

    function agreeCancel() external nonReentrant {
        require(state == State.Funded || state == State.Disputed, "CANNOT_CANCEL");
        require(msg.sender == payer || msg.sender == payee, "ONLY_PARTY");

        if (msg.sender == payer) payerAgreedCancel = true;
        if (msg.sender == payee) payeeAgreedCancel = true;
        emit CancelAgreed(msg.sender);

        if (payerAgreedCancel && payeeAgreedCancel) {
            uint256 remaining = totalAmount - releasedAmount;
            state = State.Cancelled;
            if (remaining > 0) _payout(payer, remaining);
            emit Cancelled(remaining);
        }
    }

    function getSummary()
        external
        view
        returns (
            uint8 currentState,
            uint256 total,
            uint256 released,
            uint256 remaining,
            uint64 deadline,
            uint16 feeBps,
            uint256 milestones
        )
    {
        return (
            uint8(state),
            totalAmount,
            releasedAmount,
            totalAmount - releasedAmount,
            refundDeadline,
            protocolFeeBps,
            milestoneCount
        );
    }

    function _payout(address to, uint256 amount) internal {
        if (amount == 0) return;
        if (token == address(0)) {
            (bool ok, ) = to.call{value: amount}("");
            require(ok, "ZKLTC_TRANSFER_FAILED");
        } else {
            require(IERC20(token).transfer(to, amount), "ERC20_PAYOUT_FAILED");
        }
    }
}
`;

const DISPUTE_SAFE_SOL = `// SPDX-License-Identifier: MIT
pragma solidity >=0.8.20 <0.10.0;

${SHARED_ERC20}

/**
 * @title DisputeSafeEscrow
 * @notice Milestone escrow with neutral arbiter dispute resolution.
 *         Arbiter fee hard-capped at 5% (500 bps); protocol fee hard-capped at 10% (1000 bps).
 *         No admin withdraw, no pause-and-seize, reentrancy protected.
 */
contract DisputeSafeEscrow {
    enum State { Created, Funded, Disputed, Completed, Refunded, Cancelled }

    uint16 public constant MAX_PROTOCOL_FEE_BPS = 1000; // 10% hard cap
    uint16 public constant MAX_ARBITER_FEE_BPS = 500;   // 5% hard cap
    uint16 public constant BPS_DENOMINATOR = 10000;

    address public immutable payer;
    address public immutable payee;
    address public immutable arbiter;
    address public immutable token; // address(0) = native zkLTC
    address public immutable feeRecipient;
    uint16 public immutable protocolFeeBps;
    uint16 public immutable arbiterFeeBps;
    uint64 public immutable refundDeadline;
    uint256 public immutable totalAmount;

    State public state;
    uint256 public releasedAmount;
    uint256 public milestoneCount;
    mapping(uint256 => uint16) public milestoneBps;
    mapping(uint256 => bool) public milestoneReleased;

    bool public payerAgreedCancel;
    bool public payeeAgreedCancel;
    uint256 private _locked = 1;

    event Funded(address indexed payer, uint256 amount);
    event MilestoneReleased(uint256 indexed index, uint256 payeeAmount, uint256 protocolFee);
    event Refunded(address indexed payer, uint256 amount);
    event Disputed(address indexed caller);
    event Resolved(address indexed arbiter, uint256 payeeAmount, uint256 payerAmount, uint256 arbiterFee, uint256 protocolFee);
    event CancelAgreed(address indexed party);
    event Cancelled(uint256 refundAmount);

    modifier nonReentrant() {
        require(_locked == 1, "REENTRANCY");
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(
        address _payer,
        address _payee,
        address _arbiter,
        address _token,
        address _feeRecipient,
        uint16 _protocolFeeBps,
        uint16 _arbiterFeeBps,
        uint64 _refundDeadline,
        uint256 _totalAmount,
        uint16[] memory _milestoneBps
    ) {
        require(_payer != address(0) && _payee != address(0) && _arbiter != address(0), "ZERO_PARTY");
        require(_payer != _payee && _arbiter != _payer && _arbiter != _payee, "DISTINCT_PARTIES_REQUIRED");
        require(_protocolFeeBps <= MAX_PROTOCOL_FEE_BPS, "PROTOCOL_FEE_CAP");
        require(_arbiterFeeBps <= MAX_ARBITER_FEE_BPS, "ARBITER_FEE_CAP");
        require(_protocolFeeBps == 0 || _feeRecipient != address(0), "ZERO_FEE_RECIPIENT");
        require(_totalAmount > 0, "ZERO_AMOUNT");
        require(_refundDeadline > block.timestamp, "PAST_DEADLINE");
        require(_milestoneBps.length > 0 && _milestoneBps.length <= 10, "INVALID_MILESTONES");

        uint256 sum;
        for (uint256 i = 0; i < _milestoneBps.length; i++) {
            require(_milestoneBps[i] > 0, "ZERO_MILESTONE");
            milestoneBps[i] = _milestoneBps[i];
            sum += _milestoneBps[i];
        }
        require(sum == BPS_DENOMINATOR, "MILESTONES_MUST_SUM_10000");

        payer = _payer;
        payee = _payee;
        arbiter = _arbiter;
        token = _token;
        feeRecipient = _feeRecipient;
        protocolFeeBps = _protocolFeeBps;
        arbiterFeeBps = _arbiterFeeBps;
        refundDeadline = _refundDeadline;
        totalAmount = _totalAmount;
        milestoneCount = _milestoneBps.length;
        state = State.Created;
    }

    function fund() external payable nonReentrant {
        require(state == State.Created, "NOT_CREATED");
        require(msg.sender == payer, "ONLY_PAYER");

        if (token == address(0)) {
            require(msg.value == totalAmount, "INVALID_ZKLTC_VALUE");
        } else {
            require(msg.value == 0, "UNEXPECTED_ZKLTC");
            require(IERC20(token).transferFrom(payer, address(this), totalAmount), "ERC20_TRANSFER_FAILED");
        }

        state = State.Funded;
        emit Funded(payer, totalAmount);
    }

    function release(uint256 milestoneIndex) external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer, "ONLY_PAYER");
        require(milestoneIndex < milestoneCount, "BAD_INDEX");
        require(!milestoneReleased[milestoneIndex], "ALREADY_RELEASED");

        milestoneReleased[milestoneIndex] = true;
        uint256 tranche = (totalAmount * milestoneBps[milestoneIndex]) / BPS_DENOMINATOR;
        uint256 remaining = totalAmount - releasedAmount;
        if (tranche > remaining) tranche = remaining;

        releasedAmount += tranche;
        if (releasedAmount >= totalAmount) {
            state = State.Completed;
        }

        uint256 fee = (tranche * protocolFeeBps) / BPS_DENOMINATOR;
        uint256 netPayee = tranche - fee;

        _payout(payee, netPayee);
        if (fee > 0) _payout(feeRecipient, fee);

        emit MilestoneReleased(milestoneIndex, netPayee, fee);
    }

    function refund() external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer, "ONLY_PAYER");
        require(block.timestamp >= refundDeadline, "DEADLINE_NOT_REACHED");

        uint256 remaining = totalAmount - releasedAmount;
        require(remaining > 0, "NOTHING_TO_REFUND");

        state = State.Refunded;
        _payout(payer, remaining);
        emit Refunded(payer, remaining);
    }

    function dispute() external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer || msg.sender == payee, "ONLY_PARTY");
        state = State.Disputed;
        emit Disputed(msg.sender);
    }

    function resolve(uint256 payeeShareBps) external nonReentrant {
        require(state == State.Disputed, "NOT_DISPUTED");
        require(msg.sender == arbiter, "ONLY_ARBITER");
        require(payeeShareBps <= BPS_DENOMINATOR, "INVALID_BPS");

        uint256 remaining = totalAmount - releasedAmount;
        state = State.Completed;

        uint256 arbiterFee = (remaining * arbiterFeeBps) / BPS_DENOMINATOR;
        uint256 distributable = remaining - arbiterFee;

        uint256 grossPayee = (distributable * payeeShareBps) / BPS_DENOMINATOR;
        uint256 payerBack = distributable - grossPayee;
        uint256 protocolFee = (grossPayee * protocolFeeBps) / BPS_DENOMINATOR;
        uint256 netPayee = grossPayee - protocolFee;

        if (arbiterFee > 0) _payout(arbiter, arbiterFee);
        if (netPayee > 0) _payout(payee, netPayee);
        if (protocolFee > 0) _payout(feeRecipient, protocolFee);
        if (payerBack > 0) _payout(payer, payerBack);

        emit Resolved(arbiter, netPayee, payerBack, arbiterFee, protocolFee);
    }

    function agreeCancel() external nonReentrant {
        require(state == State.Funded || state == State.Disputed, "CANNOT_CANCEL");
        require(msg.sender == payer || msg.sender == payee, "ONLY_PARTY");

        if (msg.sender == payer) payerAgreedCancel = true;
        if (msg.sender == payee) payeeAgreedCancel = true;
        emit CancelAgreed(msg.sender);

        if (payerAgreedCancel && payeeAgreedCancel) {
            uint256 remaining = totalAmount - releasedAmount;
            state = State.Cancelled;
            if (remaining > 0) _payout(payer, remaining);
            emit Cancelled(remaining);
        }
    }

    function getSummary()
        external
        view
        returns (
            uint8 currentState,
            uint256 total,
            uint256 released,
            uint256 remaining,
            uint64 deadline,
            uint16 feeBps,
            uint256 milestones
        )
    {
        return (
            uint8(state),
            totalAmount,
            releasedAmount,
            totalAmount - releasedAmount,
            refundDeadline,
            protocolFeeBps,
            milestoneCount
        );
    }

    function _payout(address to, uint256 amount) internal {
        if (amount == 0) return;
        if (token == address(0)) {
            (bool ok, ) = to.call{value: amount}("");
            require(ok, "ZKLTC_TRANSFER_FAILED");
        } else {
            require(IERC20(token).transfer(to, amount), "ERC20_PAYOUT_FAILED");
        }
    }
}
`;

const TIMEOUT_AUTORELEASE_SOL = `// SPDX-License-Identifier: MIT
pragma solidity >=0.8.20 <0.10.0;

${SHARED_ERC20}

/**
 * @title TimeoutAutoReleaseEscrow
 * @notice Optimistic escrow that auto-releases remaining funds to the payee once the
 *         deadline elapses without a dispute. Optional arbiter or mutual cancel supported.
 *         Protocol fee hard-capped at 10% (1000 bps). No admin withdraw.
 */
contract TimeoutAutoReleaseEscrow {
    enum State { Created, Funded, Disputed, Completed, Refunded, Cancelled }

    uint16 public constant MAX_PROTOCOL_FEE_BPS = 1000; // 10% hard cap
    uint16 public constant BPS_DENOMINATOR = 10000;

    address public immutable payer;
    address public immutable payee;
    address public immutable arbiter; // optional, address(0) allowed
    address public immutable token;   // address(0) = native zkLTC
    address public immutable feeRecipient;
    uint16 public immutable protocolFeeBps;
    uint64 public immutable autoReleaseDeadline;
    uint256 public immutable totalAmount;

    State public state;
    uint256 public releasedAmount;
    uint256 public milestoneCount;
    mapping(uint256 => uint16) public milestoneBps;
    mapping(uint256 => bool) public milestoneReleased;

    bool public payerAgreedCancel;
    bool public payeeAgreedCancel;
    uint256 private _locked = 1;

    event Funded(address indexed payer, uint256 amount);
    event MilestoneReleased(uint256 indexed index, uint256 payeeAmount, uint256 protocolFee);
    event AutoReleased(address indexed caller, uint256 payeeAmount, uint256 protocolFee);
    event Refunded(address indexed payer, uint256 amount);
    event Disputed(address indexed caller);
    event Resolved(uint256 payeeAmount, uint256 payerAmount, uint256 protocolFee);
    event CancelAgreed(address indexed party);
    event Cancelled(uint256 refundAmount);

    modifier nonReentrant() {
        require(_locked == 1, "REENTRANCY");
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(
        address _payer,
        address _payee,
        address _arbiter,
        address _token,
        address _feeRecipient,
        uint16 _protocolFeeBps,
        uint64 _autoReleaseDeadline,
        uint256 _totalAmount,
        uint16[] memory _milestoneBps
    ) {
        require(_payer != address(0) && _payee != address(0), "ZERO_PARTY");
        require(_payer != _payee, "SAME_PARTY");
        require(_protocolFeeBps <= MAX_PROTOCOL_FEE_BPS, "FEE_CAP_EXCEEDED");
        require(_protocolFeeBps == 0 || _feeRecipient != address(0), "ZERO_FEE_RECIPIENT");
        require(_totalAmount > 0, "ZERO_AMOUNT");
        require(_autoReleaseDeadline > block.timestamp, "PAST_DEADLINE");
        require(_milestoneBps.length > 0 && _milestoneBps.length <= 10, "INVALID_MILESTONES");

        uint256 sum;
        for (uint256 i = 0; i < _milestoneBps.length; i++) {
            require(_milestoneBps[i] > 0, "ZERO_MILESTONE");
            milestoneBps[i] = _milestoneBps[i];
            sum += _milestoneBps[i];
        }
        require(sum == BPS_DENOMINATOR, "MILESTONES_MUST_SUM_10000");

        payer = _payer;
        payee = _payee;
        arbiter = _arbiter;
        token = _token;
        feeRecipient = _feeRecipient;
        protocolFeeBps = _protocolFeeBps;
        autoReleaseDeadline = _autoReleaseDeadline;
        totalAmount = _totalAmount;
        milestoneCount = _milestoneBps.length;
        state = State.Created;
    }

    function fund() external payable nonReentrant {
        require(state == State.Created, "NOT_CREATED");
        require(msg.sender == payer, "ONLY_PAYER");

        if (token == address(0)) {
            require(msg.value == totalAmount, "INVALID_ZKLTC_VALUE");
        } else {
            require(msg.value == 0, "UNEXPECTED_ZKLTC");
            require(IERC20(token).transferFrom(payer, address(this), totalAmount), "ERC20_TRANSFER_FAILED");
        }

        state = State.Funded;
        emit Funded(payer, totalAmount);
    }

    function release(uint256 milestoneIndex) external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer, "ONLY_PAYER");
        require(milestoneIndex < milestoneCount, "BAD_INDEX");
        require(!milestoneReleased[milestoneIndex], "ALREADY_RELEASED");

        milestoneReleased[milestoneIndex] = true;
        uint256 tranche = (totalAmount * milestoneBps[milestoneIndex]) / BPS_DENOMINATOR;
        uint256 remaining = totalAmount - releasedAmount;
        if (tranche > remaining) tranche = remaining;

        releasedAmount += tranche;
        if (releasedAmount >= totalAmount) {
            state = State.Completed;
        }

        uint256 fee = (tranche * protocolFeeBps) / BPS_DENOMINATOR;
        uint256 netPayee = tranche - fee;

        _payout(payee, netPayee);
        if (fee > 0) _payout(feeRecipient, fee);

        emit MilestoneReleased(milestoneIndex, netPayee, fee);
    }

    function autoRelease() external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(block.timestamp >= autoReleaseDeadline, "TIMEOUT_NOT_REACHED");

        uint256 remaining = totalAmount - releasedAmount;
        require(remaining > 0, "NOTHING_TO_RELEASE");

        releasedAmount = totalAmount;
        state = State.Completed;

        uint256 fee = (remaining * protocolFeeBps) / BPS_DENOMINATOR;
        uint256 netPayee = remaining - fee;

        _payout(payee, netPayee);
        if (fee > 0) _payout(feeRecipient, fee);

        emit AutoReleased(msg.sender, netPayee, fee);
    }

    function refund() external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payee, "ONLY_PAYEE_VOLUNTARY_REFUND");

        uint256 remaining = totalAmount - releasedAmount;
        require(remaining > 0, "NOTHING_TO_REFUND");

        state = State.Refunded;
        _payout(payer, remaining);
        emit Refunded(payer, remaining);
    }

    function dispute() external nonReentrant {
        require(state == State.Funded, "NOT_FUNDED");
        require(msg.sender == payer || msg.sender == payee, "ONLY_PARTY");
        require(block.timestamp < autoReleaseDeadline, "TIMEOUT_ALREADY_ELAPSED");
        state = State.Disputed;
        emit Disputed(msg.sender);
    }

    function resolve(uint256 payeeShareBps) external nonReentrant {
        require(state == State.Disputed, "NOT_DISPUTED");
        address resolver = arbiter != address(0) ? arbiter : payer;
        require(msg.sender == resolver, "ONLY_RESOLVER");
        require(payeeShareBps <= BPS_DENOMINATOR, "INVALID_BPS");

        uint256 remaining = totalAmount - releasedAmount;
        state = State.Completed;

        uint256 grossPayee = (remaining * payeeShareBps) / BPS_DENOMINATOR;
        uint256 payerBack = remaining - grossPayee;
        uint256 fee = (grossPayee * protocolFeeBps) / BPS_DENOMINATOR;
        uint256 netPayee = grossPayee - fee;

        if (netPayee > 0) _payout(payee, netPayee);
        if (fee > 0) _payout(feeRecipient, fee);
        if (payerBack > 0) _payout(payer, payerBack);

        emit Resolved(netPayee, payerBack, fee);
    }

    function agreeCancel() external nonReentrant {
        require(state == State.Funded || state == State.Disputed, "CANNOT_CANCEL");
        require(msg.sender == payer || msg.sender == payee, "ONLY_PARTY");

        if (msg.sender == payer) payerAgreedCancel = true;
        if (msg.sender == payee) payeeAgreedCancel = true;
        emit CancelAgreed(msg.sender);

        if (payerAgreedCancel && payeeAgreedCancel) {
            uint256 remaining = totalAmount - releasedAmount;
            state = State.Cancelled;
            if (remaining > 0) _payout(payer, remaining);
            emit Cancelled(remaining);
        }
    }

    function getSummary()
        external
        view
        returns (
            uint8 currentState,
            uint256 total,
            uint256 released,
            uint256 remaining,
            uint64 deadline,
            uint16 feeBps,
            uint256 milestones
        )
    {
        return (
            uint8(state),
            totalAmount,
            releasedAmount,
            totalAmount - releasedAmount,
            autoReleaseDeadline,
            protocolFeeBps,
            milestoneCount
        );
    }

    function _payout(address to, uint256 amount) internal {
        if (amount == 0) return;
        if (token == address(0)) {
            (bool ok, ) = to.call{value: amount}("");
            require(ok, "ZKLTC_TRANSFER_FAILED");
        } else {
            require(IERC20(token).transfer(to, amount), "ERC20_PAYOUT_FAILED");
        }
    }
}
`;

const input = {
  language: 'Solidity',
  sources: {
    'SimpleMilestoneEscrow.sol': { content: SIMPLE_MILESTONE_SOL },
    'DisputeSafeEscrow.sol': { content: DISPUTE_SAFE_SOL },
    'TimeoutAutoReleaseEscrow.sol': { content: TIMEOUT_AUTORELEASE_SOL },
  },
  settings: {
    evmVersion: 'paris',
    optimizer: { enabled: true, runs: 200 },
    outputSelection: {
      '*': {
        '*': ['abi', 'evm.bytecode.object'],
      },
    },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));

if (output.errors) {
  const fatal = output.errors.filter((e) => e.severity === 'error');
  if (fatal.length > 0) {
    console.error('Compilation errors:', fatal);
    process.exit(1);
  }
}

const contracts = {
  'simple-milestone': {
    contractName: 'SimpleMilestoneEscrow',
    source: SIMPLE_MILESTONE_SOL.trim(),
    abi: output.contracts['SimpleMilestoneEscrow.sol'].SimpleMilestoneEscrow.abi,
    bytecode: '0x' + output.contracts['SimpleMilestoneEscrow.sol'].SimpleMilestoneEscrow.evm.bytecode.object,
  },
  'dispute-safe': {
    contractName: 'DisputeSafeEscrow',
    source: DISPUTE_SAFE_SOL.trim(),
    abi: output.contracts['DisputeSafeEscrow.sol'].DisputeSafeEscrow.abi,
    bytecode: '0x' + output.contracts['DisputeSafeEscrow.sol'].DisputeSafeEscrow.evm.bytecode.object,
  },
  'timeout-autorelease': {
    contractName: 'TimeoutAutoReleaseEscrow',
    source: TIMEOUT_AUTORELEASE_SOL.trim(),
    abi: output.contracts['TimeoutAutoReleaseEscrow.sol'].TimeoutAutoReleaseEscrow.abi,
    bytecode: '0x' + output.contracts['TimeoutAutoReleaseEscrow.sol'].TimeoutAutoReleaseEscrow.evm.bytecode.object,
  },
};

const outDir = path.resolve(process.cwd(), 'lib/contracts');
fs.mkdirSync(outDir, { recursive: true });

const tsContent = `// Auto-generated by scripts/compile-contracts.mjs using solc (EVM target: paris, optimizer: 200 runs)
// Do not edit bytecode manually.

export type EscrowTemplateId = 'simple-milestone' | 'dispute-safe' | 'timeout-autorelease';

export interface CompiledEscrowArtifact {
  contractName: string;
  source: string;
  abi: readonly Record<string, unknown>[];
  bytecode: \`0x\${string}\`;
}

export const COMPILED_CONTRACTS: Record<EscrowTemplateId, CompiledEscrowArtifact> = ${JSON.stringify(contracts, null, 2)} as const;
`;

fs.writeFileSync(path.join(outDir, 'compiled.ts'), tsContent, 'utf8');
console.log('Successfully compiled 3 LitVM escrow contracts to lib/contracts/compiled.ts');
for (const [id, c] of Object.entries(contracts)) {
  console.log(` - ${id} (${c.contractName}): bytecode length ${(c.bytecode.length - 2) / 2} bytes, ABI items ${c.abi.length}`);
}
