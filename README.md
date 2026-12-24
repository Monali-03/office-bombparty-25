# Office BombParty — 25 Player Edition

A self-hosted browser multiplayer word-timer game. One room supports up to 25 connected players. No client installation or accounts are required.

## Features
- Create a room and share one invite URL.
- Up to 25 players in one room.
- Host starts the game.
- Players take turns entering a valid English word containing the displayed letter sequence.
- 12-second timer; timeout eliminates the active player.
- Repeated words are rejected; last player alive wins.
- Responsive laptop/mobile browser UI.

## Run locally
Requires Node.js 18+.

```bash
npm install
npm start
```
Open http://localhost:3000. To test multiple players on one computer, use separate browser profiles or devices.

## Put it online so colleagues can join
This project needs a public Node.js host because real-time multiplayer requires a server. Deploy this folder to a Node-compatible hosting provider (for example Render, Railway, or another service that supports persistent WebSocket connections):
1. Create a new web service from this project/repository.
2. Build command: `npm install`
3. Start command: `npm start`
4. Make sure WebSocket connections are supported.
5. Share the resulting public URL with colleagues. The room creator shares the invite link generated in the game.

Do not use a static-only host: it cannot run the Socket.IO game server.

## Game rules
- 25 players maximum per room.
- Each turn lasts 12 seconds.
- A word must be 3–24 letters, appear in the bundled English word list, contain the displayed letter sequence, and not have been used earlier in that game.
- This is a casual party-game word list; uncommon words may be accepted and some names/slang may not be.

## Notes
This is an independent fan-made game inspired by word-timer party games, not an official JKLM product. It is an MVP and does not currently persist games after the server restarts.
