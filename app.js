import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, set, onValue, update, push, get } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";


const firebaseConfig = {
  apiKey: "AIzaSyD8z4fF_FcCE-oQLLSpNoWUQCCH9jouTSU",
  authDomain: "thull-card-game-1231b.firebaseapp.com",
  projectId: "thull-card-game-1231b",
  storageBucket: "thull-card-game-1231b.firebasestorage.app",
  messagingSenderId: "244410195948",
  appId: "1:244410195948:web:9833203a449ae3ddd02ac9",
  measurementId: "G-5SME7KNTGK"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

// --- Anonymous Auth Gate --------------------------------------------------
// The database rules now require `auth != null` for every read/write.
// This silently signs each visitor in as an anonymous user (no login UI,
// no password) so legitimate players can still use the app while random
// scripts hitting the Realtime Database REST API without going through the
// Firebase SDK are blocked.
let authReadyResolve;
const authReady = new Promise((resolve) => { authReadyResolve = resolve; });

onAuthStateChanged(auth, (user) => {
    if (user) authReadyResolve(user);
});

signInAnonymously(auth).catch((err) => {
    console.error("Anonymous sign-in failed:", err);
    alert("Could not connect securely. Please refresh the page.");
});

// Call this at the top of any handler that talks to the database before
// this point in app load (e.g. button clicks that can fire before the
// async sign-in resolves).
async function ensureAuthReady() {
    await authReady;
}

// Global App State Variables
let currentRoomCode = "";
let localPlayerId = sessionStorage.getItem("thullu_player_id") || null;
let cachedPlayersList = {};
let stopPlayersListener = null;
let blitzTimerInterval = null;

// UI Dom Selections
const landingScreen = document.getElementById('landing-screen');
const registerScreen = document.getElementById('register-screen');
const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const resultsScreen = document.getElementById('results-screen');
const podiumRankingBoard = document.getElementById('podium-ranking-board');

const usernameInput = document.getElementById('username');
const roomIdInput = document.getElementById('room-id-input');

const enterGameBtn = document.getElementById('enter-game-btn');
const navBackHomeLink = document.getElementById('nav-back-home-link');
const regBackBtn = document.getElementById('reg-back-btn');

const createRoomBtn = document.getElementById('create-room-btn');
const joinBtn = document.getElementById('join-btn');
const leaveRoomBtn = document.getElementById('leave-room-btn');
const inGameLeaveBtn = document.getElementById('in-game-leave-btn');
const returnMainMenuBtn = document.getElementById('return-main-menu-btn');

const playerList = document.getElementById('player-list');
const countLbl = document.getElementById('count-lbl');
const startRealGameBtn = document.getElementById('start-bot-btn'); 
const leaderControls = document.getElementById('leader-controls');
const displayRoomId = document.getElementById('display-room-id');

const turnIndicator = document.getElementById('turn-indicator');
const timerProgressFluid = document.getElementById('timer-progress-fluid');
const infoSuit = document.getElementById('info-suit');
const infoVal = document.getElementById('info-val');
const playedCardsZone = document.getElementById('played-cards-zone');
const myCardsContainer = document.getElementById('my-cards');
const handCountLbl = document.getElementById('hand-count');
const rule10Alert = document.getElementById('rule10-alert');

const devForgeNavBtn = document.getElementById('dev-forge-nav-btn');
const devModalOverlay = document.getElementById('dev-modal-overlay');
const closeDevModalBtn = document.getElementById('close-dev-modal-btn');

const suitSymbols = { "Spades": "♠", "Hearts": "♥", "Diamonds": "♦", "Clubs": "♣" };


const getRoomId = () => {
  const ch = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let s = "";
  let random = new Uint32Array(6);
  crypto.getRandomValues(random);
  for (let i = 0; i < 6; i++) {
    s += ch[random[i] % 26];
  }
  return s;
};


function createStandardDeck() {
    const deck = [];
    const suits = ["Spades", "Hearts", "Diamonds", "Clubs"];
    const names = ["Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"];
    for (let suit of suits) {
        for (let i = 2; i <= 14; i++) {
            deck.push({ value: i, suit: suit, name: names[i - 2] });
        }
    }
    return deck;
}


function sortPlayerHand(hand) {
    const suitRank = { "Clubs": 3, "Diamonds": 2, "Hearts": 1, "Spades": 0 };
    return hand.sort((a, b) => {
        if (suitRank[a.suit] !== suitRank[b.suit]) return suitRank[a.suit] - suitRank[b.suit];
        return a.value - b.value;
    });
}

function handleGameInitialization(playersData) {
    const playerIds = Object.keys(playersData);
    
    if (playerIds.length < 4) {
        alert("Exactly 4 real human players are required to start!");
        return;
    }

    const deck = createStandardDeck();
    let permutation = [];
    for (let i = 0; i < 13; i++) permutation.push(0, 1, 2, 3);
    permutation.sort(() => Math.random() - 0.5);

    const hands = {};
    playerIds.forEach(id => hands[id] = []);
    for (let i = 0; i < 52; i++) {
        hands[playerIds[permutation[i]]].push(deck[i]);
    }


    let startingPlayerId = playerIds[0];
    playerIds.forEach(id => {
        hands[id] = sortPlayerHand(hands[id]);
        if (hands[id].some(c => c.value === 14 && c.suit === "Spades")) startingPlayerId = id;
    });

    let remaining = playerIds.filter(id => id !== startingPlayerId);
    remaining.sort(() => Math.random() - 0.5);
    const gameplayOrder = [startingPlayerId, ...remaining];

    playerIds.forEach(id => {
        playersData[id].hand = hands[id];
    });

    const specificRoomRef = ref(db, `rooms/${currentRoomCode}`);
    set(specificRoomRef, {
        players: playersData,
        gameState: {
            status: "PLAYING",
            currentRound: 1,
            firstRound: true,
            currentSuit: "Spades",
            currentHighestValue: 14, 
            activeTurnIndex: gameplayOrder.indexOf(startingPlayerId), 
            highestCardPlayerId: startingPlayerId,
            playOrder: gameplayOrder,
            tableCards: [],
            results: [], 
            rule10Log: "",
            timerStamp: Date.now()
        }
    });
}


function isCardMoveLegal(card, playerHand, state) {
    if (state.firstRound && (!state.tableCards || state.tableCards.length === 0)) {
        return card.value === 14 && card.suit === "Spades"; 
    }
    if (state.currentSuit === "ANY" || card.suit === state.currentSuit) return true;
    
    // C++ thul validation check: true if player lacks current round target suit
    return !playerHand.some(c => c.suit === state.currentSuit);
}


function playCard(cardIndex, targetPlayerId, playerHand, state) {
    killTurnCountdown(); 
    if (!playerHand || playerHand.length === 0) return;
    
    const card = playerHand[cardIndex];
    playerHand.splice(cardIndex, 1); 
    
    let nextTableCards = state.tableCards || [];
    nextTableCards.push({ card: card, playedBy: targetPlayerId });

    let nextSuit = state.currentSuit;
    let nextHighest = state.currentHighestValue;
    let nextHighestPlayer = state.highestCardPlayerId;
    
    let isThulluTriggered = (state.currentSuit !== "ANY" && card.suit !== state.currentSuit);

    if (nextTableCards.length === 1 || state.currentSuit === "ANY") {
        nextSuit = card.suit;
        nextHighest = card.value;
        nextHighestPlayer = targetPlayerId;
        isThulluTriggered = false; 
    } else if (!isThulluTriggered) {
        if (card.value > state.currentHighestValue) {
            nextHighest = card.value;
            nextHighestPlayer = targetPlayerId;
        }
    }

    let currentResults = state.results || [];
    let executedRule10LastStand = false;

    if (playerHand.length === 0) {
        if (nextHighestPlayer === targetPlayerId && isThulluTriggered === false) {
            executedRule10LastStand = true;
        } else if (!currentResults.includes(targetPlayerId)) {
            currentResults.push(targetPlayerId);
        }
    }

    let batchUpdates = {};
    batchUpdates[`rooms/${currentRoomCode}/players/${targetPlayerId}/hand`] = playerHand;
    batchUpdates[`rooms/${currentRoomCode}/gameState/results`] = currentResults;

    if (currentResults.length >= 2) {
        batchUpdates[`rooms/${currentRoomCode}/gameState/status`] = "GAMEOVER";
        batchUpdates[`rooms/${currentRoomCode}/gameState/tableCards`] = nextTableCards;
        update(ref(db), batchUpdates);
        return;
    }

    // Count only players who are both still seated (in playOrder - excludes
    // anyone who has abandoned the table) and haven't already finished
    // (not in currentResults). A hardcoded "4 -" here would make the trick
    // wait forever for a card from a seat that already emptied out.
    let requiredPlayersCount = state.playOrder.filter(id => !currentResults.includes(id)).length;
    let roundEnded = isThulluTriggered || nextTableCards.length >= requiredPlayersCount;

    if (roundEnded) {
        batchUpdates[`rooms/${currentRoomCode}/gameState/tableCards`] = nextTableCards;
        batchUpdates[`rooms/${currentRoomCode}/gameState/activeTurnIndex`] = 999; 
        
        update(ref(db), batchUpdates).then(() => {
            setTimeout(() => {
                if (isThulluTriggered && state.firstRound) {
                    advanceStandardRound(state.playOrder[0], state, currentResults);
                } else if (isThulluTriggered && !state.firstRound) {
                    refetchAndAwardPenalty(nextHighestPlayer, nextTableCards, state, currentResults);
                } else {
                    if (executedRule10LastStand) {
                        executeRule10Steal(targetPlayerId, state.playOrder.filter(id => !currentResults.includes(id)), state, currentResults);
                    } else {
                        advanceStandardRound(nextHighestPlayer, state, currentResults);
                    }
                }
            }, 2000);
        });
    } else {
        let currentPosInOrder = state.playOrder.indexOf(targetPlayerId);
        let nextPlayerId = null;
        for (let i = 1; i <= 4; i++) {
            let evaluationIndex = (currentPosInOrder + i) % state.playOrder.length;
            let checkId = state.playOrder[evaluationIndex];
            if (!currentResults.includes(checkId)) {
                nextPlayerId = checkId;
                break;
            }
        }

        batchUpdates[`rooms/${currentRoomCode}/gameState/activeTurnIndex`] = state.playOrder.indexOf(nextPlayerId);
        batchUpdates[`rooms/${currentRoomCode}/gameState/currentSuit`] = nextSuit;
        batchUpdates[`rooms/${currentRoomCode}/gameState/currentHighestValue`] = nextHighest;
        batchUpdates[`rooms/${currentRoomCode}/gameState/highestCardPlayerId`] = nextHighestPlayer;
        batchUpdates[`rooms/${currentRoomCode}/gameState/tableCards`] = nextTableCards;
        batchUpdates[`rooms/${currentRoomCode}/gameState/timerStamp`] = Date.now();
        batchUpdates[`rooms/${currentRoomCode}/gameState/rule10Log`] = "";
        update(ref(db), batchUpdates);
    }
}

function advanceStandardRound(nextHighestPlayer, state, currentResults) {
    let nextLeadPlayerId = nextHighestPlayer;
    if (currentResults.includes(nextHighestPlayer)) {
        let lastPos = state.playOrder.indexOf(nextHighestPlayer);
        for (let i = 1; i <= 4; i++) {
            let nextCheckId = state.playOrder[(lastPos + i) % state.playOrder.length];
            if (!currentResults.includes(nextCheckId)) {
                nextLeadPlayerId = nextCheckId;
                break;
            }
        }
    }

    update(ref(db, `rooms/${currentRoomCode}/gameState`), {
        tableCards: [],
        currentSuit: "ANY",
        currentHighestValue: -1,
        highestCardPlayerId: nextLeadPlayerId,
        activeTurnIndex: state.playOrder.indexOf(nextLeadPlayerId),
        firstRound: false,
        currentRound: state.currentRound + 1,
        rule10Log: "",
        timerStamp: Date.now()
    });
}

function refetchAndAwardPenalty(targetPlayerId, penaltyCards, state, currentResults) {
    let currentHand = cachedPlayersList[targetPlayerId]?.hand || [];
    penaltyCards.forEach(item => currentHand.push(item.card));
    currentHand = sortPlayerHand(currentHand);
    
    let nextLeadId = targetPlayerId;
    if (currentResults.includes(targetPlayerId)) {
        let lastPos = state.playOrder.indexOf(targetPlayerId);
        for (let i = 1; i <= 4; i++) {
            let nextCheckId = state.playOrder[(lastPos + i) % state.playOrder.length];
            if (!currentResults.includes(nextCheckId)) {
                nextLeadId = nextCheckId;
                break;
            }
        }
    }

    let batch = {};
    batch[`rooms/${currentRoomCode}/players/${targetPlayerId}/hand`] = currentHand;
    batch[`rooms/${currentRoomCode}/gameState/tableCards`] = [];
    batch[`rooms/${currentRoomCode}/gameState/currentSuit`] = "ANY";
    batch[`rooms/${currentRoomCode}/gameState/currentHighestValue`] = -1;
    batch[`rooms/${currentRoomCode}/gameState/highestCardPlayerId`] = nextLeadId;
    batch[`rooms/${currentRoomCode}/gameState/activeTurnIndex`] = state.playOrder.indexOf(nextLeadId);
    batch[`rooms/${currentRoomCode}/gameState/firstRound`] = false;
    batch[`rooms/${currentRoomCode}/gameState/currentRound`] = state.currentRound + 1;
    batch[`rooms/${currentRoomCode}/gameState/timerStamp`] = Date.now();
    batch[`rooms/${currentRoomCode}/gameState/rule10Log`] = `Thullu! ${cachedPlayersList[targetPlayerId]?.playerName || 'Player'} picks up the stack!`;
    update(ref(db), batch);
}

function executeRule10Steal(receiverId, activeRotation, state, currentResults) {
    let maxCards = -1;
    let giverId = null;
    activeRotation.forEach(id => {
        let hSize = cachedPlayersList[id]?.hand?.length || 0;
        if (hSize > maxCards && id !== receiverId) {
            maxCards = hSize;
            giverId = id;
        }
    });

    if (giverId) {
        let giverHand = cachedPlayersList[giverId].hand;
        let randomIdx = Math.floor(Math.random() * giverHand.length);
        let stolenCard = giverHand[randomIdx];
        giverHand.splice(randomIdx, 1);
        
        let receiverHand = [stolenCard];
        let logMsg = `Rule 10: ${cachedPlayersList[receiverId]?.playerName} won trick on final card! Draws from ${cachedPlayersList[giverId]?.playerName}.`;

        if (giverHand.length === 0 && !currentResults.includes(giverId)) {
            currentResults.push(giverId);
        }

        let batch = {};
        batch[`rooms/${currentRoomCode}/players/${giverId}/hand`] = giverHand;
        batch[`rooms/${currentRoomCode}/players/${receiverId}/hand`] = receiverHand;
        batch[`rooms/${currentRoomCode}/gameState/results`] = currentResults;
        batch[`rooms/${currentRoomCode}/gameState/tableCards`] = [];
        batch[`rooms/${currentRoomCode}/gameState/currentSuit`] = "ANY";
        batch[`rooms/${currentRoomCode}/gameState/currentHighestValue`] = -1;
        batch[`rooms/${currentRoomCode}/gameState/highestCardPlayerId`] = receiverId;
        batch[`rooms/${currentRoomCode}/gameState/activeTurnIndex`] = state.playOrder.indexOf(receiverId);
        batch[`rooms/${currentRoomCode}/gameState/firstRound`] = false;
        batch[`rooms/${currentRoomCode}/gameState/currentRound`] = state.currentRound + 1;
        batch[`rooms/${currentRoomCode}/gameState/timerStamp`] = Date.now();
        batch[`rooms/${currentRoomCode}/gameState/rule10Log`] = logMsg;
        update(ref(db), batch);
    }
}

function initializeTurnCountdown(state) {
    killTurnCountdown();
    const stamp = state.timerStamp || Date.now();
    const elapsed = Math.floor((Date.now() - stamp) / 1000);
    let secondsRemaining = Math.max(0, 15 - elapsed);

    blitzTimerInterval = setInterval(() => {
        secondsRemaining--;
        let percentage = (secondsRemaining / 15) * 100;
        if (timerProgressFluid) {
            timerProgressFluid.style.width = `${percentage}%`;
            timerProgressFluid.style.backgroundColor = secondsRemaining <= 4 ? "var(--neon-red)" : "var(--neon-blue)";
        }

        if (secondsRemaining <= 0) {
            killTurnCountdown();
            const activePlayerId = state.playOrder[state.activeTurnIndex];
            const allRealPlayers = Object.keys(cachedPlayersList);
            if (localPlayerId === activePlayerId || localPlayerId === allRealPlayers[0]) {
                executeAutoPlayFallback(activePlayerId, state);
            }
        }
    }, 1000);
}

function killTurnCountdown() {
    if (blitzTimerInterval) {
        clearInterval(blitzTimerInterval);
        blitzTimerInterval = null;
    }
}

function executeAutoPlayFallback(playerId, state) {
    const hand = cachedPlayersList[playerId]?.hand || [];
    if (hand.length === 0) return;

    let legalIndices = [];
    for (let i = 0; i < hand.length; i++) {
        if (isCardMoveLegal(hand[i], hand, state)) legalIndices.push(i);
    }
    let fallbackIndex = legalIndices.length > 0 ? legalIndices[0] : 0;
    playCard(fallbackIndex, playerId, hand, state);
}

/* ==========================================================================
   NETWORK ENGINE ROUTING INTERFACE
   ========================================================================== */

function connectRoomListener(roomCode) {
    currentRoomCode = roomCode;
    displayRoomId.innerText = `ROOM CODE: ${roomCode}`;
    
    stopPlayersListener = onValue(ref(db, `rooms/${roomCode}`), (snapshot) => {
        const rootData = snapshot.val();
        if (!rootData) {
            handleExitNavigation();
            return;
        }

        cachedPlayersList = rootData.players || {};
        const playerIds = Object.keys(cachedPlayersList);
        
        countLbl.innerText = playerIds.length;
        playerList.innerHTML = "";
        playerIds.forEach(id => {
            const li = document.createElement('li');
            li.innerHTML = `<span>👤 ${cachedPlayersList[id].playerName}</span> 
                            <small style="color:var(--gold);">${id === playerIds[0] ? '👑 Host' : 'Guest'}</small>`;
            playerList.appendChild(li);
        });

        if (localPlayerId === playerIds[0]) {
            leaderControls.classList.remove('hidden');
            if (playerIds.length === 4) {
                startRealGameBtn.removeAttribute("disabled");
            } else {
                startRealGameBtn.setAttribute("disabled", "true");
            }
        } else {
            leaderControls.classList.add('hidden');
        }

        if (localPlayerId && cachedPlayersList[localPlayerId]) {
            landingScreen.classList.add('hidden');
            registerScreen.classList.add('hidden');
            if (rootData.gameState) {
                lobbyScreen.classList.add('hidden');
                resultsScreen.classList.add('hidden');
                gameScreen.classList.remove('hidden');
                renderActiveGameBoard(rootData.gameState, cachedPlayersList[localPlayerId]?.hand || []);
            } else {
                lobbyScreen.classList.remove('hidden');
                gameScreen.classList.add('hidden');
                resultsScreen.classList.add('hidden');
            }
        } else {
            handleExitNavigation();
        }

        if (rootData.gameState && rootData.gameState.status !== "GAMEOVER") {
            if (rootData.gameState.activeTurnIndex !== 999) {
                initializeTurnCountdown(rootData.gameState);
            }
        } else if (rootData.gameState && rootData.gameState.status === "GAMEOVER") {
            killTurnCountdown();
            renderTournamentPodium(rootData.gameState);
        }
    });
}

function renderTournamentPodium(gameState) {
    gameScreen.classList.add('hidden');
    resultsScreen.classList.remove('hidden');
    podiumRankingBoard.innerHTML = "";

    (gameState.results || []).forEach((id, index) => {
        const pName = cachedPlayersList[id]?.playerName || "Unknown Challenger";
        const div = document.createElement('div');
        div.className = `podium-slot rank-${index + 1}`;
        div.innerHTML = `<span>#${index + 1}</span> <strong>${pName}</strong> <small style="margin-left:auto; color:var(--neon-green)">SUCCESSFULLY ESCAPED</small>`;
        podiumRankingBoard.appendChild(div);
    });
}

async function leaveActiveTableRoute() {
    killTurnCountdown();
    if (localPlayerId && currentRoomCode) {
        const roomRef = ref(db, `rooms/${currentRoomCode}`);
        const snap = await get(roomRef);
        
        if (snap.exists()) {
            const data = snap.val();
            const allPlayers = data.players || {};
            const playerIds = Object.keys(allPlayers);
            
            // If it's an active match, update the rotation state variables seamlessly
            if (data.gameState && data.gameState.status === "PLAYING") {
                let currentPlayOrder = data.gameState.playOrder || [];
                let currentResults = data.gameState.results || [];

                // 1. Filter out the leaving player from the play order matrix.
                //    NOTE: we deliberately do NOT push the leaving player into
                //    `currentResults`. `results` is also used to render the
                //    final podium ("SUCCESSFULLY ESCAPED") and to decide when the
                //    match is over (currentResults.length >= threshold), so
                //    treating an abandon as a "finish" falsely credited quitters
                //    with a podium spot and could end the match prematurely.
                //    Removing them from playOrder is enough - the "find next
                //    player" loops elsewhere already skip anyone not present
                //    in playOrder.
                const updatedPlayOrder = currentPlayOrder.filter(id => id !== localPlayerId);

                // 2. Was it this leaving player's turn, before anyone has played
                //    a single card yet (Rule 5: opening lead must be Ace of Spades)?
                //    If so, that unique card just vanished from the game forever
                //    along with their hand, so nobody could ever legally open the
                //    round again. Relax the opening-lead requirement so play can
                //    continue normally, exactly like the start of any later trick.
                const wasOpeningLeadStillPending = data.gameState.firstRound &&
                    (!data.gameState.tableCards || data.gameState.tableCards.length === 0) &&
                    currentPlayOrder[data.gameState.activeTurnIndex] === localPlayerId;

                // 3. Figure out whose turn it should be by ID, not by array
                //    position. Re-deriving the active player's ID first and
                //    then finding their new index is safe even after multiple
                //    players have already left (pure array-index math like
                //    `index % newLength` breaks down the moment more than one
                //    seat has been removed, since every removal shifts every
                //    later index - that was the cause of both remaining
                //    players getting stuck waiting on a player who already left).
                const activePlayerIdBeforeLeave = currentPlayOrder[data.gameState.activeTurnIndex];
                let nextActivePlayerId;

                if (activePlayerIdBeforeLeave === localPlayerId) {
                    // It was the leaving player's turn - hand it to the next
                    // still-seated, not-yet-finished player after them.
                    nextActivePlayerId = null;
                    const startPos = currentPlayOrder.indexOf(localPlayerId);
                    for (let i = 1; i <= currentPlayOrder.length; i++) {
                        const candidateId = currentPlayOrder[(startPos + i) % currentPlayOrder.length];
                        if (candidateId !== localPlayerId &&
                            updatedPlayOrder.includes(candidateId) &&
                            !currentResults.includes(candidateId)) {
                            nextActivePlayerId = candidateId;
                            break;
                        }
                    }
                } else {
                    // Someone else's turn - it stays their turn, just re-locate
                    // them in the shortened order.
                    nextActivePlayerId = activePlayerIdBeforeLeave;
                }

                let nextTurnIndex = nextActivePlayerId ? updatedPlayOrder.indexOf(nextActivePlayerId) : 0;
                if (nextTurnIndex === -1) nextTurnIndex = 0;

                // If the player who was actively winning this in-progress trick
                // is the one leaving, hand the "highest card" lead to whoever
                // takes over next, so the next trick starts from a valid seat.
                let nextHighestCardPlayerId = data.gameState.highestCardPlayerId;
                if (nextHighestCardPlayerId === localPlayerId) {
                    nextHighestCardPlayerId = nextActivePlayerId || updatedPlayOrder[0] || null;
                }

                // Push synchronized updates directly to the database batch sequence
                let disconnectUpdates = {};
                disconnectUpdates[`rooms/${currentRoomCode}/players/${localPlayerId}`] = null; // Wipe player seat data
                disconnectUpdates[`rooms/${currentRoomCode}/gameState/playOrder`] = updatedPlayOrder;
                disconnectUpdates[`rooms/${currentRoomCode}/gameState/results`] = currentResults;
                disconnectUpdates[`rooms/${currentRoomCode}/gameState/activeTurnIndex`] = nextTurnIndex;
                disconnectUpdates[`rooms/${currentRoomCode}/gameState/highestCardPlayerId`] = nextHighestCardPlayerId;
                disconnectUpdates[`rooms/${currentRoomCode}/gameState/timerStamp`] = Date.now();
                disconnectUpdates[`rooms/${currentRoomCode}/gameState/rule10Log`] = `Player left the arena!`;

                // If the leaving player had already thrown a card into the
                // CURRENT unfinished trick, that card is now stuck on the
                // table forever with no way to resolve normally (it can never
                // be "picked up" by anyone). Simplest safe fix: wipe the
                // in-progress trick and let the next active player lead fresh.
                const leavingPlayerWasInCurrentTrick = (data.gameState.tableCards || [])
                    .some(item => item.playedBy === localPlayerId);
                if (leavingPlayerWasInCurrentTrick && !wasOpeningLeadStillPending) {
                    disconnectUpdates[`rooms/${currentRoomCode}/gameState/tableCards`] = [];
                    disconnectUpdates[`rooms/${currentRoomCode}/gameState/currentSuit`] = "ANY";
                    disconnectUpdates[`rooms/${currentRoomCode}/gameState/currentHighestValue`] = -1;
                    disconnectUpdates[`rooms/${currentRoomCode}/gameState/rule10Log`] = `Player left mid-trick - table cleared, fresh lead!`;
                }

                if (wasOpeningLeadStillPending && updatedPlayOrder.length > 0) {
                    disconnectUpdates[`rooms/${currentRoomCode}/gameState/firstRound`] = false;
                    disconnectUpdates[`rooms/${currentRoomCode}/gameState/currentSuit`] = "ANY";
                    disconnectUpdates[`rooms/${currentRoomCode}/gameState/rule10Log`] = `Ace of Spades holder left before opening - any card may lead now!`;
                }

                if (stopPlayersListener) { stopPlayersListener(); stopPlayersListener = null; }
                await update(ref(db), disconnectUpdates);

                // If no real human players are left, destroy the room entirely
                if (updatedPlayOrder.length === 0) {
                    await remove(roomRef);
                }
            } else {
                // If still in the lobby, exit normally
                if (playerIds.length <= 1) {
                    if (stopPlayersListener) { stopPlayersListener(); stopPlayersListener = null; }
                    await remove(roomRef);
                } else {
                    if (stopPlayersListener) { stopPlayersListener(); stopPlayersListener = null; }
                    await remove(ref(db, `rooms/${currentRoomCode}/players/${localPlayerId}`));
                }
            }
        }
    }
    handleExitNavigation();
}

function handleExitNavigation() {
    killTurnCountdown();
    if (stopPlayersListener) { stopPlayersListener(); stopPlayersListener = null; }
    lobbyScreen.classList.add('hidden');
    gameScreen.classList.add('hidden');
    resultsScreen.classList.add('hidden');
    registerScreen.classList.add('hidden');
    landingScreen.classList.remove('hidden');
    currentRoomCode = "";
}

/* ==========================================================================
   DOM MATRIX BINDINGS INTERFACES
   ========================================================================== */

if (enterGameBtn) {
    enterGameBtn.addEventListener('click', () => {
        landingScreen.classList.add('hidden');
        registerScreen.classList.remove('hidden');
    });
}

function revertToWelcomePage() {
    registerScreen.classList.add('hidden');
    landingScreen.classList.remove('hidden');
}

if (navBackHomeLink) navBackHomeLink.addEventListener('click', revertToWelcomePage);
if (regBackBtn) regBackBtn.addEventListener('click', revertToWelcomePage);

createRoomBtn.addEventListener('click', async () => {
    const name = usernameInput.value.trim();
    if (!name) return alert("Enter your profile name first!");
    await ensureAuthReady();

    let generatedCode = getRoomId();
    while ((await get(ref(db, `rooms/${generatedCode}`))).exists()) {
        generatedCode = getRoomId();
    }

    const newPlayerSeatRef = push(ref(db, `rooms/${generatedCode}/players`));
    localPlayerId = newPlayerSeatRef.key;
    sessionStorage.setItem("thullu_player_id", localPlayerId);

    await set(newPlayerSeatRef, { playerName: name, timestamp: Date.now() });
    connectRoomListener(generatedCode);
});

joinBtn.addEventListener('click', async () => {
    const name = usernameInput.value.trim();
    const code = roomIdInput.value.trim().toUpperCase();
    if (!name) return alert("Enter profile name first!");
    if (code.length !== 6) return alert("Enter valid 6-character room code!");
    await ensureAuthReady();

    const roomSnapshot = await get(ref(db, `rooms/${code}`));
    if (!roomSnapshot.exists()) return alert("Active table code not found!");

    const currentPlayers = roomSnapshot.val().players || {};
    if (Object.keys(currentPlayers).length >= 4) return alert("Table is full! Limit 4 players.");
    if (roomSnapshot.val().gameState) return alert("Match already in progress!");

    const newPlayerSeatRef = push(ref(db, `rooms/${code}/players`));
    localPlayerId = newPlayerSeatRef.key;
    sessionStorage.setItem("thullu_player_id", localPlayerId);

    await set(newPlayerSeatRef, { playerName: name, timestamp: Date.now() });
    connectRoomListener(code);
});

leaveRoomBtn.addEventListener('click', leaveActiveTableRoute);
inGameLeaveBtn.addEventListener('click', leaveActiveTableRoute);
returnMainMenuBtn.addEventListener('click', handleExitNavigation);
startRealGameBtn.addEventListener('click', () => handleGameInitialization(cachedPlayersList));

if (devForgeNavBtn && devModalOverlay && closeDevModalBtn) {
    devForgeNavBtn.addEventListener('click', (e) => {
        e.preventDefault();
        devModalOverlay.classList.remove('hidden-modal');
    });

    closeDevModalBtn.addEventListener('click', () => {
        devModalOverlay.classList.add('hidden-modal');
    });

    devModalOverlay.addEventListener('click', (e) => {
        if (e.target === devModalOverlay) {
            devModalOverlay.classList.add('hidden-modal');
        }
    });
}

function renderActiveGameBoard(state, localHand) {
    const activePlayerId = state.playOrder[state.activeTurnIndex];
    const isMyTurn = (activePlayerId === localPlayerId);

    if (state.activeTurnIndex === 999) {
        turnIndicator.innerText = "CLEARING TRICK MAT FRAMEWORK...";
        turnIndicator.style.color = "var(--gold)";
    } else {
        turnIndicator.innerText = isMyTurn ? "YOUR TURN!" : `WAITING FOR ${cachedPlayersList[activePlayerId]?.playerName.toUpperCase() || 'OPPONENT'}...`;
        turnIndicator.style.color = isMyTurn ? "var(--neon-green)" : "var(--gold)";
    }
    
    infoSuit.innerText = state.currentSuit;
    infoVal.innerText = state.currentHighestValue === -1 ? "None" : (state.currentHighestValue === 14 ? "Ace (14)" : state.currentHighestValue);
    handCountLbl.innerText = localHand.length;

    if (state.rule10Log) {
        rule10Alert.innerText = state.rule10Log;
        rule10Alert.classList.remove('hidden');
    } else {
        rule10Alert.classList.add('hidden');
    }

    const enemyIds = state.playOrder.filter(id => id !== localPlayerId);
    const uiPositions = [
        { badge: document.querySelector('.position-left .player-badge'), tray: document.getElementById('left-cards-count') },
        { badge: document.querySelector('.position-top .player-badge'), tray: document.getElementById('top-cards-count') },
        { badge: document.querySelector('.position-right .player-badge'), tray: document.getElementById('right-cards-count') }
    ];

    uiPositions.forEach(p => { p.badge.innerText = "Empty Seat"; p.tray.innerHTML = ""; });

    enemyIds.forEach((id, index) => {
    if (index < uiPositions.length) {
        const playerObj = cachedPlayersList[id];
        
        if (playerObj) {
            // Player is active in the room - render normally
            const enemyHandSize = playerObj.hand ? playerObj.hand.length : 0;
            uiPositions[index].badge.innerText = `👤 ${playerObj.playerName} (${enemyHandSize})`;
            uiPositions[index].badge.style.color = (state.playOrder[state.activeTurnIndex] === id) ? "var(--gold)" : "white";
            
            uiPositions[index].tray.innerHTML = ""; // Clear old cards before appending fresh ones
            for (let c = 0; c < enemyHandSize; c++) {
                const hiddenCardDiv = document.createElement('div');
                hiddenCardDiv.className = "mini-card-back";
                uiPositions[index].tray.appendChild(hiddenCardDiv);
            }
        } else {
            /* 🛠️ ADDED: If the player has left, instantly clear their seat visually! */
            uiPositions[index].badge.innerText = "Empty Seat";
            uiPositions[index].badge.style.color = "rgba(255, 255, 255, 0.4)"; // Fades out text color
            uiPositions[index].tray.innerHTML = ""; // Instantly deletes the red card decks
        }
    }
});

    playedCardsZone.innerHTML = "";
    (state.tableCards || []).forEach(item => {
        const pName = cachedPlayersList[item.playedBy]?.playerName || "Player";
        const isRed = (item.card.suit === "Hearts" || item.card.suit === "Diamonds");
        playedCardsZone.innerHTML += `
            <div style="text-align:center;">
                <small style="display:block;margin-bottom:4px;color:#fff;font-weight:600;">${pName}</small>
                <div class="card-item ${isRed ? 'red' : ''}">
                    <div>${item.card.name}</div>
                    <div class="card-label">${suitSymbols[item.card.suit]}</div>
                    <div class="card-suit-icon">${suitSymbols[item.card.suit]}</div>
                </div>
            </div>`;
    });

    myCardsContainer.innerHTML = "";
    localHand.forEach((card, index) => {
        const isRed = (card.suit === "Hearts" || card.suit === "Diamonds");
        const legal = (state.activeTurnIndex !== 999) && isMyTurn && isCardMoveLegal(card, localHand, state);
        
        const cardDiv = document.createElement('div');
        cardDiv.className = `card-item ${isRed ? 'red' : ''} ${legal ? 'playable' : ''}`;
        cardDiv.innerHTML = `
            <div>${card.name}</div>
            <div class="card-label">${suitSymbols[card.suit]}</div>
            <div class="card-suit-icon">${suitSymbols[card.suit]}</div>`;
        
        if (legal) {
            cardDiv.addEventListener('click', () => playCard(index, localPlayerId, localHand, state));
        }
        myCardsContainer.appendChild(cardDiv);
    });
}
// NOTE: leaveRoomBtn and inGameLeaveBtn are already bound once, above in the
// "DOM MATRIX BINDINGS INTERFACES" section. This file previously bound them
// a *second* time here, which meant every click ran leaveActiveTableRoute()
// twice concurrently - two overlapping reads/writes racing against each
// other. That duplicate binding has been removed.