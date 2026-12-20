# OpenRattle receipts

A small, permissionless on-chain registry of OpenRattle **proof receipt** hashes, built for [Base](https://base.org).

**Status: not deployed yet.** See [Deployments](#deployments).

## What it is

OpenRattle's off-chain checker takes a code snippet annotated with `requires` / `ensures` contracts and produces a *proof receipt*: a document stating which checker version ran, at which level, on which source hash, and what verdict it gave.

`ProofReceiptRegistry` stores the keccak256 hash of that receipt on-chain, together with a short summary (submitter, timestamp, level, verdict, source hash). Anyone holding the receipt document can then show that it existed, unmodified, no later than the recorded block.

Levels:

| Level | Name | Meaning |
| ----- | ---- | ------- |
| 0 | L0 | Bounded check |
| 1 | L1 | AI-assisted proof attempt |
| 2 | L2 | Real Rattle toolchain build |

The contract has no owner, no fees, no upgradeability and no external dependencies. Receipts cannot be edited or removed.

## Honest limits

Read these before relying on anything recorded here.

- **Not a mathematical guarantee.** A receipt only records "this checker version, at this level, gave this verdict for this source hash". It does not prove that the code is correct, safe or free of bugs.
- **The contract verifies nothing.** It does not run or re-run the checker. Anyone can record any hash with any level and any verdict, including a false one. `passed = true` is the submitter's claim.
- **First writer wins.** The recorded submitter is whoever recorded the hash first, which is not necessarily whoever ran the checker. It is not an identity, an endorsement or an audit.
- **The `uri` is not stored or validated.** It appears only in the event log and may be empty, dead or misleading. Always fetch the receipt, hash it yourself and compare.
- **Unaudited.** This contract has not had a security audit. Use it at your own risk.
- **Independent of Anthropic.** OpenRattle is an independent open-source project and is not affiliated with, endorsed by or sponsored by Anthropic. Rattle is Anthropic's research preview; an L2 receipt says only that the Rattle toolchain was reported to have been used.

## Interface

Contract: [`contracts/ProofReceiptRegistry.sol`](contracts/ProofReceiptRegistry.sol). ABI: [`abi/ProofReceiptRegistry.json`](abi/ProofReceiptRegistry.json).

```solidity
struct Receipt { address submitter; uint64 timestamp; uint8 level; bool passed; bytes32 sourceHash; }
```

| Member | Kind | Description |
| ------ | ---- | ----------- |
| `record(bytes32 receiptHash, bytes32 sourceHash, uint8 level, bool passed, string uri)` | function | Records a receipt. Open to anyone. Emits `ReceiptRecorded`. |
| `getReceipt(bytes32 receiptHash) → Receipt` | view | Stored summary; all-zero if the hash was never recorded. |
| `exists(bytes32 receiptHash) → bool` | view | Whether the receipt hash has been recorded. |
| `totalReceipts() → uint256` | view | Number of receipts recorded. |
| `receiptsOf(bytes32 sourceHash) → bytes32[]` | view | Receipt hashes recorded for one source, in recording order. Unbounded; meant for off-chain reads. |
| `MAX_LEVEL() → uint8` | constant | `2`. |
| `ReceiptRecorded(bytes32 indexed receiptHash, bytes32 indexed sourceHash, address indexed submitter, uint8 level, bool passed, string uri)` | event | Emitted once per recorded receipt. |
| `ZeroHash()` | error | `receiptHash` or `sourceHash` is zero. |
| `InvalidLevel(uint8 level)` | error | `level > MAX_LEVEL`. |
| `AlreadyRecorded(bytes32 receiptHash)` | error | The receipt hash is already recorded. |

## Test

Requires Node.js 20 or newer.

```sh
npm install
npm test
```

The tests run on Hardhat's in-process network; no key and no RPC access are needed.

To regenerate the committed ABI after changing the contract:

```sh
npm run export-abi
```

A test fails if `abi/ProofReceiptRegistry.json` is out of date.

## Deploy

Deploying needs an account funded with ETH on the target network. The key is read from the `DEPLOYER_PRIVATE_KEY` environment variable and is never stored in the repository. Either export it in your shell or copy `.env.example` to `.env` (git-ignored) and fill it in. Use a dedicated deployer account.

Base Sepolia (testnet, chain ID 84532):

```sh
npx hardhat run scripts/deploy.js --network baseSepolia
```

Base (mainnet, chain ID 8453):

```sh
npx hardhat run scripts/deploy.js --network base
```

The script prints the address and writes `deployments/<network>.json` with the address, deploy block and transaction hash. Commit that file and fill in the table below.

| Network | Chain ID | RPC |
| ------- | -------- | --- |
| `baseSepolia` | 84532 | `https://sepolia.base.org` |
| `base` | 8453 | `https://mainnet.base.org` |

Compiler: Solidity 0.8.24, optimizer enabled with 200 runs (see `hardhat.config.js`). Use the same settings when verifying the source on a block explorer.

## Deployments

**Status: not deployed yet.**

| Network | Chain ID | Address | Deploy block | Tx hash |
| ------- | -------- | ------- | ------------ | ------- |
| Base Sepolia | 84532 | — | — | — |
| Base | 8453 | — | — | — |

## Roadmap (not built)

Nothing in this section exists yet. These are ideas, not features.

- **EAS attestation mirror.** Mirror each receipt as an Ethereum Attestation Service attestation on Base so that existing attestation tooling can read it.
- **Paymaster-sponsored receipts.** Let a paymaster cover gas so that recording a receipt costs the submitter nothing.

## License

[MIT](LICENSE). Copyright (c) 2026 OpenRattle contributors.
