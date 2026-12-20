// Writes abi/ProofReceiptRegistry.json (ABI only) from the Hardhat artifact.
// Run through `npm run export-abi`, which compiles first.

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const artifactPath = path.join(
  root,
  "artifacts",
  "contracts",
  "ProofReceiptRegistry.sol",
  "ProofReceiptRegistry.json"
);

if (!fs.existsSync(artifactPath)) {
  console.error("Artifact not found. Run `npx hardhat compile` first.");
  process.exit(1);
}

const { abi } = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
const outDir = path.join(root, "abi");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "ProofReceiptRegistry.json");
fs.writeFileSync(outFile, JSON.stringify(abi, null, 2) + "\n");
console.log(`Wrote ${path.relative(root, outFile)} (${abi.length} entries)`);
