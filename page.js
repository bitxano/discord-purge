(() => {
  const API = `${location.origin}/api/v9`;
  let capturedToken = null;
  let capturedSuperProperties = null;
  let aborted = false;
  let busy = false;

  function captureHeaders(headers) {
    if (!headers) return;
    let auth = null;
    let props = null;
    if (typeof headers.get === "function") {
      auth = headers.get("authorization");
      props = headers.get("x-super-properties");
    } else if (Array.isArray(headers)) {
      for (const pair of headers) {
        const key = String(pair[0] || "").toLowerCase();
        if (key === "authorization") auth = pair[1];
        if (key === "x-super-properties") props = pair[1];
      }
    } else if (typeof headers === "object") {
      for (const key of Object.keys(headers)) {
        const lower = key.toLowerCase();
        if (lower === "authorization") auth = headers[key];
        if (lower === "x-super-properties") props = headers[key];
      }
    }
    if (auth) capturedToken = auth;
    if (props) capturedSuperProperties = props;
  }

  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      if (typeof Request !== "undefined" && input instanceof Request) {
        captureHeaders(input.headers);
      }
      if (init && init.headers) captureHeaders(init.headers);
    } catch {}
    return originalFetch.apply(this, arguments);
  };

  const originalSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    try {
      const key = String(name).toLowerCase();
      if (key === "authorization" && value) capturedToken = value;
      if (key === "x-super-properties" && value) capturedSuperProperties = value;
    } catch {}
    return originalSetHeader.apply(this, arguments);
  };

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function tokenFromWebpack() {
    let token = null;
    try {
      const chunk = window.webpackChunkdiscord_app;
      if (!chunk) return null;
      chunk.push([
        [Symbol()],
        {},
        (req) => {
          if (!req || !req.c) return;
          for (const mod of Object.values(req.c)) {
            try {
              const exp = mod && mod.exports;
              if (!exp || exp === window) continue;
              if (typeof exp.getToken === "function") {
                token = exp.getToken();
                if (token) return;
              }
              if (exp.default && typeof exp.default.getToken === "function") {
                token = exp.default.getToken();
                if (token) return;
              }
              for (const key of Object.keys(exp)) {
                const val = exp[key];
                if (
                  val &&
                  typeof val.getToken === "function" &&
                  val[Symbol.toStringTag] !== "IntlMessagesProxy"
                ) {
                  token = val.getToken();
                  if (token) return;
                }
              }
            } catch {}
          }
        }
      ]);
      chunk.pop();
    } catch {}
    return token;
  }

  function getToken() {
    return capturedToken || tokenFromWebpack();
  }

  async function waitForToken() {
    const start = Date.now();
    while (Date.now() - start < 20000) {
      const token = getToken();
      if (token) return token;
      await sleep(200);
    }
    throw new Error("Não foi possível ler a sessão do Discord. Recarregue a página.");
  }

  function reply(id, payload) {
    window.postMessage({ source: "dbd-page", id, ...payload }, "*");
  }

  async function api(path, options = {}) {
    const token = await waitForToken();
    const headers = { Authorization: token };
    if (capturedSuperProperties) headers["X-Super-Properties"] = capturedSuperProperties;
    while (true) {
      if (options.abortable && aborted) {
        const error = new Error("stopped");
        error.code = "stopped";
        throw error;
      }
      const res = await originalFetch(`${API}${path}`, {
        method: options.method || "GET",
        headers,
        credentials: "include"
      });
      if (res.status === 429) {
        let wait = 1000;
        try {
          const body = await res.clone().json();
          if (body && body.retry_after) wait = Number(body.retry_after) * 1000;
        } catch {}
        const headerWait = Number(res.headers.get("retry-after"));
        if (headerWait) wait = headerWait * 1000;
        await sleep(wait + 80);
        continue;
      }
      res._remaining = res.headers.get("x-ratelimit-remaining");
      res._resetAfter = res.headers.get("x-ratelimit-reset-after");
      return res;
    }
  }

  async function pace(res) {
    if (res && res._remaining === "0" && res._resetAfter) {
      await sleep(Number(res._resetAfter) * 1000 + 50);
      return;
    }
    await sleep(140);
  }

  function avatarUrl(user) {
    if (!user) return "https://cdn.discordapp.com/embed/avatars/0.png";
    if (user.avatar) {
      const ext = String(user.avatar).startsWith("a_") ? "gif" : "png";
      return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=80`;
    }
    const index =
      !user.discriminator || user.discriminator === "0"
        ? Number((BigInt(user.id) >> 22n) % 6n)
        : Number(user.discriminator) % 5;
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
  }

  function displayName(user) {
    if (!user) return "Desconhecido";
    return user.global_name || user.username || "Desconhecido";
  }

  function channelPreview(channel) {
    if (channel.type === 1) {
      const user = (channel.recipients && channel.recipients[0]) || null;
      return {
        name: displayName(user),
        avatar: avatarUrl(user),
        kind: "dm"
      };
    }
    const names = (channel.recipients || []).map(displayName);
    const name = channel.name || names.join(", ") || "Grupo";
    let avatar = "https://cdn.discordapp.com/embed/avatars/0.png";
    if (channel.icon) {
      avatar = `https://cdn.discordapp.com/channel-icons/${channel.id}/${channel.icon}.png?size=80`;
    } else if (channel.recipients && channel.recipients[0]) {
      avatar = avatarUrl(channel.recipients[0]);
    }
    return { name, avatar, kind: "group" };
  }

  async function scanChannel(id, channelId) {
    const meRes = await api("/users/@me");
    if (!meRes.ok) throw new Error("Sessão do Discord inválida.");
    const me = await meRes.json();

    const channelRes = await api(`/channels/${channelId}`);
    if (!channelRes.ok) throw new Error("Não foi possível abrir este chat.");
    const channel = await channelRes.json();
    if (channel.type !== 1 && channel.type !== 3) {
      throw new Error("Abra uma mensagem direta para limpar o chat.");
    }

    const preview = channelPreview(channel);
    reply(id, {
      event: "meta",
      result: {
        name: preview.name,
        avatar: preview.avatar,
        kind: preview.kind
      }
    });

    let before = null;
    let total = 0;
    const ownIds = [];

    while (true) {
      if (aborted) {
        const error = new Error("stopped");
        error.code = "stopped";
        throw error;
      }
      const query = before ? `?limit=100&before=${before}` : "?limit=100";
      const res = await api(`/channels/${channelId}/messages${query}`, { abortable: true });
      if (!res.ok) throw new Error("Não foi possível ler as mensagens deste chat.");
      const batch = await res.json();
      if (!Array.isArray(batch) || batch.length === 0) break;
      total += batch.length;
      for (const msg of batch) {
        if (msg && msg.author && msg.author.id === me.id) ownIds.push(msg.id);
      }
      before = batch[batch.length - 1].id;
      reply(id, {
        event: "progress",
        result: { phase: "scan", total, own: ownIds.length }
      });
      if (batch.length < 100) break;
      await pace(res);
    }

    return {
      name: preview.name,
      avatar: preview.avatar,
      kind: preview.kind,
      total,
      own: ownIds.length,
      ownIds
    };
  }

  async function deleteMessages(id, channelId, ids) {
    let deleted = 0;
    let skipped = 0;
    for (let i = 0; i < ids.length; i += 1) {
      if (aborted) break;
      const res = await api(`/channels/${channelId}/messages/${ids[i]}`, {
        method: "DELETE",
        abortable: true
      });
      if (res.status === 204 || res.status === 404) deleted += 1;
      else skipped += 1;
      reply(id, {
        event: "progress",
        result: {
          phase: "delete",
          deleted,
          skipped,
          done: deleted + skipped,
          total: ids.length
        }
      });
      await pace(res);
    }
    return {
      deleted,
      skipped,
      stopped: aborted,
      remaining: Math.max(ids.length - deleted - skipped, 0)
    };
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== "dbd-ui") return;

    if (data.type === "stop") {
      aborted = true;
      return;
    }

    if (busy) {
      aborted = true;
      const start = Date.now();
      while (busy && Date.now() - start < 8000) await sleep(40);
      if (busy) {
        reply(data.id, { ok: false, error: "Já existe uma operação em andamento." });
        return;
      }
    }

    busy = true;
    aborted = false;
    try {
      if (data.type === "scan") {
        const result = await scanChannel(data.id, data.channelId);
        reply(data.id, { ok: true, result });
      } else if (data.type === "delete") {
        const result = await deleteMessages(data.id, data.channelId, data.ids || []);
        reply(data.id, { ok: true, result });
      } else {
        reply(data.id, { ok: false, error: "Ação inválida." });
      }
    } catch (error) {
      if (error && error.code === "stopped") {
        reply(data.id, { ok: true, result: { stopped: true } });
      } else {
        reply(data.id, { ok: false, error: error.message || "Falha inesperada." });
      }
    } finally {
      busy = false;
    }
  });
})();
