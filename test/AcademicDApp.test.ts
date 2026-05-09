import { expect } from "chai";
import hre from "hardhat";
import { keccak256, toHex, parseAbi, zeroHash } from "viem";

/**
 * Test suite for the four AcademicDApp smart contracts.
 * Uses Hardhat's viem helpers (hre.viem) as per Module 11 patterns.
 *
 * Scenarios covered:
 *  - RoleManager: role assignment, group management
 *  - AnnouncementLog: publish as professor ✅, publish as student ❌, verify ✅/❌
 *  - DocumentRegistry: register ✅, duplicate ❌, verify correct/tampered hash
 *  - AcknowledgmentLog: acknowledge ✅, double-ack ❌, wrong role ❌
 */
describe("AcademicDApp Contracts", function () {
  // ─────────────────────────────────────────────
  //  Shared fixtures
  // ─────────────────────────────────────────────
  async function deployAll() {
    const [admin, professor, student1, student2, stranger] =
      await hre.viem.getWalletClients();

    const roleManager = await hre.viem.deployContract("RoleManager", [
      admin.account.address,
    ]);

    const announcementLog = await hre.viem.deployContract("AnnouncementLog", [
      admin.account.address,
      professor.account.address,
    ]);

    const documentRegistry = await hre.viem.deployContract("DocumentRegistry", [
      admin.account.address,
      professor.account.address,
    ]);

    const acknowledgmentLog = await hre.viem.deployContract("AcknowledgmentLog", [
      admin.account.address,
    ]);

    // Grant student roles
    await acknowledgmentLog.write.grantStudentRole([student1.account.address], {
      account: admin.account,
    });
    await acknowledgmentLog.write.grantStudentRole([student2.account.address], {
      account: admin.account,
    });

    return {
      roleManager,
      announcementLog,
      documentRegistry,
      acknowledgmentLog,
      admin,
      professor,
      student1,
      student2,
      stranger,
    };
  }

  // ─────────────────────────────────────────────
  //  RoleManager
  // ─────────────────────────────────────────────
  describe("RoleManager", function () {
    it("admin can assign professor role", async function () {
      const { roleManager, admin, professor } = await deployAll();
      await roleManager.write.assignProfessor([professor.account.address], {
        account: admin.account,
      });
      expect(
        await roleManager.read.isProfessor([professor.account.address])
      ).to.be.true;
    });

    it("non-admin cannot assign roles", async function () {
      const { roleManager, student1, professor } = await deployAll();
      await expect(
        roleManager.write.assignProfessor([professor.account.address], {
          account: student1.account,
        })
      ).to.be.rejected;
    });

    it("admin can assign and retrieve a group", async function () {
      const { roleManager, admin, student1 } = await deployAll();
      await roleManager.write.assignGroup([student1.account.address, "MF1"], {
        account: admin.account,
      });
      const group = await roleManager.read.getGroup([student1.account.address]);
      expect(group).to.equal("MF1");
    });

    it("default group is empty string", async function () {
      const { roleManager, stranger } = await deployAll();
      const group = await roleManager.read.getGroup([stranger.account.address]);
      expect(group).to.equal("");
    });
  });

  // ─────────────────────────────────────────────
  //  AnnouncementLog
  // ─────────────────────────────────────────────
  describe("AnnouncementLog", function () {
    const content = "Exam on Friday at 10am — bring ID";
    const contentHash = keccak256(toHex(content));
    const tamperedHash = keccak256(toHex("Exam cancelled"));

    it("professor can publish an announcement ✅", async function () {
      const { announcementLog, professor } = await deployAll();
      await announcementLog.write.publish(
        [contentHash, "exam", "ALL", "Friday Exam"],
        { account: professor.account }
      );
      const total = await announcementLog.read.totalAnnouncements();
      expect(total).to.equal(1n);
    });

    it("student cannot publish an announcement ❌", async function () {
      const { announcementLog, student1 } = await deployAll();
      await expect(
        announcementLog.write.publish(
          [contentHash, "exam", "ALL", "Fake announcement"],
          { account: student1.account }
        )
      ).to.be.rejected;
    });

    it("stranger cannot publish an announcement ❌", async function () {
      const { announcementLog, stranger } = await deployAll();
      await expect(
        announcementLog.write.publish(
          [contentHash, "exam", "ALL", "Fake"],
          { account: stranger.account }
        )
      ).to.be.rejected;
    });

    it("verify returns true for correct hash ✅", async function () {
      const { announcementLog, professor } = await deployAll();
      await announcementLog.write.publish(
        [contentHash, "exam", "MF1", "Friday Exam"],
        { account: professor.account }
      );
      const isValid = await announcementLog.read.verify([1n, contentHash]);
      expect(isValid).to.be.true;
    });

    it("verify returns false for tampered hash ❌", async function () {
      const { announcementLog, professor } = await deployAll();
      await announcementLog.write.publish(
        [contentHash, "exam", "MF1", "Friday Exam"],
        { account: professor.account }
      );
      const isValid = await announcementLog.read.verify([1n, tamperedHash]);
      expect(isValid).to.be.false;
    });

    it("getAnnouncement returns correct metadata", async function () {
      const { announcementLog, professor } = await deployAll();
      await announcementLog.write.publish(
        [contentHash, "homework", "MF2", "HW3"],
        { account: professor.account }
      );
      const ann = await announcementLog.read.getAnnouncement([1n]);
      expect(ann.category).to.equal("homework");
      expect(ann.targetGroup).to.equal("MF2");
      expect(ann.publisher).to.equal(professor.account.address);
    });
  });

  // ─────────────────────────────────────────────
  //  DocumentRegistry
  // ─────────────────────────────────────────────
  describe("DocumentRegistry", function () {
    const pdfContent = "PDF binary content simulation";
    // Simulate SHA-256 as bytes32 (in practice, computed off-chain with crypto module)
    const fileHash = keccak256(toHex(pdfContent)) as `0x${string}`;
    const tamperedHash = keccak256(toHex("modified pdf")) as `0x${string}`;

    it("professor can register a document ✅", async function () {
      const { documentRegistry, professor } = await deployAll();
      await documentRegistry.write.register(
        [fileHash, "homework3.pdf", "ALL"],
        { account: professor.account }
      );
      const total = await documentRegistry.read.totalDocuments();
      expect(total).to.equal(1n);
    });

    it("student cannot register a document ❌", async function () {
      const { documentRegistry, student1 } = await deployAll();
      await expect(
        documentRegistry.write.register(
          [fileHash, "fake.pdf", "ALL"],
          { account: student1.account }
        )
      ).to.be.rejected;
    });

    it("duplicate hash registration is rejected ❌", async function () {
      const { documentRegistry, professor } = await deployAll();
      await documentRegistry.write.register(
        [fileHash, "homework3.pdf", "ALL"],
        { account: professor.account }
      );
      await expect(
        documentRegistry.write.register(
          [fileHash, "copy.pdf", "ALL"],
          { account: professor.account }
        )
      ).to.be.rejected;
    });

    it("verifyDocument returns true for registered hash ✅", async function () {
      const { documentRegistry, professor } = await deployAll();
      await documentRegistry.write.register(
        [fileHash, "hw3.pdf", "MF1"],
        { account: professor.account }
      );
      const [isValid] = await documentRegistry.read.verifyDocument([fileHash]);
      expect(isValid).to.be.true;
    });

    it("verifyDocument returns false for unregistered/tampered hash ❌", async function () {
      const { documentRegistry, professor } = await deployAll();
      await documentRegistry.write.register(
        [fileHash, "hw3.pdf", "MF1"],
        { account: professor.account }
      );
      const [isValid] = await documentRegistry.read.verifyDocument([tamperedHash]);
      expect(isValid).to.be.false;
    });
  });

  // ─────────────────────────────────────────────
  //  AcknowledgmentLog
  // ─────────────────────────────────────────────
  describe("AcknowledgmentLog", function () {
    it("student can acknowledge an announcement ✅", async function () {
      const { acknowledgmentLog, student1 } = await deployAll();
      await acknowledgmentLog.write.acknowledge([1n], {
        account: student1.account,
      });
      const acked = await acknowledgmentLog.read.hasAcknowledged([
        1n,
        student1.account.address,
      ]);
      expect(acked).to.be.true;
    });

    it("stranger without STUDENT_ROLE cannot acknowledge ❌", async function () {
      const { acknowledgmentLog, stranger } = await deployAll();
      await expect(
        acknowledgmentLog.write.acknowledge([1n], { account: stranger.account })
      ).to.be.rejected;
    });

    it("student cannot acknowledge the same announcement twice ❌", async function () {
      const { acknowledgmentLog, student1 } = await deployAll();
      await acknowledgmentLog.write.acknowledge([1n], {
        account: student1.account,
      });
      await expect(
        acknowledgmentLog.write.acknowledge([1n], { account: student1.account })
      ).to.be.rejected;
    });

    it("multiple students can independently acknowledge ✅", async function () {
      const { acknowledgmentLog, student1, student2 } = await deployAll();
      await acknowledgmentLog.write.acknowledge([1n], {
        account: student1.account,
      });
      await acknowledgmentLog.write.acknowledge([1n], {
        account: student2.account,
      });
      const count = await acknowledgmentLog.read.getAcknowledgmentCount([1n]);
      expect(count).to.equal(2n);
    });

    it("getAcknowledgers returns correct student list ✅", async function () {
      const { acknowledgmentLog, student1, student2 } = await deployAll();
      await acknowledgmentLog.write.acknowledge([2n], {
        account: student1.account,
      });
      const list = await acknowledgmentLog.read.getAcknowledgers([2n]);
      expect(list).to.include(student1.account.address);
      expect(list).to.not.include(student2.account.address);
    });

    it("acknowledgment timestamp is recorded and non-zero ✅", async function () {
      const { acknowledgmentLog, student1 } = await deployAll();
      await acknowledgmentLog.write.acknowledge([3n], {
        account: student1.account,
      });
      const ts = await acknowledgmentLog.read.getAcknowledgmentTime([
        3n,
        student1.account.address,
      ]);
      expect(ts).to.be.greaterThan(0n);
    });
  });
});
