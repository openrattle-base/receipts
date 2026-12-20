// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ProofReceiptRegistry
/// @author OpenRattle contributors
/// @notice Permissionless, append-only registry of OpenRattle "proof receipt" hashes.
///
/// WHAT A RECEIPT MEANS
/// A receipt records exactly one claim: "a submitter says that some version of an
/// off-chain checker, working at a given level, produced this verdict for the source
/// code with this hash". The full receipt document lives off-chain; only its
/// keccak256 hash is stored here, so that anyone holding the document can show that
/// it existed, unmodified, no later than the recorded block timestamp.
///
/// WHAT A RECEIPT DOES NOT MEAN
/// - It is NOT a mathematical guarantee that the code is correct, safe or bug-free.
/// - This contract does NOT run, re-run or verify the checker. It cannot tell an
///   honest receipt from a fabricated one. Anyone can record any hash with any
///   level and any verdict.
/// - `passed == true` is the submitter's report of the checker's verdict, nothing more.
/// - The submitter address is whoever sent the transaction; it is not an
///   endorsement, an identity or an audit.
/// Consumers must fetch the receipt document, check that it hashes to the recorded
/// value, and decide for themselves how much to trust the checker and the submitter.
///
/// @dev No owner, no fees, no upgradeability, no external dependencies. Receipts
/// can never be edited or removed.
contract ProofReceiptRegistry {
    /// @notice On-chain summary of a recorded receipt.
    /// @param submitter Account that recorded the receipt (zero if not recorded).
    /// @param timestamp Block timestamp at which the receipt was recorded.
    /// @param level Check level claimed by the submitter: 0 = bounded check (L0),
    /// 1 = AI-assisted proof attempt (L1), 2 = real Rattle toolchain build (L2).
    /// A higher level is a stronger kind of check, not a guarantee.
    /// @param passed Verdict claimed by the submitter (true = the checker accepted).
    /// @param sourceHash Hash of the checked source snippet, as defined by the
    /// off-chain checker.
    struct Receipt {
        address submitter;
        uint64 timestamp;
        uint8 level;
        bool passed;
        bytes32 sourceHash;
    }

    /// @notice Emitted once for every recorded receipt.
    /// @param receiptHash keccak256 hash of the off-chain receipt document.
    /// @param sourceHash Hash of the checked source snippet.
    /// @param submitter Account that recorded the receipt.
    /// @param level Claimed check level (0..MAX_LEVEL).
    /// @param passed Claimed verdict.
    /// @param uri Optional, unvalidated pointer to the receipt document (may be
    /// empty). It is emitted only, never stored, and never checked on-chain.
    event ReceiptRecorded(
        bytes32 indexed receiptHash,
        bytes32 indexed sourceHash,
        address indexed submitter,
        uint8 level,
        bool passed,
        string uri
    );

    /// @notice The receipt hash has already been recorded; receipts are immutable.
    error AlreadyRecorded(bytes32 receiptHash);

    /// @notice The receipt hash or the source hash was zero.
    error ZeroHash();

    /// @notice The level is greater than MAX_LEVEL.
    error InvalidLevel(uint8 level);

    /// @notice Highest accepted level (2 = real Rattle toolchain build).
    uint8 public constant MAX_LEVEL = 2;

    mapping(bytes32 receiptHash => Receipt) private _receipts;
    mapping(bytes32 sourceHash => bytes32[]) private _receiptsBySource;
    uint256 private _totalReceipts;

    /// @notice Record a receipt hash. Open to anyone; first writer wins.
    /// @dev Recording proves only that `receiptHash` was known to `msg.sender` at
    /// this block. None of the arguments are verified against anything. Because
    /// the first writer wins, the recorded submitter is not necessarily the party
    /// that ran the checker.
    /// @param receiptHash keccak256 hash of the off-chain receipt document (non-zero).
    /// @param sourceHash Hash of the checked source snippet (non-zero).
    /// @param level Claimed check level, 0..MAX_LEVEL.
    /// @param passed Claimed verdict of the checker.
    /// @param uri Optional pointer to the receipt document; emitted, not stored.
    function record(
        bytes32 receiptHash,
        bytes32 sourceHash,
        uint8 level,
        bool passed,
        string calldata uri
    ) external {
        if (receiptHash == bytes32(0) || sourceHash == bytes32(0)) revert ZeroHash();
        if (level > MAX_LEVEL) revert InvalidLevel(level);
        if (_receipts[receiptHash].submitter != address(0)) revert AlreadyRecorded(receiptHash);

        _receipts[receiptHash] = Receipt({
            submitter: msg.sender,
            timestamp: uint64(block.timestamp),
            level: level,
            passed: passed,
            sourceHash: sourceHash
        });
        _receiptsBySource[sourceHash].push(receiptHash);
        unchecked {
            ++_totalReceipts;
        }

        emit ReceiptRecorded(receiptHash, sourceHash, msg.sender, level, passed, uri);
    }

    /// @notice Return the stored summary for a receipt hash.
    /// @dev Returns an all-zero struct if the hash was never recorded; use
    /// `exists` (or check `submitter != address(0)`) to tell the two apart.
    function getReceipt(bytes32 receiptHash) external view returns (Receipt memory) {
        return _receipts[receiptHash];
    }

    /// @notice Whether a receipt hash has been recorded.
    /// @dev Existence says nothing about the verdict or about correctness of the code.
    function exists(bytes32 receiptHash) external view returns (bool) {
        return _receipts[receiptHash].submitter != address(0);
    }

    /// @notice Number of receipts recorded so far.
    function totalReceipts() external view returns (uint256) {
        return _totalReceipts;
    }

    /// @notice Receipt hashes recorded for one source hash, in recording order.
    /// @dev The list is unbounded and may mix levels, verdicts and submitters,
    /// including contradictory or dishonest ones. Intended for off-chain reads;
    /// calling it from another contract may run out of gas for a popular source.
    function receiptsOf(bytes32 sourceHash) external view returns (bytes32[] memory) {
        return _receiptsBySource[sourceHash];
    }
}
