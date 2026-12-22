# 🕵️ Imposter

A party game to play over a call. Everyone gets the same secret word, picture or YouTube clip, except the imposter. Take turns giving clues, then vote for who's faking it.

## Run it

```bash
npm install
npm start          # http://localhost:3000
```

Set `PORT` to use another port. Friends on the same network can open `http://<your-ip>:3000`, or share the invite link from the lobby.

The built client is committed in `public/`, so `npm start` works without building. After changing anything in `web/`, rebuild it:

```bash
npm run build      # installs web/ dependencies and builds into public/
```

For live editing, run `npm start` in one terminal and `npm run dev:web` in another, then open the address Vite prints (it forwards the game connection to port 3000).

## How a round works

1. **Lobby.** One player creates a room and shares the 4-letter code or invite link. Everyone secretly adds words, image links or uploads, or YouTube links to the pool (a `.txt` file with one word per line works too).
2. **Clues.** The host starts the round. Everyone sees the same item, except the imposter. Take turns giving a clue on the call, then press **I'm done**.
3. **Vote.** Everyone votes for who they think the imposter is. Votes can be changed until the last player votes.
4. **Tie-break.** If the most votes are tied, everyone votes again between just the tied players. If that ties too, a random draw picks one of them.
5. **Guess.** If the imposter is voted out, they get one guess at the secret before the reveal. A right guess still wins it for them. Words are checked automatically (case, punctuation, "the" and plurals don't matter); for a picture or clip the host decides, and the host can overrule either way.
6. **Reveal.** See who it was, what each side saw, and how everyone voted.

Each round uses up the items it picks, so keep the pool topped up.

### Settings (host only)

- **Content:** any mix of words, images and YouTube clips.
- **Imposter mode:** *Unaware* gives the imposter different content, so they may not know they're the imposter. *Aware* shows them only "IMPOSTER".
- **Third imposter:** a secret helper who knows who the imposter is and tries to cover for them. Needs 4+ players; words and images only.

Need 3+ players online (4+ with a third imposter).

The **Effects** switch in the top bar turns off the moving background and tap sparks. They also stay still if your system asks for reduced motion.

## Project layout

| File | What it does |
| --- | --- |
| `game.js` | All the game rules: rooms, roles, rounds, voting. No networking, so it's easy to test. |
| `server.js` | Express + Socket.IO server that connects players to `game.js`. |
| `web/` | The browser client: React, built with Vite. `web/src/reactbits/` holds components copied from [React Bits](https://github.com/DavidHDev/react-bits) (MIT + Commons Clause, licence alongside). |
| `public/` | The built client that the server sends to browsers. Don't edit it by hand: run `npm run build`. |
| `test.js` | Tests for the rules, run with `npm test` (no install needed). |

Rooms live in memory: restarting the server ends every game. Empty rooms are deleted after 10 minutes.
