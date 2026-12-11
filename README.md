# 🕵️ Imposter

A party game to play over a call. Everyone gets the same secret word, picture or YouTube clip, except the imposter. Take turns giving clues, then vote for who's faking it.

## Run it

```bash
npm install
npm start          # http://localhost:3000
```

Set `PORT` to use another port. Friends on the same network can open `http://<your-ip>:3000`, or share the invite link from the lobby.

## How a round works

1. **Lobby.** One player creates a room and shares the 4-letter code or invite link. Everyone secretly adds words, image links or uploads, or YouTube links to the pool (a `.txt` file with one word per line works too).
2. **Clues.** The host starts the round. Everyone sees the same item, except the imposter. Take turns giving a clue on the call, then press **I'm done**.
3. **Vote.** Everyone votes for who they think the imposter is. Votes can be changed until the last player votes.
4. **Reveal.** See who it was, what each side saw, and how everyone voted.

Each round uses up the items it picks, so keep the pool topped up.

### Settings (host only)

- **Content:** any mix of words, images and YouTube clips.
- **Imposter mode:** *Unaware* gives the imposter different content, so they may not know they're the imposter. *Aware* shows them only "IMPOSTER".
- **Third imposter:** a secret helper who knows who the imposter is and tries to cover for them. Needs 4+ players; words and images only.

Need 3+ players online (4+ with a third imposter).

## Project layout

| File | What it does |
| --- | --- |
| `game.js` | All the game rules: rooms, roles, rounds, voting. No networking, so it's easy to test. |
| `server.js` | Express + Socket.IO server that connects players to `game.js`. |
| `public/` | The browser client (`index.html`, `style.css`, `app.js`), plain JS with no build step. |
| `test.js` | Tests for the rules, run with `npm test` (no install needed). |

Rooms live in memory: restarting the server ends every game. Empty rooms are deleted after 10 minutes.
