(() => {
  const grid = document.querySelector("#coffee-grid");
  const leaderboard = document.querySelector("#leaderboard-list");
  const totalVotes = document.querySelector("#total-votes");
  const leadingCoffee = document.querySelector("#leading-coffee");
  const toastRegion = document.querySelector("#toast-region");
  const themeToggle = document.querySelector("#theme-toggle");
  const themeStorageKey = "coffeevote-theme";
  const staticDemo = document.documentElement.dataset.staticDemo === "true";
  const demoItemsNode = document.querySelector("#static-demo-items");
  const demoVotesKey = "coffeevote-demo-votes";
  const demoItems = staticDemo ? JSON.parse(demoItemsNode.textContent) : [];
  let coffees = [];
  let toastTimer;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

  function sortedCoffees(items) {
    return [...items].sort((a, b) => b.votes - a.votes || a.id - b.id);
  }

  function mergeCoffees(incoming) {
    const currentVotes = new Map(coffees.map((coffee) => [coffee.id, coffee.votes]));
    coffees = sortedCoffees(incoming.map((coffee) => ({
      ...coffee,
      votes: Math.max(coffee.votes, currentVotes.get(coffee.id) ?? 0),
    })));
    render();
  }

  function render() {
    const total = coffees.reduce((sum, coffee) => sum + coffee.votes, 0);
    const leader = coffees[0];
    totalVotes.textContent = total.toLocaleString();
    leadingCoffee.textContent = total && leader ? leader.name : "Waiting for votes";
    document.querySelector("#variety-count").innerHTML =
      `${coffees.length} <span>to explore</span>`;
    grid.setAttribute("aria-busy", "false");

    grid.innerHTML = coffees.map((coffee, index) => {
      const percent = total ? (coffee.votes / total) * 100 : 0;
      const isLeader = total > 0 && index === 0;
      const imagePath = staticDemo ? `./static/images/${escapeHtml(coffee.image)}` : `/static/images/${escapeHtml(coffee.image)}`;
      return `
        <article class="coffee-card${isLeader ? " is-leader" : ""}" data-coffee-id="${coffee.id}">
          <div class="card-image-wrap">
            <img class="coffee-image" src="${imagePath}" alt="${escapeHtml(coffee.name)} coffee" loading="lazy">
            <span class="rank-pill">#${index + 1} PICK</span>
            ${isLeader ? '<span class="popular-badge"><span aria-hidden="true">♛</span> MOST POPULAR</span>' : ""}
          </div>
          <div class="card-body">
            <div class="coffee-title-row">
              <h3>${escapeHtml(coffee.name)}</h3>
              ${isLeader ? '<span class="leader-trophy" aria-label="Current leader">🏆</span>' : ""}
            </div>
            <p class="coffee-description">${escapeHtml(coffee.description)}</p>
            <p class="coffee-note">${escapeHtml(coffee.note)}</p>
            <div class="vote-metrics">
              <span class="vote-count">${coffee.votes.toLocaleString()} <span>${coffee.votes === 1 ? "vote" : "votes"}</span></span>
              <span class="vote-percent">${percent.toFixed(0)}%</span>
            </div>
            <div class="progress-track" role="progressbar" aria-label="${escapeHtml(coffee.name)} share of votes" aria-valuenow="${percent.toFixed(0)}" aria-valuemin="0" aria-valuemax="100">
              <span class="progress-fill" style="--progress: ${percent}%"></span>
            </div>
            <button class="vote-button" type="button" data-vote-id="${coffee.id}" aria-label="Vote for ${escapeHtml(coffee.name)}">
              <span>Vote for ${escapeHtml(coffee.name)}</span><span class="vote-arrow" aria-hidden="true">↗</span>
            </button>
          </div>
        </article>`;
    }).join("");

    leaderboard.innerHTML = coffees.map((coffee, index) => {
      const percent = total ? (coffee.votes / total) * 100 : 0;
      return `
        <li class="leaderboard-row${total && index === 0 ? " is-first" : ""}" data-coffee-id="${coffee.id}">
          <span class="leader-rank">${String(index + 1).padStart(2, "0")}</span>
          <span class="leader-name">${escapeHtml(coffee.name)}${total && index === 0 ? '<span class="leader-crown" aria-label="Leader">♛</span>' : ""}</span>
          <span class="leader-bar"><span style="--progress: ${percent}%"></span></span>
          <span class="leader-votes">${coffee.votes.toLocaleString()} <small>${coffee.votes === 1 ? "vote" : "votes"}</small></span>
        </li>`;
    }).join("");
  }

  function notify(message, type = "success") {
    toastRegion.innerHTML = `<div class="toast toast-${type}"><span class="toast-icon" aria-hidden="true">${type === "success" ? "✓" : "!"}</span>${escapeHtml(message)}</div>`;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastRegion.innerHTML = "";
    }, 3200);
  }

  async function loadCoffees() {
    if (staticDemo) {
      try {
        const savedVotes = JSON.parse(localStorage.getItem(demoVotesKey) || "{}");
        if (!savedVotes || typeof savedVotes !== "object" || Array.isArray(savedVotes)) {
          throw new Error("Saved preview votes are invalid.");
        }
        mergeCoffees(demoItems.map((coffee) => ({
          ...coffee,
          votes: Number.isSafeInteger(savedVotes[coffee.id]) && savedVotes[coffee.id] >= 0
            ? savedVotes[coffee.id]
            : 0,
        })));
      } catch (error) {
        mergeCoffees(demoItems);
        notify("Could not read saved preview votes. This browser may block local storage.", "error");
      }
      return;
    }
    const response = await fetch("/items", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Could not load the coffee menu.");
    mergeCoffees(await response.json());
  }

  grid.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-vote-id]");
    if (!button) return;
    const itemId = button.dataset.voteId;
    if (staticDemo) {
      const updatedVotes = Object.fromEntries(coffees.map((coffee) => [coffee.id, coffee.votes]));
      updatedVotes[itemId] = (updatedVotes[itemId] || 0) + 1;
      try {
        localStorage.setItem(demoVotesKey, JSON.stringify(updatedVotes));
        mergeCoffees(coffees.map((coffee) => coffee.id === Number(itemId)
          ? { ...coffee, votes: updatedVotes[itemId] }
          : coffee));
        notify("Demo vote saved in this browser. Run Flask for shared SQLite voting.");
      } catch (_error) {
        notify("Could not save your demo vote because browser storage is unavailable.", "error");
      }
      return;
    }
    try {
      const response = await fetch(`/items/${encodeURIComponent(itemId)}/vote`, {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      const item = await response.json();
      if (!response.ok) throw new Error(item.error || "Your vote could not be recorded.");
      const current = coffees.find((coffee) => coffee.id === item.id);
      if (current) {
        mergeCoffees(coffees.map((coffee) => coffee.id === item.id
          ? { ...coffee, votes: Math.max(coffee.votes, item.votes) }
          : coffee));
      }
      notify(`Your vote for ${item.name} is in. Thanks for weighing in!`);
    } catch (error) {
      notify(error.message || "Something went wrong. Please try again.", "error");
    }
  });

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeToggle.setAttribute("aria-label", `Switch to ${theme === "dark" ? "light" : "dark"} mode`);
  }

  let savedTheme = "light";
  try {
    savedTheme = localStorage.getItem(themeStorageKey) || "light";
  } catch (_error) {
    savedTheme = "light";
  }
  setTheme(savedTheme === "dark" ? "dark" : "light");
  themeToggle.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try {
      localStorage.setItem(themeStorageKey, nextTheme);
    } catch (_error) {
      notify("Theme changed for this visit; browser storage is unavailable.", "error");
    }
  });

  document.querySelector("#current-year").textContent = new Date().getFullYear();
  loadCoffees().catch((error) => {
    grid.setAttribute("aria-busy", "false");
    grid.innerHTML = '<p class="loading-message load-error">The menu could not load. Please refresh to try again.</p>';
    leaderboard.innerHTML = '<li class="loading-message load-error">The leaderboard could not load.</li>';
    notify(error.message, "error");
  });

  if (!staticDemo) {
    window.setInterval(() => {
      loadCoffees().catch((error) => notify(error.message, "error"));
    }, 15000);
  }
})();
