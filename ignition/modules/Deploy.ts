import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploy all four contracts in dependency order:
 * 1. RoleManager       (master registry)
 * 2. AnnouncementLog   (needs admin + professor)
 * 3. DocumentRegistry  (needs admin + professor)
 * 4. AcknowledgmentLog (needs admin)
 *
 * Deployer account automatically becomes ADMIN.
 * A second account (index 1) is granted PROFESSOR_ROLE.
 */
const AcademicDAppModule = buildModule("AcademicDAppModule", (m) => {
  const admin     = m.getAccount(0);
  const professor = m.getAccount(1);

  const roleManager = m.contract("RoleManager", [admin]);

  const announcementLog = m.contract("AnnouncementLog", [admin, professor]);

  const documentRegistry = m.contract("DocumentRegistry", [admin, professor]);

  const acknowledgmentLog = m.contract("AcknowledgmentLog", [admin]);

  // Grant student role to accounts 2–4 for demo purposes
  m.call(acknowledgmentLog, "grantStudentRole", [m.getAccount(2)]);
  m.call(acknowledgmentLog, "grantStudentRole", [m.getAccount(3)]);

  return { roleManager, announcementLog, documentRegistry, acknowledgmentLog };
});

export default AcademicDAppModule;
