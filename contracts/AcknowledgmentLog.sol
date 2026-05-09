// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AcknowledgmentLog
 * @notice Records student acknowledgments of announcements on-chain.
 *         A signed transaction creates cryptographic, timestamped, non-repudiable proof
 *         that a student was informed — solving the "I didn't know" problem permanently.
 */
contract AcknowledgmentLog is AccessControl {
    bytes32 public constant STUDENT_ROLE   = keccak256("STUDENT_ROLE");
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");

    struct Acknowledgment {
        uint256 announcementId;
        address student;
        uint256 timestamp;
    }

    /// announcementId => student => timestamp (0 = not acknowledged)
    mapping(uint256 => mapping(address => uint256)) private _acks;
    /// announcementId => list of students who acknowledged
    mapping(uint256 => address[]) private _ackList;

    event Acknowledged(
        uint256 indexed announcementId,
        address indexed student,
        uint256 timestamp
    );

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    // ──────────────────────────────────────────────────────────────
    //  Write
    // ──────────────────────────────────────────────────────────────

    /**
     * @notice Student acknowledges having read an announcement.
     *         The signed transaction IS the cryptographic proof. STUDENT_ROLE required.
     * @param announcementId  The on-chain ID of the announcement
     */
    function acknowledge(uint256 announcementId) external onlyRole(STUDENT_ROLE) {
        require(announcementId > 0, "AcknowledgmentLog: invalid id");
        require(_acks[announcementId][msg.sender] == 0, "AcknowledgmentLog: already acknowledged");

        _acks[announcementId][msg.sender] = block.timestamp;
        _ackList[announcementId].push(msg.sender);

        emit Acknowledged(announcementId, msg.sender, block.timestamp);
    }

    // ──────────────────────────────────────────────────────────────
    //  Read
    // ──────────────────────────────────────────────────────────────

    function hasAcknowledged(uint256 announcementId, address student) external view returns (bool) {
        return _acks[announcementId][student] > 0;
    }

    function getAcknowledgmentTime(uint256 announcementId, address student) external view returns (uint256) {
        return _acks[announcementId][student];
    }

    function getAcknowledgers(uint256 announcementId) external view returns (address[] memory) {
        return _ackList[announcementId];
    }

    function getAcknowledgmentCount(uint256 announcementId) external view returns (uint256) {
        return _ackList[announcementId].length;
    }

    // ──────────────────────────────────────────────────────────────
    //  Role helpers
    // ──────────────────────────────────────────────────────────────

    function grantStudentRole(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(STUDENT_ROLE, account);
    }

    function grantProfessorRole(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(PROFESSOR_ROLE, account);
    }
}
