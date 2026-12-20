require("@nomicfoundation/hardhat-toolbox");

// Optional: load a local .env file if present (Node >= 20.12). Never commit .env.
try {
  process.loadEnvFile();
} catch (_) {
  // No .env file (or older Node): rely on the real environment.
}

// The deployer key is read from the environment only. When it is absent the
// config still loads (tests and compilation need no key); deploying to a live
// network will then fail with a clear message from scripts/deploy.js.
const key = process.env.DEPLOYER_PRIVATE_KEY;
const accounts = key ? [key.startsWith("0x") ? key : `0x${key}`] : [];

/** @type {import("hardhat/config").HardhatUserConfig} */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    baseSepolia: {
      url: "https://sepolia.base.org",
      chainId: 84532,
      accounts,
    },
    base: {
      url: "https://mainnet.base.org",
      chainId: 8453,
      accounts,
    },
  },
};
