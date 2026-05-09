// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AnnouncementLog
 * @notice Records critical academic announcements on-chain with content hash,
 *         category, target group, timestamp, and publisher address.
 *         Implements the immutability and non-repudiation requirements.
 */
contract AnnouncementLog is AccessControl {
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");

    struct Announcement {
        uint256 id;
        bytes32 contentHash;   // keccak256 of the announcement content
        string  category;      // "exam", "homework", "schedule", "general"
        string  targetGroup;   // "ALL", "MF1", "MF2", ...
        string  title;
        uint256 timestamp;
        address publisher;
        bool    exists;
    }

    uint256 private _counter;
    mapping(uint256 => Announcement) private _announcements;

    event AnnouncementPublished(
        uint256 indexed id,
        bytes32 indexed contentHash,
        string  indexed category,
        string  targetGroup,
        address publisher,
        uint256 timestamp
    );

    constructor(address admin, address professor) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PROFESSOR_ROLE, professor);
    }

    // ──────────────────────────────────────────────────────────────
    //  Write
    // ──────────────────────────────────────────────────────────────

    /**
     * @notice Publish a new announcement. Only PROFESSOR_ROLE accounts.
     * @param contentHash  keccak256 hash of the full announcement text (computed off-chain)
     * @param category     Category label
     * @param targetGroup  Target student group, or "ALL"
     * @param title        Short human-readable title
     * @return id          The on-chain identifier of the new announcement
     */
    function publish(
        bytes32 contentHash,
        string calldata category,
        string calldata targetGroup,
        string calldata title
    ) external onlyRole(PROFESSOR_ROLE) returns (uint256 id) {
        _counter++;
        id = _counter;

        _announcements[id] = Announcement({
            id:          id,
            contentHash: contentHash,
            category:    category,
            targetGroup: targetGroup,
            title:       title,
            timestamp:   block.timestamp,
            publisher:   msg.sender,
            exists:      true
        });

        emit AnnouncementPublished(id, contentHash, category, targetGroup, msg.sender, block.timestamp);
    }

    // ──────────────────────────────────────────────────────────────
    //  Read
    // ──────────────────────────────────────────────────────────────

    /**
     * @notice Verify that a given content hash matches the on-chain record.
     * @return isValid  True if hashes match and the announcement exists
     */
    function verify(uint256 id, bytes32 contentHash) external view returns (bool isValid) {
        Announcement storage a = _announcements[id];
        return a.exists && a.contentHash == contentHash;
    }

    function getAnnouncement(uint256 id) external view returns (Announcement memory) {
        require(_announcements[id].exists, "AnnouncementLog: not found");
        return _announcements[id];
    }

    function totalAnnouncements() external view returns (uint256) {
        return _counter;
    }

    // ──────────────────────────────────────────────────────────────
    //  Role helpers (delegation from RoleManager possible)
    // ──────────────────────────────────────────────────────────────

    function grantProfessorRole(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(PROFESSOR_ROLE, account);
    }
}
