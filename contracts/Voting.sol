// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

// This line imports the Verifier.sol file
import "./Verifier.sol";

/*
 * @title Voting
 * @dev This contract manages the ZK-Vote application.
 */
contract Voting {
    // --- THIS LINE IS FIXED ---
    // We use the correct name from Verifier.sol
    Groth16Verifier public verifier;

    // The root of the Sparse Merkle Tree (SMT) of valid voters.
    uint256 public merkleRoot;

    // A list of all nullifiers that have been used.
    mapping(uint256 => bool) public usedNullifiers;

    // The vote tally
    mapping(uint256 => uint256) public voteCounts; // 0 => Candidate A, 1 => B

    // Event emitted when a vote is successfully cast
    event VoteCast(uint256 indexed vote, uint256 nullifier);

    /**
     * @dev Constructor
     * @param _verifierAddress The address of the deployed Verifier contract
     * @param _merkleRoot The initial merkleRoot of the voter list
     */
    constructor(address _verifierAddress, uint256 _merkleRoot) {
        // --- THIS LINE IS FIXED ---
        // We use the correct name from Verifier.sol
        verifier = Groth16Verifier(_verifierAddress);
        merkleRoot = _merkleRoot;
    }

    /**
     * @dev Casts a vote using a ZK-SNARK proof
     * @param a The ZK proof point 'a'
     * @param b The ZK proof point 'b'
     * @param c The ZK proof point 'c'
     * @param publicSignals The public signals [merkleRoot, nullifierHash, vote]
     */
    function castVote(
        uint256[2] memory a,
        uint256[2][2] memory b,
        uint256[2] memory c,
        uint256[3] memory publicSignals
    ) public {
        // --- 1. Check against public application state ---
        require(publicSignals[0] == merkleRoot, "Voting: Invalid Merkle Root");

        uint256 nullifierHash = publicSignals[1];
        require(
            !usedNullifiers[nullifierHash],
            "Voting: Vote already cast"
        );

        uint256 vote = publicSignals[2];
        require(vote == 0 || vote == 1, "Voting: Invalid vote option");

        // --- 2. Verify the ZK-Proof ---
        require(
            verifier.verifyProof(a, b, c, publicSignals),
            "Voting: Invalid ZK proof"
        );

        // --- 3. If all checks pass, update state ---
        usedNullifiers[nullifierHash] = true;
        voteCounts[vote]++;

        emit VoteCast(vote, nullifierHash);
    }
}
