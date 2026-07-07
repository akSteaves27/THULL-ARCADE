# 👑 THULL ARCADE— The Ultimate Card Elimination Arena

Thull () **Thullu Grand Tournament**) is a real-time, 4-player multiplayer trick-avoidance card game built with vanilla JavaScript and Firebase Realtime Database. Follow suit, dodge the dreaded "Thullu," and be the first to empty your hand to win.

## 🎮 Gameplay Overview

Four players. Thirteen cards each. Zero margin for error.

Thullu is an intense trick-avoidance game (in the same family as games like Hearts/Callbreak variants) where your goal is total hand elimination — not winning tricks, but getting rid of every card in your hand before your opponents do.

### Official Tournament Rules

1. **Table Capacity** — Exactly 4 players per game.
2. **Hand Distribution** — Each player is dealt 13 cards from a standard 52-card deck.
3. **Rank Hierarchy** — K > Q > J > 10 > 9 > 8 > 7 > 6 > 5 > 4 > 3 > 2 > Ace (Ace is the **highest** card).
4. **Suit Domains** — Spades ♠, Hearts ♥, Diamonds ♦, Clubs ♣.
5. **Opening Gambit** — Whoever holds the Ace of Spades leads the first round.
6. **Elimination Goal** — First player to discard all 13 cards wins.
7. **Following Suit** — You must play a card matching the leading suit if you have one.
8. **Trick Clearing** — If everyone follows suit, the trick is discarded and the highest card leads next.
9. **The Rule of Thullu** — Can't follow suit? Throw any card — but you take the whole trick onto your hand!
10. **The Last Stand Trick** — Play your last card but win the trick anyway? You must draw a random card from the player with the largest hand.
11. **15-Second Blitz** — You have 15 seconds per turn, or an auto-play/random Thullu kicks in.
12. **First Round Grace** — A Thullu triggered in round 1 is discarded safely instead of picked up.

## ✨ Features

- Real-time multiplayer via **Firebase Realtime Database**
- Create or join a room using a 6-letter room code
- Live lobby with player list and seat management
- Turn timer with automatic fallback moves
- Live scoring / podium ranking board at game end
- Fully responsive, cinematic dashboard-style UI

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (ES Modules) |
| Realtime Backend | Firebase Realtime Database |
| Hosting | Firebase Hosting |
| Fonts | Google Fonts (Montserrat, Cinzel) |

## 📁 Project Structure

```
new_thull/
├── index.html          # Main app shell (landing, lobby, game, results screens)
├── app.js               # Game logic, Firebase integration, UI state management
├── style.css             # All styling
├── 404.html              # Custom 404 page
├── cards.png              # Card sprite sheet
├── redbg.jpeg             # Background art
├── firebase.json          # Firebase Hosting configuration
├── .firebaserc            # Firebase project alias
└── .gitignore
```

## 🚀 Getting Started

### Prerequisites

- A [Firebase](https://firebase.google.com/) project with Realtime Database enabled
- [Firebase CLI](https://firebase.google.com/docs/cli) installed (`npm install -g firebase-tools`)

### Setup

1. Clone this repository:
   ```bash
   git clone https://github.com/<your-username>/thull.git
   cd thull
   ```
2. Update the Firebase configuration in `app.js` with your own project's credentials if you're deploying under a different Firebase project.
3. **Enable Anonymous Authentication** — this app signs every visitor in anonymously (no login UI) so the database security rules can tell real players apart from random bots. In the Firebase Console: **Security → Authentication → Sign-in method → Anonymous → Enable**.
4. Log in to Firebase and select your project:
   ```bash
   firebase login
   firebase use --add
   ```
5. Deploy the database security rules (found in `database.rules.json`) along with hosting:
   ```bash
   firebase deploy
   ```
6. Serve locally:
   ```bash
   firebase serve
   ```
   or simply open `index.html` in a browser (some features may require a local server due to ES module imports).

> ⚠️ If you skip step 3, room creation/joining will fail with a `Permission denied` error, since the rules require an authenticated (even anonymous) user for every database read/write.

### Deploy

```bash
firebase deploy
```

## 🔒 Security

This project uses:
- **Firebase Anonymous Authentication** — every visitor is silently signed in so database rules can require `auth != null`, blocking random scripts/scanners from reading or wiping your entire database directly (the "insecure rules" issue Firebase flags by default on new projects).
- **`database.rules.json`** — validates room codes (6 uppercase letters), required player fields, and name length, in addition to requiring authentication.

**Known limitation:** game logic is fully client-side (no backend/Cloud Functions), so while outsiders are locked out, a technically inclined *player* inside a match could still tamper with shared game state via direct database writes. Fully preventing that would require moving game logic to a server-authoritative backend (e.g. Cloud Functions), which is outside the current scope of this project.

## 🔒 Note on Firebase Config

The `firebaseConfig` object in `app.js` (API key, project ID, etc.) is a **client-side identifier**, not a secret — this is standard for Firebase web apps. Actual data security is enforced through [Firebase Realtime Database security rules](https://firebase.google.com/docs/database/security), which should be configured separately in your Firebase console/project.

## 📄 License

Add your preferred license here (e.g., MIT).

## 🙌 Contributing

Issues and pull requests are welcome. Please open an issue first to discuss any major changes.