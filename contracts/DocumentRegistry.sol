// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title DocumentRegistry
 * @notice Stores SHA-256 hashes of uploaded academic documents on-chain.
 *         Anyone can verify document integrity by recomputing the hash and comparing.
 *         Applies the hash-pointer concept from Module 2.
 */
contract DocumentRegistry is AccessControl {
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");

    struct Document {
        uint256 id;
        bytes32 fileHash;      // SHA-256 hash of the document (bytes32)
        string  fileName;
        string  targetGroup;
        uint256 timestamp;
        address registrar;
        bool    exists;
    }

    uint256 private _counter;
    mapping(uint256 => Document) private _documents;
    /// @dev Quick lookup: hash → document id (0 means not found)
    mapping(bytes32 => uint256) private _hashIndex;

    event DocumentRegistered(
        uint256 indexed id,
        bytes32 indexed fileHash,
        string  fileName,
        string  targetGroup,
        address registrar,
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
     * @notice Register a document hash on-chain. PROFESSOR_ROLE only.
     * @param fileHash     SHA-256 hash of the document (32 bytes)
     * @param fileName     Original file name
     * @param targetGroup  Target student group, or "ALL"
     */
    function register(
        bytes32 fileHash,
        string calldata fileName,
        string calldata targetGroup
    ) external onlyRole(PROFESSOR_ROLE) returns (uint256 id) {
        require(_hashIndex[fileHash] == 0, "DocumentRegistry: hash already registered");

        _counter++;
        id = _counter;

        _documents[id] = Document({
            id:          id,
            fileHash:    fileHash,
            fileName:    fileName,
            targetGroup: targetGroup,
            timestamp:   block.timestamp,
            registrar:   msg.sender,
            exists:      true
        });
        _hashIndex[fileHash] = id;

        emit DocumentRegistered(id, fileHash, fileName, targetGroup, msg.sender, block.timestamp);
    }

    // ──────────────────────────────────────────────────────────────
    //  Read
    // ──────────────────────────────────────────────────────────────

    /**
     * @notice Verify a document by its hash. Returns true if registered and unmodified.
     */
    function verifyDocument(bytes32 fileHash) external view returns (bool isValid, uint256 id) {
        id = _hashIndex[fileHash];
        isValid = id != 0;
    }

    function getDocument(uint256 id) external view returns (Document memory) {
        require(_documents[id].exists, "DocumentRegistry: not found");
        return _documents[id];
    }

    function totalDocuments() external view returns (uint256) {
        return _counter;
    }

    function grantProfessorRole(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(PROFESSOR_ROLE, account);
    }
}
