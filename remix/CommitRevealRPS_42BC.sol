// SPDX-License-Identifier: MIT
pragma solidity  ^0.8.24;

contract CommitRevealRPS_42BC{
    enum Move {None, Rock, Paper, Scissors}

    address public playerA;
    address public playerB;

    bytes32 public commitA;
    bytes32 public commitB;
    
    Move public moveA;
    Move public moveB;

    event Committed(address indexed player);
    event Revealed(address indexed player, uint8 move);
    event GameOver(address indexed winner);

    function commit(bytes32 _dataHash) external {
        require(moveA == Move.None && moveB == Move.None, "Game is resolving");

    	if (playerA == address(0) || playerA == msg.sender) {
            playerA = msg.sender;
            commitA = _dataHash;
        } else if (playerB == address(0) || playerB == msg.sender) {
            playerB = msg.sender;
            commitB = _dataHash;
        } else {
            revert("Room is full");
        }
        emit Committed(msg.sender);
    }

    function reveal(uint8 _move, string calldata _secret) external {
        require(msg.sender == playerA || msg.sender == playerB, "Not a player");
        require(_move == 1 || _move == 2 || _move == 3, "Invalid move");

        bytes32 expectedHash = keccak256(abi.encodePacked(_move, _secret));
        if (msg.sender == playerA) {
            require(commitA == expectedHash, "Player A: Hash mismatch / Cheater!");
            moveA = Move(_move);
        } else if (msg.sender == playerB) {
            require(commitB == expectedHash, "Player B: Hash mismatch / Cheater!");
            moveB = Move(_move);
        }

        emit Revealed(msg.sender, _move);

        if(moveA != Move.None && moveB != Move.None) {
            _resolveGame();
        }
    }

    function _resolveGame() internal {
        address winner = address(0);

        if(moveA != moveB) {
            if ((moveA == Move.Rock && moveB == Move.Scissors) ||
                (moveA == Move.Paper && moveB == Move.Rock) ||
                (moveA == Move.Scissors && moveB == Move.Paper)) {
                winner = playerA;
            } else {
                winner = playerB;
            }
        }

        emit GameOver(winner);

        playerA = address(0);
        playerB = address(0);
        commitA = bytes32(0);
        commitB = bytes32(0);
        moveA = Move.None;
        moveB = Move.None;
    }
}