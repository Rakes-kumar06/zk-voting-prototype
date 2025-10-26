import React, { useState } from 'react';
import './App.css'; // Main styling
import VirtualVoterID from './components/VirtualVoterID';
import VotingBooth from './components/VotingBooth';

function App() {
  // State to hold the data of the currently unlocked voter
  const [unlockedVoter, setUnlockedVoter] = useState(null);

  // Callback function passed to VirtualVoterID
  // It receives the voter data when the PIN is correct
  const handleUnlock = (voterData) => {
    setUnlockedVoter(voterData); // Update state with unlocked voter's data or null
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>ZK-Vote: Anonymous Voting Prototype</h1>
      </header>
      <main className="App-main">
        {/* Pass the callback and the current unlocked voter state */}
        <VirtualVoterID onUnlock={handleUnlock} unlockedVoter={unlockedVoter} />

        {/* Conditionally render the Voting Booth only if a voter is unlocked */}
        {/* Pass the unlocked voter's data down to the Voting Booth */}
        {unlockedVoter && <VotingBooth voter={unlockedVoter} />}

        {/* Simple instruction */}
        {!unlockedVoter && (
            <p className="instruction-text">
                Unlock your Virtual Voter ID above to access the Voting Booth.
            </p>
        )}
      </main>
      <footer className="App-footer">
        <p>Built with Hardhat, Circom, snarkjs, Ethers.js, and React</p>
      </footer>
    </div>
  );
}

export default App;

