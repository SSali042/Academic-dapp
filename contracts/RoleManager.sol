// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title RoleManager
 * @notice Manages on-chain roles (ADMIN, PROFESSOR, STUDENT) and group membership.
 *         Each wallet address is mapped to a role and a group (e.g. MF1, MF2).
 */
contract RoleManager is AccessControl {
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");
    bytes32 public constant STUDENT_ROLE   = keccak256("STUDENT_ROLE");

    /// @notice Maps a wallet to its group identifier (e.g. "MF1", "MF2", "ALL")
    mapping(address => string) private _groups;

    event RoleAssigned(address indexed account, bytes32 indexed role);
    event GroupAssigned(address indexed account, string group);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    // ──────────────────────────────────────────────────────────────
    //  Role management
    // ──────────────────────────────────────────────────────────────

    /// @notice Grant PROFESSOR_ROLE to an address. Admin only.
    function assignProfessor(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(PROFESSOR_ROLE, account);
        emit RoleAssigned(account, PROFESSOR_ROLE);
    }

    /// @notice Grant STUDENT_ROLE to an address. Admin only.
    function assignStudent(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(STUDENT_ROLE, account);
        emit RoleAssigned(account, STUDENT_ROLE);
    }

    /// @notice Revoke any role from an address. Admin only.
    function revokeUserRole(address account, bytes32 role) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _revokeRole(role, account);
    }

    // ──────────────────────────────────────────────────────────────
    //  Group management
    // ──────────────────────────────────────────────────────────────

    /// @notice Assign a group to an account. Admin only.
    function assignGroup(address account, string calldata group) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _groups[account] = group;
        emit GroupAssigned(account, group);
    }

    // ──────────────────────────────────────────────────────────────
    //  Read functions
    // ──────────────────────────────────────────────────────────────

    function getGroup(address account) external view returns (string memory) {
        return _groups[account];
    }

    function isProfessor(address account) external view returns (bool) {
        return hasRole(PROFESSOR_ROLE, account);
    }

    function isStudent(address account) external view returns (bool) {
        return hasRole(STUDENT_ROLE, account);
    }

    function isAdmin(address account) external view returns (bool) {
        return hasRole(DEFAULT_ADMIN_ROLE, account);
    }
}
