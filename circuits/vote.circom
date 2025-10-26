pragma circom 2.0.0;

// Use MerkleTreeChecker from circomlib
include "circomlib/circuits/merkle.circom"; // Assuming this path is correct now
include "circomlib/circuits/poseidon.circom";

template Vote (levels) {
    // --- Private Inputs ---
    signal input privateKey;
    signal input merklePath[levels]; // Siblings
    signal input pathIndices[levels]; // Path (0s/1s) - We will calculate this

    // --- Public Inputs ---
    signal input merkleRoot;
    signal input nullifierHash;
    signal input vote;

    // --- Logic ---
    // 1. Derive publicKey (leaf)
    component keyHash = Poseidon(1);
    keyHash.inputs[0] <== privateKey;
    signal publicKey <== keyHash.out;

    // 2. Derive nullifier
    component nullifier = Poseidon(1);
    nullifier.inputs[0] <== privateKey;
    nullifier.out === nullifierHash;

    // 3. Verify Merkle Proof
    component merkleProof = MerkleTreeChecker(levels);
    merkleProof.leaf <== publicKey;
    merkleProof.root <== merkleRoot;
    for (var i = 0; i < levels; i++) {
        merkleProof.siblings[i] <== merklePath[i];
        merkleProof.pathIndices[i] <== pathIndices[i]; // Use calculated indices
    }
    // Implicit check: calculated root must equal merkleProof.root

    // 4. Check vote is binary
    vote * (vote - 1) === 0;
}

component main { public [merkleRoot, nullifierHash, vote] } = Vote(16);

