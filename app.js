const INITIAL_BALANCE = 1000;

let matches = [];
let selectedSport = "All";
let searchQuery = "";
let betMode = "single"; // "single" | "parlay"
let slip = [];
let balance = Number(localStorage.getItem("betplus_balance")) || INITIAL_BALANCE;
let myBets = JSON.parse(localStorage.getItem("betplus_bets") || "[]");

// DOM Elements
const balanceAmountEl = document.getElementById("balanceAmount");
const matchesListEl = document.getElementById("matchesList");
const slipItemsEl = document.getElementById("slipItems");
const slipCountEl = document.getElementById("slipCount");
const myBetsCountEl = document.getElementById("myBetsCount");
const totalOddsEl = document.getElementById("totalOdds");
const potentialReturnEl = document.getElementById("potentialReturn");
const stakeInputEl = document.getElementById("stakeInput");
const placeBetBtn = document.getElementById("placeBetBtn");
const slipMessageEl = document.getElementById("slipMessage");
const myBetsModal = document.getElementById("myBetsModal");
const myBetsListEl = document.getElementById("myBetsList");

async function init() {
  try {
    const res = await fetch("./matches.json");
    matches = await res.json();
  } catch (err) {
    matchesListEl.innerHTML = `<p class="empty-state">Could not load matches.json. Serve this folder with a local server or GitHub Pages.</p>`;
  }

  bindEvents();
  renderBalance();
  renderMatches();
  renderSlip();
  renderMyBetsCount();
}

function bindEvents() {
  document.getElementById("sportTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab");
    if (!btn) return;
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    btn.classList.add("active");
    selectedSport = btn.dataset.sport;
    renderMatches();
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderMatches();
  });

  document.getElementById("modeSingleBtn").addEventListener("click", () => {
    betMode = "single";
    updateModeUI();
  });

  document.getElementById("modeParlayBtn").addEventListener("click", () => {
    betMode = "parlay";
    updateModeUI();
  });

  document.getElementById("clearSlipBtn").addEventListener("click", () => {
    slip = [];
    slipMessageEl.textContent = "";
    renderMatches();
    renderSlip();
  });

  stakeInputEl.addEventListener("input", renderSlip);
  placeBetBtn.addEventListener("click", placeBet);

  document.getElementById("resetBalanceBtn").addEventListener("click", () => {
    balance = INITIAL_BALANCE;
    saveState();
    renderBalance();
  });

  document.getElementById("myBetsBtn").addEventListener("click", () => {
    renderMyBets();
    myBetsModal.classList.remove("hidden");
  });

  document.getElementById("closeModalBtn").addEventListener("click", () => {
    myBetsModal.classList.add("hidden");
  });

  myBetsModal.addEventListener("click", (e) => {
    if (e.target === myBetsModal) myBetsModal.classList.add("hidden");
  });
}

function updateModeUI() {
  document.getElementById("modeSingleBtn").classList.toggle("active", betMode === "single");
  document.getElementById("modeParlayBtn").classList.toggle("active", betMode === "parlay");
  renderSlip();
}

function renderBalance() {
  balanceAmountEl.textContent = `$${balance.toFixed(2)}`;
}

function renderMyBetsCount() {
  myBetsCountEl.textContent = myBets.length;
}

function renderMatches() {
  const filtered = matches.filter((m) => {
    const sportOk = selectedSport === "All" || m.sport === selectedSport;
    const text = `${m.home} ${m.away} ${m.league}`.toLowerCase();
    return sportOk && text.includes(searchQuery);
  });

  if (!filtered.length) {
    matchesListEl.innerHTML = `<p class="empty-state">No matches found.</p>`;
    return;
  }

  matchesListEl.innerHTML = filtered
    .map((m) => {
      const keys = Object.keys(m.odds);
      const oddsHtml = keys
        .map((key) => {
          const isSelected = slip.some((s) => s.matchId === m.id && s.pick === key);
          return `
            <button
              class="odd-btn ${isSelected ? "selected" : ""}"
              onclick="toggleSelection('${m.id}', '${key}')"
            >
              <span>${key}</span>
              <span class="odd-val">${m.odds[key].toFixed(2)}</span>
            </button>
          `;
        })
        .join("");

      return `
        <article class="match-card">
          <div class="match-meta">
            <span>${m.sport} • ${m.league}</span>
            <span class="${m.isLive ? "live-badge" : ""}">${m.status}</span>
          </div>
          <div class="teams">
            <span>${m.home} vs ${m.away}</span>
            ${m.score ? `<span class="score">${m.score}</span>` : ""}
          </div>
          <div class="odds-row ${keys.length === 2 ? "two-way" : ""}">
            ${oddsHtml}
          </div>
        </article>
      `;
    })
    .join("");
}

window.toggleSelection = function (matchId, pick) {
  const match = matches.find((m) => m.id === matchId);
  if (!match) return;

  const existingIndex = slip.findIndex((s) => s.matchId === matchId);
  if (existingIndex !== -1 && slip[existingIndex].pick === pick) {
    slip.splice(existingIndex, 1);
  } else {
    const item = {
      matchId: match.id,
      label: `${match.home} vs ${match.away}`,
      pick,
      odds: match.odds[pick],
    };
    if (existingIndex !== -1) {
      slip[existingIndex] = item;
    } else {
      slip.push(item);
    }
  }

  slipMessageEl.textContent = "";
  renderMatches();
  renderSlip();
};

function renderSlip() {
  slipCountEl.textContent = slip.length;

  if (!slip.length) {
    slipItemsEl.innerHTML = `<p class="empty-state">Click any odds button to add a selection.</p>`;
    totalOddsEl.textContent = "1.00";
    potentialReturnEl.textContent = "$0.00";
    placeBetBtn.disabled = true;
    return;
  }

  slipItemsEl.innerHTML = slip
    .map(
      (s) => `
        <div class="slip-item">
          <div>
            <strong>${s.label}</strong>
            <small>Pick: ${s.pick} @ ${s.odds.toFixed(2)}</small>
          </div>
          <button class="btn-ghost" onclick="toggleSelection('${s.matchId}', '${s.pick}')">&times;</button>
        </div>
      `
    )
    .join("");

  const stake = Math.max(0, Number(stakeInputEl.value) || 0);
  let totalOdds = 1;
  let potential = 0;

  if (betMode === "parlay") {
    totalOdds = slip.reduce((acc, s) => acc * s.odds, 1);
    potential = stake * totalOdds;
  } else {
    totalOdds = slip.reduce((acc, s) => acc + s.odds, 0);
    potential = slip.reduce((acc, s) => acc + stake * s.odds, 0);
  }

  totalOddsEl.textContent = totalOdds.toFixed(2);
  potentialReturnEl.textContent = `$${potential.toFixed(2)}`;
  placeBetBtn.disabled = stake <= 0;
}

function placeBet() {
  const stake = Number(stakeInputEl.value) || 0;
  const totalStake = betMode === "parlay" ? stake : stake * slip.length;

  if (stake <= 0) return;
  if (totalStake > balance) {
    slipMessageEl.style.color = "var(--danger)";
    slipMessageEl.textContent = "Insufficient play-money balance.";
    return;
  }

  const totalOdds =
    betMode === "parlay"
      ? slip.reduce((acc, s) => acc * s.odds, 1)
      : slip.reduce((acc, s) => acc + s.odds, 0);

  const potentialReturn =
    betMode === "parlay"
      ? stake * totalOdds
      : slip.reduce((acc, s) => acc + stake * s.odds, 0);

  balance -= totalStake;
  myBets.unshift({
    id: `BP-${Date.now().toString().slice(-6)}`,
    mode: betMode.toUpperCase(),
    selections: [...slip],
    stake: totalStake,
    potentialReturn,
    placedAt: new Date().toLocaleString(),
  });

  saveState();
  slip = [];
  slipMessageEl.style.color = "var(--accent)";
  slipMessageEl.textContent = "Bet placed successfully!";

  renderBalance();
  renderMatches();
  renderSlip();
  renderMyBetsCount();
}

function renderMyBets() {
  if (!myBets.length) {
    myBetsListEl.innerHTML = `<p class="empty-state">No bets placed yet.</p>`;
    return;
  }

  myBetsListEl.innerHTML = myBets
    .map(
      (b) => `
        <div class="ticket-card">
          <header>
            <span>${b.id} (${b.mode})</span>
            <span class="highlight">Stake: $${b.stake.toFixed(2)}</span>
          </header>
          ${b.selections
            .map((s) => `<div>${s.label} — <strong>${s.pick} @ ${s.odds.toFixed(2)}</strong></div>`)
            .join("")}
          <small style="display:block; margin-top:0.4rem; color:var(--muted);">
            Potential Return: $${b.potentialReturn.toFixed(2)} • ${b.placedAt}
          </small>
        </div>
      `
    )
    .join("");
}

function saveState() {
  localStorage.setItem("betplus_balance", balance.toFixed(2));
  localStorage.setItem("betplus_bets", JSON.stringify(myBets));
}

init();
