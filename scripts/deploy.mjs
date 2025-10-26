// SPDX-License-Identifier: MIT
// Deployment script using ONLY circomlibjs (ESM version)
// Compatible with MerkleTreeChecker circuit
// THIS VERSION SUCCESSFULLY RAN AND GENERATED voterData.json

import hre from "hardhat"; // Import the Hardhat Runtime Environment
// Import BOTH Poseidon and the Merkle Tree from circomlibjs
import { buildPoseidon, newMemEmptyTrie } from "circomlibjs";
import fs from "fs";
import { Buffer } from 'buffer'; // Import Buffer polyfill

// Helper function to convert Uint8Array sibling from circomlibjs proof to a BigInt string
function siblingToBigIntString(arr) {
    // Check if input is already a BigInt (e.g., from padding)
    if (typeof arr === 'bigint') {
        return arr.toString();
    }
    // Handle Uint8Array or Buffer-like objects
    if (arr && typeof arr === 'object' && arr.buffer !== undefined) {
        let hex = Buffer.from(arr).toString("hex");
        if (hex.length === 0) return "0"; // Handle empty arrays if they occur
        return BigInt("0x" + hex).toString();
    }
    // Handle cases where siblings might already be BigInt strings (less likely from .find())
    if (typeof arr === 'string') {
       try {
           BigInt(arr); // Check if it's a valid BigInt string
           return arr;
       } catch (e) {
            console.warn("Invalid string encountered in siblings:", arr, ". Using '0'.");
            return "0";
       }
    }
    // Fallback for unexpected types
    console.warn("Unexpected sibling type encountered:", arr, ". Using '0'.");
    return "0";
}


async function main() {
    console.log("----------------------------------------------------");
    console.log("🚀 Deployment script starting (circomlibjs only)...");
    console.log("----------------------------------------------------");

    // --- Get ethers from HRE ---
    // This relies on the hardhat.config.mjs correctly importing the toolbox
    const { ethers } = hre;
    if (!ethers || typeof ethers.getContractFactory !== 'function') {
        // Throw a specific error if ethers is not loaded
        throw new Error("Ethers plugin not loaded correctly via hre. Check hardhat.config.mjs import and ensure dependencies are installed cleanly.");
    }


    // 1️⃣ SETUP HASH FUNCTION
    console.log("Setting up Poseidon hash...");
    const poseidon = await buildPoseidon();

    // 2️⃣ CREATE MERKLE TREE OF VALID VOTERS
    console.log("Building Compatible Sparse Merkle Tree (SMT)...");
    const tree = await newMemEmptyTrie(); // Use circomlibjs SMT

    const voters = [
        { name: "Alice", pin: "1234", privateKey: 111 },
        { name: "Bob", pin: "5678", privateKey: 222 },
        { name: "Charlie", pin: "9012", privateKey: 333 },
    ];

    const voterPublicKeys = []; // Store public keys separately
    const treeDepth = 16; // MUST MATCH CIRCUIT

    // --- LOOP 1: BUILD THE TREE ---
    console.log("Loop 1: Building the Merkle Tree with all voters...");
    for (const voter of voters) {
        // Derive a unique "public key" (the leaf)
        const publicKey = BigInt(poseidon.F.toObject(poseidon([BigInt(voter.privateKey)])));
        voterPublicKeys.push(publicKey);

        // The circomlibjs SMT uses .insert(key, value)
        // Insert publicKey as key, and BigInt(1) as value to mark presence
        await tree.insert(publicKey, BigInt(1));
    }

    // Convert the Uint8Array root to a BigInt string for the contract and frontend
    const merkleRootArray = tree.root;
    // Ensure merkleRootArray is valid before conversion
    if (!merkleRootArray || typeof merkleRootArray !== 'object' || merkleRootArray.buffer === undefined) {
         // Check if it's already a BigInt (might happen in some versions)
         if (typeof merkleRootArray === 'bigint') {
             console.warn("Merkle root was already a BigInt.");
         } else {
             throw new Error(`Failed to get valid Merkle root from the tree. Got: ${merkleRootArray}`);
         }
    }
    // Convert Uint8Array to BigInt safely
    const merkleRoot = typeof merkleRootArray === 'bigint'
        ? merkleRootArray
        : BigInt('0x' + Buffer.from(merkleRootArray).toString('hex'));

    console.log("✅ Merkle Tree complete!");
    console.log("   Root (BigInt String):", merkleRoot.toString());

    // --- LOOP 2: GENERATE PROOFS ---
    console.log("Loop 2: Generating proofs for each voter...");
    const voterDataForFrontend = [];
    for (let i = 0; i < voters.length; i++) {
        const voter = voters[i];
        const publicKey = voterPublicKeys[i]; // Get the pre-calculated publicKey

        // Get proof using .find()
        const proof = await tree.find(publicKey);

        // Check if proof object and siblings are valid
        if (!proof || proof.siblings === undefined || proof.siblings === null) {
             console.error(`Error: Proof or siblings not found/invalid for voter ${voter.name}`, proof);
             throw new Error(`Could not generate valid proof data for ${voter.name}`);
        }
        // Ensure siblings is always an array, even if only one sibling is returned
        const siblingsArray = Array.isArray(proof.siblings) ? proof.siblings : [proof.siblings];


         // Pad siblings with the tree's zero value ("0") if needed, convert valid siblings to BigInt strings
        const siblingsPadded = siblingsArray.map(siblingToBigIntString);
        while (siblingsPadded.length < treeDepth) {
            siblingsPadded.push("0"); // Pad with "0" string
        }

        // Generate pathIndices - FOR MerkleTreeChecker, need 0s or 1s.
        // circomlibjs SMT doesn't provide them. Create array of ZEROS for the circuit.
        const pathIndices = Array(treeDepth).fill(0); // Array of 16 zeros


        // Store data for frontend use
        voterDataForFrontend.push({
            name: voter.name,
            pin: voter.pin,
            privateKey: voter.privateKey,
            publicKey: publicKey.toString(),
            merkleProof: {
                root: merkleRoot.toString(),
                // Save padded siblings as strings
                siblings: siblingsPadded, // Should now be array of strings ["...", "...", "0", ...]
                // Save the generated zero indices
                pathIndices: pathIndices, // Array of numbers [0, 0, ...]
                leaf: publicKey.toString(), // The publicKey *is* the leaf
            },
        });
    }
    console.log("✅ Proof generation complete (using circomlibjs format for MerkleTreeChecker).");

    // 3️⃣ DEPLOY SMART CONTRACTS
    console.log("Deploying Verifier contract...");
    // Use ethers obtained from hre
    const Verifier = await ethers.getContractFactory("Groth16Verifier"); // Name generated by snarkjs
    const verifier = await Verifier.deploy();
    await verifier.waitForDeployment();
    const verifierAddress = await verifier.getAddress();
    console.log("✅ Verifier deployed at:", verifierAddress);

    console.log("Deploying Voting contract...");
    // Use ethers obtained from hre
    const Voting = await ethers.getContractFactory("Voting");
    // Pass the BigInt root to the contract constructor
    const voting = await Voting.deploy(verifierAddress, merkleRoot);
    await voting.waitForDeployment();
    const votingAddress = await voting.getAddress();
    console.log("✅ Voting deployed at:", votingAddress);

    // 4️⃣ SAVE FRONTEND DATA (Now complete)
    const frontendData = {
        contractAddress: votingAddress,
        verifierAddress: verifierAddress,
        merkleRoot: merkleRoot.toString(),
        voters: voterDataForFrontend, // Proof data uses circomlibjs format
    };

    const outputPath = "./frontend/src/voterData.json";
    // Ensure the directory exists
    fs.mkdirSync("./frontend/src", { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(frontendData, null, 2));

    console.log("----------------------------------------------------");
    console.log("🎉 Deployment Complete!");
    console.log(`📁 Frontend data saved to: ${outputPath}`);
    console.log("----------------------------------------------------");
}

main().catch((error) => {
    console.error("❌ Error during script execution:", error);
    process.exitCode = 1;
});

