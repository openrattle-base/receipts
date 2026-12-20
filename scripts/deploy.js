// Deploys ProofReceiptRegistry to the network selected with --network and
// writes deployments/<network>.json (address, deploy block, tx hash).
//
//   npx hardhat run scripts/deploy.js --network baseSepolia
//   npx hardhat run scripts/deploy.js --network base
//
// The deployer key is read from the DEPLOYER_PRIVATE_KEY environment variable
// by hardhat.config.js. It is never written to disk by this script.

const fs = require("node:fs");
const path = require("node:path");
const hre = require("hardhat");

async function main() {
  const { ethers, network } = hre;

  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error(
      `No deployer account for network "${network.name}". ` +
        "Set the DEPLOYER_PRIVATE_KEY environment variable."
    );
  }

  const { chainId } = await ethers.provider.getNetwork();
  console.log(`Network:  ${network.name} (chainId ${chainId})`);
  console.log(`Deployer: ${deployer.address}`);

  const factory = await ethers.getContractFactory("ProofReceiptRegistry", deployer);
  const registry = await factory.deploy();
  const tx = registry.deploymentTransaction();
  console.log(`Tx:       ${tx.hash}`);

  const receipt = await tx.wait();
  const address = await registry.getAddress();
  console.log(`Address:  ${address}`);
  console.log(`Block:    ${receipt.blockNumber}`);

  const deployment = {
    contract: "ProofReceiptRegistry",
    network: network.name,
    chainId: Number(chainId),
    address,
    deployBlock: receipt.blockNumber,
    txHash: tx.hash,
    deployer: deployer.address,
  };

  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${network.name}.json`);
  fs.writeFileSync(file, JSON.stringify(deployment, null, 2) + "\n");
  console.log(`Wrote     ${path.relative(process.cwd(), file)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
