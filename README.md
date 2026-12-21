# Threads of Us – Online Edition

A small real-time two-phone multiplayer prototype. One player creates a private room code; the second joins with that code. Each phone controls its own character using touch controls.

## Deploy on Render
- Create a GitHub repository and upload the contents of this folder (not the ZIP itself).
- In Render choose New > Web Service and connect the repository.
- Runtime: Node. Build command: `npm install`. Start command: `npm start`.
- Choose a free instance if available. Deploy.

The service uses Socket.IO for live player state. Rooms are temporary and disappear when both players leave. This is a prototype, not a production-hardened service.
