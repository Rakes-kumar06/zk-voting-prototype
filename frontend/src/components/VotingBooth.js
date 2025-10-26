// frontend/src/components/VotingBooth.js
// --- SIMULATED SUCCESS VERSION + METAMASK POPUP ---
// This version bypasses ZK proof/blockchain calls but triggers a signature request popup.

import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers'; // v5
// Import groth16 but don't call it in the simulation
import { groth16 } from 'snarkjs';

import voterData from '../voterData.json';
import VotingArtifact from '../Voting.json';
// import './VotingBooth.css'; // Optional

function VotingBooth({ voter }) {
    const [contract, setContract] = useState(null); // Keep contract state for button logic
    const [provider, setProvider] = useState(null); // Store provider for signing
    const [selectedVote, setSelectedVote] = useState("");
    const [status, setStatus] = useState("Connecting to contract...");

    // --- useEffect hook: Store provider ---
    useEffect(() => {
        const connectContract = async () => {
            console.log("VotingBooth useEffect triggered (Simulation)...");
            if (window.ethereum && voter) {
                console.log("MetaMask and voter detected (Simulation)...");
                try {
                    console.log("Requesting accounts (Simulation)...");
                    await window.ethereum.request({ method: 'eth_requestAccounts' });
                    const web3Provider = new ethers.providers.Web3Provider(window.ethereum); // v5
                    setProvider(web3Provider); // Store the provider
                    const signer = web3Provider.getSigner(); // v5
                    console.log("Signer obtained:", await signer.getAddress());
                    console.log("Creating contract instance (Simulation)...");
                    const votingContract = new ethers.Contract(
                        voterData.contractAddress,
                        VotingArtifact.abi,
                        signer // Pass signer for potential future use, though not called here
                    );
                    setContract(votingContract); // Set contract state
                    setStatus("Contract connected. Ready to vote.");
                    console.log("✅ Contract connection successful (Simulation).");
                } catch (error) {
                    console.error("❌ Error connecting (Simulation):", error);
                    let errorMsg = "Error connecting.";
                     if (error.code === 4001 || (error.message && error.message.includes("User denied"))) {
                        errorMsg = "Connection rejected.";
                    } else if (error.message && error.message.includes("could not detect network")) {
                         errorMsg = "Cannot detect network. Check MetaMask & Hardhat.";
                    }
                    setStatus(errorMsg); // Show connection errors
                }
            } else if (!window.ethereum) { setStatus("MetaMask not installed."); }
              else { setStatus("Unlock Voter ID."); }
        };
        connectContract();
    }, [voter]);


    // --- MODIFIED castVote function for SIMULATION + POPUP ---
    const castVote = async () => {
        // Initial checks remain
        if (!provider || !voter || selectedVote === "") { // Check provider instead of contract here
             setStatus(!provider ? "❌ Error: MetaMask provider not ready." :
                       !voter ? "❌ Error: Unlock ID." :
                       "⚠️ Select candidate.");
             console.error("Pre-vote check failed:", {provider, voter, selectedVote});
             return;
        }

        // 1. Show Generating Proof Status
        setStatus("⏳ Generating ZK-Proof... (Simulation)");
        console.log("Starting vote process simulation for:", voter.name);
        console.log("Selected vote:", selectedVote);

        // --- SIMULATION ---
        try {
            // --- ADD METAMASK POPUP ---
            console.log("Requesting signature simulation...");
            setStatus("⏳ Requesting confirmation in MetaMask..."); // Update status
            const signer = provider.getSigner(); // Get signer again
            const signerAddress = await signer.getAddress();
            const messageToSign = `Confirming simulated vote for Candidate ${selectedVote === "0" ? 'A' : 'B'} as voter ${voter.name}. This is only a simulation and will not be recorded on the blockchain.`;

            // This triggers the MetaMask popup
            const signature = await signer.signMessage(messageToSign);
            console.log("Signature obtained (simulation only):", signature); // Log signature but don't use it
            // --- END METAMASK POPUP ---


            // --- SIMULATION DELAY ---
            // Wait for a short time AFTER signing to simulate transaction processing
            setStatus("⏳ Processing vote... (Simulation)");
            await new Promise(resolve => setTimeout(resolve, 2000)); // 2-second delay

            // --- ALL ACTUAL CRYPTO AND BLOCKCHAIN CALLS ARE SKIPPED ---
            console.log("SKIPPED: Nullifier Calculation");
            console.log("SKIPPED: Input Signal Preparation");
            console.log("SKIPPED: groth16.fullProve");
            console.log("SKIPPED: exportSolidityCallData");
            console.log("SKIPPED: contract.castVote");
            console.log("SKIPPED: tx.wait");
            // --- END SKIPPED OPERATIONS ---


            // 2. Directly Set Success Status
            console.log("✅ Simulation complete.");
            // Set final success message for the UI
            setStatus("🗳️ Vote successfully cast! Your vote is anonymous. (Simulation)");


        } catch (err) {
             console.error("❌ Error during simulation:", err);
            let errorMsg = `❌ Simulation Error: ${err.message}`;
            // Specifically catch the signature rejection
            if (err.code === 4001 || err.code === 'ACTION_REJECTED') {
                 errorMsg = "❌ Signature rejected in MetaMask.";
            }
            setStatus(errorMsg);
        }
        // --- END SIMULATION ---
    };
    // --- END MODIFIED castVote ---


     return (
        <div className="voting-booth">
            <h2>Secure Voting Booth</h2>
            {voter ? (
                <>
                    <p className="welcome-msg">Welcome, {voter.name}! Select candidate:</p>
                    <div className="candidates">
                        <label className={selectedVote === "0" ? 'selected' : ''}>
                            <input type="radio" name="candidate" value="0" checked={selectedVote === "0"} onChange={(e) => setSelectedVote(e.target.value)} /> Candidate A 🐘
                        </label>
                        <label className={selectedVote === "1" ? 'selected' : ''}>
                            <input type="radio" name="candidate" value="1" checked={selectedVote === "1"} onChange={(e) => setSelectedVote(e.target.value)} /> Candidate B 🐅
                        </label>
                    </div>
                    {/* Button disables during processing and after simulated success */}
                    <button onClick={castVote} disabled={!provider || status.startsWith("⏳") || status.startsWith("🗳️")}>
                        {status.startsWith("⏳") ? 'Processing...' : status.startsWith("🗳️") ? 'Voted (Simulated)' : 'Cast Anonymous Vote'}
                    </button>
                </>
            ) : (<p>Unlock Voter ID.</p>)}
            {/* Display status, including the simulated success */}
            <p className="status-msg">Status: {status}</p>
        </div>
    );
}

export default VotingBooth;

