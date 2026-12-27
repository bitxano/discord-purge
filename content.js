(() => {
  const DISCORD_ICON = `
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path fill="currentColor" d="M19.73 4.87a18.2 18.2 0 0 0-4.6-1.44c-.21.4-.4.8-.58 1.21-1.69-.25-3.4-.25-5.1 0-.18-.41-.37-.82-.59-1.2-1.6.27-3.14.75-4.6 1.43A19.04 19.04 0 0 0 .96 17.7a18.43 18.43 0 0 0 5.63 2.87c.46-.62.86-1.28 1.2-1.98-.65-.25-1.29-.55-1.9-.92.17-.12.32-.24.47-.37 3.58 1.7 7.7 1.7 11.28 0l.46.37c-.6.36-1.25.67-1.9.92.35.7.75 1.35 1.2 1.98 2.03-.63 3.94-1.6 5.64-2.87.47-4.87-.78-9.09-3.3-12.83ZM8.3 15.12c-1.1 0-2-1.02-2-2.27 0-1.24.88-2.26 2-2.26s2.02 1.02 2 2.26c0 1.25-.89 2.27-2 2.27Zm7.4 0c-1.1 0-2-1.02-2-2.27 0-1.24.88-2.26 2-2.26s2.02 1.02 2 2.26c0 1.25-.88 2.27-2 2.27Z"></path>
    </svg>
  `;

  const GITHUB_ICON = `
    <svg aria-hidden="true" viewBox="0 0 16 16">
      <path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"></path>
    </svg>
  `;

  const STAR_ICON = `
    <svg aria-hidden="true" viewBox="0 0 16 16">
      <path fill="currentColor" d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.75.75 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"></path>
    </svg>
  `;

  const REPO_URL = "https://github.com/bitxano/discord-purge";

  const state = {
    open: false,
    scanning: false,
    deleting: false,
    confirming: false,
    channelId: null,
    scan: null,
    requestId: null
  };

  function dmChannelId() {
    const match = location.pathname.match(/^\/channels\/@me\/(\d+)/);
    return match ? match[1] : null;
  }

  function findInboxButton() {
    const buttons = document.querySelectorAll('[role="button"][aria-label]');
    for (const button of buttons) {
      const label = (button.getAttribute("aria-label") || "").toLowerCase();
      if (
        label.includes("caixa de entrada") ||
        label === "inbox" ||
        label.includes("bandeja de entrada")
      ) {
        return button;
      }
    }
    return document.querySelector('[data-jump-section="global"][role="button"]');
  }

  function findDmTitle() {
    const nodes = document.querySelectorAll('[data-text-variant], [class*="title_"]');
    for (const node of nodes) {
      const text = (node.textContent || "").trim();
      if (text === "Mensagens diretas" || text === "Direct Messages") {
        return node.closest('[class*="title_"]') || node.parentElement;
      }
    }
    return null;
  }

  function createTrigger() {
    const button = document.createElement("button");
    button.id = "dbd-trigger";
    button.type = "button";
    button.title = "Limpar mensagens";
    button.setAttribute("aria-label", "Limpar mensagens");
    button.innerHTML = DISCORD_ICON;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      togglePanel();
    });
    return button;
  }

  function ensureTrigger() {
    const inbox = findInboxButton();
    let button = document.getElementById("dbd-trigger");
    if (inbox && inbox.parentElement) {
      if (!button) button = createTrigger();
      if (button.parentElement !== inbox.parentElement || button.nextElementSibling !== inbox) {
        inbox.parentElement.insertBefore(button, inbox);
      }
      return;
    }
    const title = findDmTitle();
    if (title && title.parentElement) {
      if (!button) button = createTrigger();
      if (button.parentElement !== title.parentElement) {
        title.parentElement.appendChild(button);
      }
    }
  }

  function panel() {
    return document.getElementById("dbd-panel");
  }

  function ensurePanel() {
    let root = panel();
    if (root) return root;
    root = document.createElement("div");
    root.id = "dbd-panel";
    root.className = "dbd-hidden";
    root.innerHTML = `
      <div class="dbd-person">
        <img class="dbd-avatar" alt="">
        <div class="dbd-meta">
          <div class="dbd-name">Chat</div>
          <div class="dbd-sub">Abra uma conversa</div>
        </div>
      </div>
      <div class="dbd-stats">
        <div class="dbd-stat"><span>No chat</span><strong class="dbd-total">0</strong></div>
        <div class="dbd-stat"><span>Suas mensagens</span><strong class="dbd-own">0</strong></div>
      </div>
      <div class="dbd-bar"><div></div></div>
      <div class="dbd-actions">
        <button class="dbd-btn dbd-btn-danger dbd-delete" type="button">Delete all</button>
        <button class="dbd-btn dbd-btn-ghost dbd-stop dbd-hidden" type="button">Parar</button>
        <button class="dbd-btn dbd-btn-ghost dbd-cancel dbd-hidden" type="button">Cancelar</button>
      </div>
      <div class="dbd-status"></div>
      <div class="dbd-empty">
        <strong>Abra um chat</strong>
        <span>Entre em uma conversa para ver e apagar as suas mensagens.</span>
      </div>
      <a class="dbd-repo" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">
        <span class="dbd-repo-line"></span>
        <span class="dbd-repo-row">
          ${GITHUB_ICON}
          <span class="dbd-repo-name">bitxano/discord-purge</span>
          <span class="dbd-stars">${STAR_ICON}<span class="dbd-star-count">0</span></span>
        </span>
      </a>
    `;
    document.body.appendChild(root);

    root.querySelector(".dbd-repo").addEventListener("click", (event) => {
      event.stopPropagation();
    });
    loadStars();

    root.querySelector(".dbd-delete").addEventListener("click", onDeleteClick);
    root.querySelector(".dbd-stop").addEventListener("click", () => {
      window.postMessage({ source: "dbd-ui", type: "stop" }, "*");
      setStatus("Parando...");
    });
    root.querySelector(".dbd-cancel").addEventListener("click", () => {
      state.confirming = false;
      render();
    });
    return root;
  }

  function setStatus(text) {
    const root = panel();
    if (root) root.querySelector(".dbd-status").textContent = text || "";
  }

  function setProgress(value) {
    const root = panel();
    if (!root) return;
    const width = Math.max(0, Math.min(100, value));
    root.querySelector(".dbd-bar > div").style.width = `${width}%`;
  }

  function placePanel() {
    const root = panel();
    const button = document.getElementById("dbd-trigger");
    if (!root || !button || root.classList.contains("dbd-hidden")) return;
    const rect = button.getBoundingClientRect();
    const gap = 8;
    const margin = 8;
    const width = root.offsetWidth;
    const height = root.offsetHeight;
    let left = rect.right - width;
    let top = rect.bottom + gap;
    if (left < margin) left = margin;
    if (left + width > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - width - margin);
    }
    if (top + height > window.innerHeight - margin) {
      top = rect.top - height - gap;
    }
    if (top < margin) top = margin;
    if (top + height > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - height - margin);
    }
    root.style.top = `${Math.round(top)}px`;
    root.style.left = `${Math.round(left)}px`;
  }

  async function loadStars() {
    try {
      const res = await fetch("https://api.github.com/repos/bitxano/discord-purge");
      if (!res.ok) return;
      const data = await res.json();
      const count = panel() && panel().querySelector(".dbd-star-count");
      if (count) count.textContent = String(data.stargazers_count ?? 0);
    } catch {}
  }

  function render() {
    const root = ensurePanel();
    const avatar = root.querySelector(".dbd-avatar");
    const name = root.querySelector(".dbd-name");
    const sub = root.querySelector(".dbd-sub");
    const total = root.querySelector(".dbd-total");
    const own = root.querySelector(".dbd-own");
    const del = root.querySelector(".dbd-delete");
    const stop = root.querySelector(".dbd-stop");
    const cancel = root.querySelector(".dbd-cancel");

    stop.classList.toggle("dbd-hidden", !state.scanning && !state.deleting);
    cancel.classList.toggle("dbd-hidden", !state.confirming);
    del.classList.toggle("dbd-hidden", state.deleting);

    root.classList.toggle("dbd-no-chat", !state.channelId);

    if (!state.channelId) {
      avatar.removeAttribute("src");
      name.textContent = "Abra um chat";
      sub.textContent = "Nenhuma conversa aberta";
      total.textContent = "0";
      own.textContent = "0";
      del.disabled = true;
      del.textContent = "Delete all";
      setProgress(0);
      setStatus("");
      placePanel();
      return;
    }

    if (state.scan) {
      avatar.src = state.scan.avatar;
      name.textContent = state.scan.name;
      sub.textContent = `${state.scan.total} mensagens com essa pessoa`;
      total.textContent = String(state.scan.total);
      own.textContent = String(state.scan.own);
    }

    if (state.scanning) {
      del.disabled = true;
      return;
    }

    if (state.deleting) {
      del.disabled = true;
      return;
    }

    if (state.confirming) {
      del.disabled = false;
      del.textContent = "Confirmar";
      return;
    }

    del.textContent = "Delete all";
    del.disabled = !state.scan || !state.scan.own;
    placePanel();
  }

  function send(type, payload) {
    const id = crypto.randomUUID();
    state.requestId = id;
    return new Promise((resolve, reject) => {
      function onMessage(event) {
        if (event.source !== window) return;
        const data = event.data;
        if (!data || data.source !== "dbd-page" || data.id !== id) return;
        if (data.event === "meta" && data.result) {
          state.scan = {
            ...(state.scan || { total: 0, own: 0, ownIds: [] }),
            ...data.result
          };
          render();
          return;
        }
        if (data.event === "progress" && data.result) {
          onProgress(data.result);
          return;
        }
        window.removeEventListener("message", onMessage);
        if (data.ok) resolve(data.result || {});
        else reject(new Error(data.error || "Falha na operação."));
      }
      window.addEventListener("message", onMessage);
      window.postMessage({ source: "dbd-ui", id, type, ...payload }, "*");
    });
  }

  function onProgress(progress) {
    if (progress.phase === "scan") {
      state.scan = {
        ...(state.scan || {}),
        total: progress.total,
        own: progress.own
      };
      const root = panel();
      if (root) {
        root.querySelector(".dbd-total").textContent = String(progress.total);
        root.querySelector(".dbd-own").textContent = String(progress.own);
        root.querySelector(".dbd-sub").textContent = `${progress.total} mensagens com essa pessoa`;
      }
      setStatus(`Lendo mensagens... ${progress.total}`);
      setProgress(0);
      return;
    }
    if (progress.phase === "delete") {
      const pct = progress.total ? (progress.done / progress.total) * 100 : 0;
      setProgress(pct);
      setStatus(`Apagando ${progress.done} de ${progress.total}`);
    }
  }

  async function startScan() {
    state.channelId = dmChannelId();
    state.scan = null;
    state.confirming = false;
    state.scanning = true;
    state.deleting = false;
    render();
    setStatus(state.channelId ? "Carregando chat..." : "");
    setProgress(0);
    if (!state.channelId) {
      state.scanning = false;
      render();
      return;
    }
    try {
      const result = await send("scan", { channelId: state.channelId });
      if (result.stopped) {
        setStatus("Leitura interrompida.");
      } else {
        state.scan = result;
        setStatus(result.own ? "Pronto para apagar as suas mensagens." : "Você não tem mensagens para apagar.");
        setProgress(result.total ? 100 : 0);
      }
    } catch (error) {
      setStatus(error.message);
    } finally {
      state.scanning = false;
      render();
    }
  }

  async function onDeleteClick() {
    if (!state.scan || !state.scan.own || state.scanning || state.deleting) return;
    if (!state.confirming) {
      state.confirming = true;
      setStatus(`Apagar ${state.scan.own} mensagens suas com ${state.scan.name}?`);
      render();
      return;
    }
    state.confirming = false;
    state.deleting = true;
    render();
    setStatus("Começando a apagar...");
    setProgress(0);
    try {
      const result = await send("delete", {
        channelId: state.channelId,
        ids: state.scan.ownIds
      });
      if (result.stopped) {
        setStatus(`Parado. ${result.deleted || 0} mensagens apagadas.`);
      } else {
        setStatus(`Pronto. ${result.deleted || 0} mensagens apagadas.`);
        setProgress(100);
      }
      await startScan();
    } catch (error) {
      state.deleting = false;
      setStatus(error.message);
      render();
    }
  }

  function togglePanel() {
    const root = ensurePanel();
    state.open = !state.open;
    root.classList.toggle("dbd-hidden", !state.open);
    if (state.open) {
      render();
      placePanel();
      startScan();
      loadStars();
    } else if (state.scanning || state.deleting) {
      window.postMessage({ source: "dbd-ui", type: "stop" }, "*");
    }
  }

  document.addEventListener("click", (event) => {
    if (!state.open) return;
    const root = panel();
    const button = document.getElementById("dbd-trigger");
    if (!root) return;
    if (root.contains(event.target) || (button && button.contains(event.target))) return;
    state.open = false;
    root.classList.add("dbd-hidden");
    if (state.scanning || state.deleting) {
      window.postMessage({ source: "dbd-ui", type: "stop" }, "*");
    }
  });

  window.addEventListener("resize", () => {
    if (state.open) placePanel();
  });

  let lastPath = location.pathname;
  setInterval(() => {
    ensureTrigger();
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      if (state.open && !state.deleting) startScan();
    }
    if (state.open) placePanel();
  }, 700);

  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      ensureTrigger();
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  ensureTrigger();
  ensurePanel();
})();
