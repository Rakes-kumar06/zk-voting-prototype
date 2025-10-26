// SPDX-License-Identifier: MIT
// STANDALONE Deployment script using ONLY circomlibjs (ESM version)
// Connects directly to Hardhat node RPC, bypassing `npx hardhat run`
// Uses fs.readFileSync to import JSON ABIs
// Manually manages nonces for deployments

// Import ethers v6 directly
import { ethers, JsonRpcProvider, Wallet, ContractFactory } from "ethers";
// Import BOTH Poseidon and the Merkle Tree from circomlibjs
import { buildPoseidon, newMemEmptyTrie } from "circomlibjs";
import fs from "fs"; // Import Node.js File System module
import { fileURLToPath } from 'url'; // Needed to get the current directory path
import path from 'path'; // Needed to construct file paths
import { Buffer } from 'buffer'; // Import Buffer polyfill

// --- Configuration ---
const HARDHAT_RPC_URL = "http://127.0.0.1:8545/";
// Use one of the private keys provided by `npx hardhat node` (e.g., Account #0)
const DEPLOYER_PRIVATE_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
// --- End Configuration ---

// --- Load JSON using fs ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadArtifact(contractName, artifactPath) {
    try {
        const fullPath = path.resolve(__dirname, artifactPath);
        console.log(`Attempting to load artifact from: ${fullPath}`);
        const artifactJson = fs.readFileSync(fullPath, 'utf8');
        return JSON.parse(artifactJson);
    } catch (error) {
        console.error(`❌ Error loading artifact ${contractName} from ${artifactPath}:`, error);
        throw new Error(`Could not load artifact for ${contractName}. Did you run 'npx hardhat compile'?`);
    }
}

const VerifierArtifact = loadArtifact("Groth16Verifier", "../artifacts/contracts/Verifier.sol/Groth16Verifier.json");
const VotingArtifact = loadArtifact("Voting", "../artifacts/contracts/Voting.sol/Voting.json");
// --- END Load JSON ---


// Helper function to convert Uint8Array sibling from circomlibjs proof to a BigInt string
function siblingToBigIntString(arr) {
    if (typeof arr === 'bigint') { return arr.toString(); }
    if (arr && typeof arr === 'object' && arr.buffer !== undefined) {
        let hex = Buffer.from(arr).toString("hex");
        if (hex.length === 0) return "0";
        return BigInt("0x" + hex).toString();
    }
     if (typeof arr === 'string') { try { BigInt(arr); return arr; } catch (e) { /* ignore */ } }
    // Handle specific zero representation from circomlibjs SMT if necessary
    if (arr && typeof arr === 'object' && arr.isZero !== undefined && arr.isZero()) { return "0"; }
    console.warn("Unexpected sibling type:", arr, ". Attempting conversion or using '0'.");
    try { return BigInt(arr).toString(); } catch(e) { return "0"; }
}


async function main() {
    console.log("----------------------------------------------------");
    console.log("🚀 STANDALONE Deployment script starting...");
    console.log("----------------------------------------------------");

    // --- Connect to Hardhat Node ---
    console.log(`Connecting to Hardhat node at ${HARDHAT_RPC_URL}...`);
    const provider = new JsonRpcProvider(HARDHAT_RPC_URL);
    const deployerWallet = new Wallet(DEPLOYER_PRIVATE_KEY, provider);
    console.log(`✅ Connected. Using deployer account: ${deployerWallet.address}`);
    const initialBalance = await provider.getBalance(deployerWallet.address);
    console.log(`   Deployer balance: ${ethers.formatEther(initialBalance)} ETH`);

    // --- NONCE MANAGEMENT: Get initial nonce ---
    let currentNonce = await deployerWallet.getNonce();
    console.log(`   Initial nonce: ${currentNonce}`);


    // 1️⃣ SETUP HASH FUNCTION
    console.log("Setting up Poseidon hash...");
    const poseidon = await buildPoseidon();

    // 2️⃣ CREATE MERKLE TREE OF VALID VOTERS
    console.log("Building Compatible Sparse Merkle Tree (SMT)...");
    const tree = await newMemEmptyTrie();

    const voters = [
        { name: "Alice", pin: "1234", privateKey: 111 },
        { name: "Bob", pin: "5678", privateKey: 222 },
        { name: "Charlie", pin: "9012", privateKey: 333 },
    ];

    const voterPublicKeys = [];
    const treeDepth = 16; // MUST MATCH CIRCUIT

    console.log("Loop 1: Building the Merkle Tree with all voters...");
    for (const voter of voters) {
        const publicKey = BigInt(poseidon.F.toObject(poseidon([BigInt(voter.privateKey)])));
        voterPublicKeys.push(publicKey);
        await tree.insert(publicKey, BigInt(1));
    }

    const merkleRootArray = tree.root;
    if (!merkleRootArray || typeof merkleRootArray !== 'object' || merkleRootArray.buffer === undefined) {
         if (typeof merkleRootArray === 'bigint') { console.warn("Merkle root was already a BigInt."); }
         else { throw new Error(`Failed to get valid Merkle root. Got: ${merkleRootArray}`); }
    }
    const merkleRoot = typeof merkleRootArray === 'bigint' ? merkleRootArray : BigInt('0x' + Buffer.from(merkleRootArray).toString('hex'));

    console.log("✅ Merkle Tree complete!");
    console.log("   Root (BigInt String):", merkleRoot.toString());

    console.log("Loop 2: Generating proofs for each voter...");
    const voterDataForFrontend = [];
    for (let i = 0; i < voters.length; i++) {
        const voter = voters[i];
        const publicKey = voterPublicKeys[i];
        const proof = await tree.find(publicKey);

        if (!proof || proof.siblings === undefined || proof.siblings === null) {
             console.error(`Error: Proof/siblings invalid for ${voter.name}`, proof);
             throw new Error(`Could not generate proof data for ${voter.name}`);
        }
        const siblingsArray = Array.isArray(proof.siblings) ? proof.siblings : [proof.siblings];

        const siblingsPadded = siblingsArray.map(siblingToBigIntString);
        while (siblingsPadded.length < treeDepth) { siblingsPadded.push("0"); } // Pad siblings
        const pathIndices = Array(treeDepth).fill(0); // Generate placeholder indices

        voterDataForFrontend.push({
            name: voter.name, pin: voter.pin, privateKey: voter.privateKey,
            publicKey: publicKey.toString(),
            merkleProof: {
                root: merkleRoot.toString(),
                siblings: siblingsPadded, // Correct format
                pathIndices: pathIndices, // Placeholder (but needed for file structure)
                leaf: publicKey.toString(),
            },
        });
    }
    console.log("✅ Proof generation complete.");

    // 3️⃣ DEPLOY SMART CONTRACTS (Using ethers directly and manual nonce)
    console.log("Deploying Verifier contract...");
    const VerifierFactory = new ContractFactory(VerifierArtifact.abi, VerifierArtifact.bytecode, deployerWallet);
    const verifier = await VerifierFactory.deploy({ nonce: currentNonce });
    console.log(`   Sent Verifier deploy tx with nonce ${currentNonce}...`);
    await verifier.waitForDeployment();
    const verifierAddress = await verifier.getAddress();
    console.log("✅ Verifier deployed at:", verifierAddress);
    currentNonce++;

    console.log("Deploying Voting contract...");
    const VotingFactory = new ContractFactory(VotingArtifact.abi, VotingArtifact.bytecode, deployerWallet);
    const voting = await VotingFactory.deploy(verifierAddress, merkleRoot, { nonce: currentNonce });
    console.log(`   Sent Voting deploy tx with nonce ${currentNonce}...`);
    await voting.waitForDeployment();
    const votingAddress = await voting.getAddress();
    console.log("✅ Voting deployed at:", votingAddress);

    // 4️⃣ SAVE FRONTEND DATA
    const frontendData = {
        contractAddress: votingAddress, verifierAddress: verifierAddress,
        merkleRoot: merkleRoot.toString(), voters: voterDataForFrontend,
    };

    const outputPath = "./frontend/src/voterData.json";
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(frontendData, null, 2));

    console.log("----------------------------------------------------");
    console.log("🎉 Deployment Complete!");
    console.log(`📁 Frontend data saved to: ${outputPath}`);
    console.log("----------------------------------------------------");
}

main().catch((error) => {
    console.error("❌ Error during standalone script execution:", error);
    process.exitCode = 1;
});

