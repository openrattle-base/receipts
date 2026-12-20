const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const fs = require("node:fs");
const path = require("node:path");

const h = (s) => ethers.keccak256(ethers.toUtf8Bytes(s));

describe("ProofReceiptRegistry", function () {
  async function deployFixture() {
    const [alice, bob] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("ProofReceiptRegistry");
    const registry = await factory.deploy();
    await registry.waitForDeployment();
    return { registry, alice, bob };
  }

  const RECEIPT_A = h("receipt-a");
  const RECEIPT_B = h("receipt-b");
  const RECEIPT_C = h("receipt-c");
  const SOURCE_1 = h("source-1");
  const SOURCE_2 = h("source-2");
  const URI = "ipfs://bafy-example/receipt.json";

  describe("initial state", function () {
    it("exposes MAX_LEVEL = 2", async function () {
      const { registry } = await loadFixture(deployFixture);
      expect(await registry.MAX_LEVEL()).to.equal(2n);
    });

    it("starts empty", async function () {
      const { registry } = await loadFixture(deployFixture);
      expect(await registry.totalReceipts()).to.equal(0n);
      expect(await registry.exists(RECEIPT_A)).to.equal(false);
      expect(await registry.receiptsOf(SOURCE_1)).to.deep.equal([]);
    });

    it("getReceipt returns an all-zero struct for an unknown hash", async function () {
      const { registry } = await loadFixture(deployFixture);
      const r = await registry.getReceipt(RECEIPT_A);
      expect(r.submitter).to.equal(ethers.ZeroAddress);
      expect(r.timestamp).to.equal(0n);
      expect(r.level).to.equal(0n);
      expect(r.passed).to.equal(false);
      expect(r.sourceHash).to.equal(ethers.ZeroHash);
    });
  });

  describe("record", function () {
    it("stores the receipt with submitter, timestamp, level, verdict and source", async function () {
      const { registry, alice } = await loadFixture(deployFixture);
      const ts = (await time.latest()) + 100;
      await time.setNextBlockTimestamp(ts);
      await registry.connect(alice).record(RECEIPT_A, SOURCE_1, 1, true, URI);

      const r = await registry.getReceipt(RECEIPT_A);
      expect(r.submitter).to.equal(alice.address);
      expect(r.timestamp).to.equal(BigInt(ts));
      expect(r.level).to.equal(1n);
      expect(r.passed).to.equal(true);
      expect(r.sourceHash).to.equal(SOURCE_1);
    });

    it("emits ReceiptRecorded with every argument", async function () {
      const { registry, alice } = await loadFixture(deployFixture);
      await expect(registry.connect(alice).record(RECEIPT_A, SOURCE_1, 2, true, URI))
        .to.emit(registry, "ReceiptRecorded")
        .withArgs(RECEIPT_A, SOURCE_1, alice.address, 2, true, URI);
    });

    it("indexes receiptHash, sourceHash and submitter as log topics", async function () {
      const { registry, bob } = await loadFixture(deployFixture);
      const tx = await registry.connect(bob).record(RECEIPT_A, SOURCE_1, 0, false, URI);
      const receipt = await tx.wait();

      expect(receipt.logs).to.have.lengthOf(1);
      const log = receipt.logs[0];
      expect(log.address).to.equal(await registry.getAddress());
      expect(log.topics).to.have.lengthOf(4);
      expect(log.topics[0]).to.equal(
        ethers.id("ReceiptRecorded(bytes32,bytes32,address,uint8,bool,string)")
      );
      expect(log.topics[1]).to.equal(RECEIPT_A);
      expect(log.topics[2]).to.equal(SOURCE_1);
      expect(log.topics[3]).to.equal(ethers.zeroPadValue(bob.address, 32));

      const found = await registry.queryFilter(
        registry.filters.ReceiptRecorded(null, SOURCE_1, bob.address)
      );
      expect(found).to.have.lengthOf(1);
      expect(found[0].args.uri).to.equal(URI);
    });

    it("records a failed verdict (passed = false)", async function () {
      const { registry, alice } = await loadFixture(deployFixture);
      await expect(registry.record(RECEIPT_A, SOURCE_1, 0, false, URI))
        .to.emit(registry, "ReceiptRecorded")
        .withArgs(RECEIPT_A, SOURCE_1, alice.address, 0, false, URI);
      const r = await registry.getReceipt(RECEIPT_A);
      expect(r.passed).to.equal(false);
      expect(await registry.exists(RECEIPT_A)).to.equal(true);
    });

    it("accepts an empty uri", async function () {
      const { registry, alice } = await loadFixture(deployFixture);
      await expect(registry.record(RECEIPT_A, SOURCE_1, 0, true, ""))
        .to.emit(registry, "ReceiptRecorded")
        .withArgs(RECEIPT_A, SOURCE_1, alice.address, 0, true, "");
    });

    it("accepts every level from 0 to MAX_LEVEL", async function () {
      const { registry } = await loadFixture(deployFixture);
      const max = Number(await registry.MAX_LEVEL());
      for (let level = 0; level <= max; level++) {
        const hash = h(`level-${level}`);
        await registry.record(hash, SOURCE_1, level, true, URI);
        expect((await registry.getReceipt(hash)).level).to.equal(BigInt(level));
      }
      expect(await registry.totalReceipts()).to.equal(BigInt(max + 1));
    });

    it("is permissionless: any account can record", async function () {
      const { registry, alice, bob } = await loadFixture(deployFixture);
      await registry.connect(alice).record(RECEIPT_A, SOURCE_1, 0, true, URI);
      await registry.connect(bob).record(RECEIPT_B, SOURCE_1, 1, false, URI);
      expect((await registry.getReceipt(RECEIPT_A)).submitter).to.equal(alice.address);
      expect((await registry.getReceipt(RECEIPT_B)).submitter).to.equal(bob.address);
    });

    it("is not payable", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.record(RECEIPT_A, SOURCE_1, 0, true, URI, { value: 1n })).to.be
        .rejected;
      expect(await registry.exists(RECEIPT_A)).to.equal(false);
    });
  });

  describe("record reverts", function () {
    it("ZeroHash when receiptHash is zero", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(
        registry.record(ethers.ZeroHash, SOURCE_1, 0, true, URI)
      ).to.be.revertedWithCustomError(registry, "ZeroHash");
    });

    it("ZeroHash when sourceHash is zero", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(
        registry.record(RECEIPT_A, ethers.ZeroHash, 0, true, URI)
      ).to.be.revertedWithCustomError(registry, "ZeroHash");
    });

    it("ZeroHash when both hashes are zero", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(
        registry.record(ethers.ZeroHash, ethers.ZeroHash, 0, true, URI)
      ).to.be.revertedWithCustomError(registry, "ZeroHash");
    });

    it("InvalidLevel when level is MAX_LEVEL + 1", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.record(RECEIPT_A, SOURCE_1, 3, true, URI))
        .to.be.revertedWithCustomError(registry, "InvalidLevel")
        .withArgs(3);
    });

    it("InvalidLevel when level is 255", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.record(RECEIPT_A, SOURCE_1, 255, true, URI))
        .to.be.revertedWithCustomError(registry, "InvalidLevel")
        .withArgs(255);
    });

    it("AlreadyRecorded on an exact duplicate", async function () {
      const { registry } = await loadFixture(deployFixture);
      await registry.record(RECEIPT_A, SOURCE_1, 1, true, URI);
      await expect(registry.record(RECEIPT_A, SOURCE_1, 1, true, URI))
        .to.be.revertedWithCustomError(registry, "AlreadyRecorded")
        .withArgs(RECEIPT_A);
    });

    it("AlreadyRecorded when another account reuses the hash with different data", async function () {
      const { registry, alice, bob } = await loadFixture(deployFixture);
      await registry.connect(alice).record(RECEIPT_A, SOURCE_1, 1, true, URI);
      await expect(registry.connect(bob).record(RECEIPT_A, SOURCE_2, 2, false, "other"))
        .to.be.revertedWithCustomError(registry, "AlreadyRecorded")
        .withArgs(RECEIPT_A);
    });

    it("a reverted record leaves state untouched", async function () {
      const { registry, alice, bob } = await loadFixture(deployFixture);
      await registry.connect(alice).record(RECEIPT_A, SOURCE_1, 1, true, URI);
      const before = await registry.getReceipt(RECEIPT_A);

      await expect(registry.connect(bob).record(RECEIPT_A, SOURCE_2, 2, false, "other")).to.be
        .reverted;
      await expect(registry.record(RECEIPT_B, SOURCE_1, 3, true, URI)).to.be.reverted;
      await expect(registry.record(RECEIPT_B, ethers.ZeroHash, 0, true, URI)).to.be.reverted;

      const after = await registry.getReceipt(RECEIPT_A);
      expect(after.submitter).to.equal(before.submitter);
      expect(after.timestamp).to.equal(before.timestamp);
      expect(after.level).to.equal(before.level);
      expect(after.passed).to.equal(before.passed);
      expect(after.sourceHash).to.equal(before.sourceHash);
      expect(await registry.totalReceipts()).to.equal(1n);
      expect(await registry.exists(RECEIPT_B)).to.equal(false);
      expect(await registry.receiptsOf(SOURCE_1)).to.deep.equal([RECEIPT_A]);
      expect(await registry.receiptsOf(SOURCE_2)).to.deep.equal([]);
    });
  });

  describe("views", function () {
    it("exists flips to true only for the recorded hash", async function () {
      const { registry } = await loadFixture(deployFixture);
      await registry.record(RECEIPT_A, SOURCE_1, 0, true, URI);
      expect(await registry.exists(RECEIPT_A)).to.equal(true);
      expect(await registry.exists(RECEIPT_B)).to.equal(false);
      // The source hash is not a receipt hash.
      expect(await registry.exists(SOURCE_1)).to.equal(false);
    });

    it("totalReceipts counts every successful record", async function () {
      const { registry } = await loadFixture(deployFixture);
      await registry.record(RECEIPT_A, SOURCE_1, 0, true, URI);
      expect(await registry.totalReceipts()).to.equal(1n);
      await registry.record(RECEIPT_B, SOURCE_1, 1, false, URI);
      expect(await registry.totalReceipts()).to.equal(2n);
      await registry.record(RECEIPT_C, SOURCE_2, 2, true, URI);
      expect(await registry.totalReceipts()).to.equal(3n);
    });

    it("receiptsOf groups receipt hashes by source, in recording order", async function () {
      const { registry, alice, bob } = await loadFixture(deployFixture);
      await registry.connect(alice).record(RECEIPT_B, SOURCE_1, 0, true, URI);
      await registry.connect(bob).record(RECEIPT_C, SOURCE_2, 2, true, URI);
      await registry.connect(bob).record(RECEIPT_A, SOURCE_1, 1, false, URI);

      expect(await registry.receiptsOf(SOURCE_1)).to.deep.equal([RECEIPT_B, RECEIPT_A]);
      expect(await registry.receiptsOf(SOURCE_2)).to.deep.equal([RECEIPT_C]);
      expect(await registry.receiptsOf(h("unknown-source"))).to.deep.equal([]);
    });

    it("getReceipt keeps each receipt separate", async function () {
      const { registry, alice, bob } = await loadFixture(deployFixture);
      await registry.connect(alice).record(RECEIPT_A, SOURCE_1, 0, true, URI);
      await registry.connect(bob).record(RECEIPT_B, SOURCE_2, 2, false, URI);

      const a = await registry.getReceipt(RECEIPT_A);
      const b = await registry.getReceipt(RECEIPT_B);
      expect([a.submitter, a.level, a.passed, a.sourceHash]).to.deep.equal([
        alice.address,
        0n,
        true,
        SOURCE_1,
      ]);
      expect([b.submitter, b.level, b.passed, b.sourceHash]).to.deep.equal([
        bob.address,
        2n,
        false,
        SOURCE_2,
      ]);
      expect(b.timestamp).to.be.greaterThan(a.timestamp);
    });
  });

  describe("committed ABI", function () {
    it("abi/ProofReceiptRegistry.json matches the compiled contract", async function () {
      const committed = JSON.parse(
        fs.readFileSync(path.join(__dirname, "..", "abi", "ProofReceiptRegistry.json"), "utf8")
      );
      const artifact = await hre.artifacts.readArtifact("ProofReceiptRegistry");
      expect(committed).to.deep.equal(artifact.abi);
    });

    it("exposes exactly the documented interface", async function () {
      const { registry } = await loadFixture(deployFixture);
      const names = (type) =>
        registry.interface.fragments
          .filter((f) => f.type === type)
          .map((f) => f.format("sighash"))
          .sort();

      expect(names("function")).to.deep.equal(
        [
          "MAX_LEVEL()",
          "exists(bytes32)",
          "getReceipt(bytes32)",
          "receiptsOf(bytes32)",
          "record(bytes32,bytes32,uint8,bool,string)",
          "totalReceipts()",
        ].sort()
      );
      expect(names("event")).to.deep.equal([
        "ReceiptRecorded(bytes32,bytes32,address,uint8,bool,string)",
      ]);
      expect(names("error")).to.deep.equal(
        ["AlreadyRecorded(bytes32)", "InvalidLevel(uint8)", "ZeroHash()"].sort()
      );
      expect(names("constructor")).to.deep.equal([]);
    });
  });
});
