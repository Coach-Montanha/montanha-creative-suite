// ==========================================================================
// MONTANHA CREATIVE — FRONTEND ORCHESTRATOR (100% REAL BACKEND INTEGRATION)
// ==========================================================================

function showHudToast(message) {
  let toast = document.getElementById("hud-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "hud-toast";
    toast.className = "hud-toast";
    document.body.appendChild(toast);
  }
  toast.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:#f59e0b;display:inline-block;flex-shrink:0;"></span> <span>${message}</span>`;
  toast.classList.add("show");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}
window.showHudToast = showHudToast;

// Navegação principal (sem Canvix)
function switchTab(viewId) {
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.getAttribute("data-view") === viewId);
  });
  document.querySelectorAll(".view-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `view-${viewId}`);
  });
  if (viewId === "media" || viewId === "hub") {
    loadMediaLibrary();
  }
}
window.switchTab = switchTab;

document.querySelectorAll(".nav-tab").forEach((tab) => {
  tab.addEventListener("click", () => switchTab(tab.getAttribute("data-view")));
});

function triggerDownload(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  if (filename) a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function postJson(url, body, signal) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false || data.status === "error") {
    throw new Error(data.error || `Servidor respondeu HTTP ${res.status}`);
  }
  return data;
}

// Busca Rápida Ctrl+K (sem Canvix)
document.getElementById("btn-quick-search")?.addEventListener("click", () => {
  const term = prompt("Ir para módulo (visao, video, photo, ia, midias):");
  if (!term) return;
  const t = term.toLowerCase();
  if (t.includes("vid")) switchTab("video");
  else if (t.includes("pho") || t.includes("fot") || t.includes("col")) switchTab("photo");
  else if (t.includes("ai") || t.includes("ia") || t.includes("tex")) switchTab("ai");
  else if (t.includes("mid") || t.includes("med") || t.includes("arq")) switchTab("media");
  else switchTab("hub");
});

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    document.getElementById("btn-quick-search")?.click();
  }
});

// ==========================================================================
// 1. VÍDEO STUDIO (Controles 100% reais + Preview fiel + FFmpeg MP4)
// ==========================================================================
const VIDEO_FORMAT_SPECS = {
  "9:16": { ratio: "9 / 16", frameWidth: "330px", label: "9:16 (1080×1920)" },
  "4:5": { ratio: "4 / 5", frameWidth: "390px", label: "4:5 (1080×1350)" },
  "1:1": { ratio: "1 / 1", frameWidth: "430px", label: "1:1 (1080×1080)" },
  "16:9": { ratio: "16 / 9", frameWidth: "600px", label: "16:9 (1920×1080)" },
  "21:9": { ratio: "21 / 9", frameWidth: "640px", label: "21:9 (2560×1080)" },
};

let activeBroll = { id: "", name: "", url: "", isVideo: false };

function showLayoutPreviewMode() {
  const player = document.getElementById("rendered-video-player");
  const live = document.getElementById("live-layout-preview");
  const actions = document.getElementById("rendered-video-actions");
  const stateBadge = document.getElementById("mockup-state-badge");
  if (player) {
    player.pause();
    player.style.display = "none";
  }
  if (live) live.style.display = "flex";
  if (actions) actions.style.display = "none";
  if (stateBadge) stateBadge.textContent = "PRÉVIA DO LAYOUT";
}

function updateVideoMockupFormat(fmt) {
  const spec = VIDEO_FORMAT_SPECS[fmt] || VIDEO_FORMAT_SPECS["9:16"];
  const frame = document.getElementById("video-mockup-frame");
  const screen = document.getElementById("video-preview-screen");
  const badge = document.getElementById("mockup-res-badge");
  if (frame) frame.style.width = spec.frameWidth;
  if (screen) screen.style.aspectRatio = spec.ratio;
  if (badge) badge.textContent = `FORMATO: ${spec.label}`;
}
window.updateVideoMockupFormat = updateVideoMockupFormat;

function updateLiveSubtitlePreview() {
  const scriptEl = document.getElementById("video-script-input");
  const styleEl = document.getElementById("video-subtitle-select");
  const box = document.getElementById("live-subtitle-box");
  if (!box) return;

  const raw = (scriptEl?.value || "").trim();
  const words = raw ? raw.split(/\s+/).slice(0, 6) : ["SEU", "ROTEIRO", "APARECE", "AQUI"];
  const style = styleEl?.value || "hormozi_gold";

  if (style === "viral_box") {
    box.style.background = "rgba(0, 0, 0, 0.88)";
    box.style.padding = "8px 12px";
    box.style.borderRadius = "6px";
    box.style.border = "1px solid rgba(255,255,255,0.12)";
    box.style.textShadow = "none";
    const last = words.pop() || "";
    box.innerHTML = `${words.join(" ").toUpperCase()} <span style="color:#fbbf24;font-weight:900;">${last.toUpperCase()}</span>`;
  } else if (style === "minimal_white") {
    box.style.background = "transparent";
    box.style.padding = "4px 8px";
    box.style.border = "none";
    box.style.textShadow = "0 2px 8px rgba(0,0,0,0.9)";
    box.innerHTML = `<span style="font-weight:600;color:#ffffff;text-transform:none;">${words.join(" ")}</span>`;
  } else {
    box.style.background = "transparent";
    box.style.padding = "4px 8px";
    box.style.border = "none";
    box.style.textShadow = "0 3px 0 #000, 0 0 12px rgba(0,0,0,0.95)";
    const last = words.pop() || "";
    box.innerHTML = `<span style="font-weight:900;color:#fff;">${words.join(" ").toUpperCase()}</span> <span style="background:#f59e0b;color:#111;padding:1px 6px;border-radius:4px;font-weight:900;">${last.toUpperCase()}</span>`;
  }
}

function updateMotionOverlay(type) {
  const container = document.getElementById("motion-element-container");
  const titleVal = (document.getElementById("video-title-input")?.value || "COACH MONTANHA").toUpperCase().slice(0, 32);
  if (!container) return;

  if (type === "timer") {
    container.innerHTML = `<div style="background:rgba(15,17,24,0.88);border:1px solid rgba(245,158,11,0.5);padding:5px 12px;border-radius:8px;font-family:var(--font-mono);font-size:12px;font-weight:800;color:#fbbf24;">METCON TIMER • 00:60s</div>`;
  } else if (type === "rpe") {
    container.innerHTML = `<div style="background:rgba(15,17,24,0.88);border:1px solid rgba(239,68,68,0.5);padding:5px 12px;border-radius:8px;font-size:11px;font-weight:800;color:#f87171;">INTENSIDADE • RPE 9.0</div>`;
  } else if (type === "reps") {
    container.innerHTML = `<div style="background:rgba(15,17,24,0.88);border:1px solid rgba(16,185,129,0.5);padding:5px 12px;border-radius:8px;font-size:11px;font-weight:800;color:#34d399;">SÉRIE 3 / 4 • 8 REPETIÇÕES</div>`;
  } else if (type === "kinetic") {
    container.innerHTML = `<div style="background:rgba(15,17,24,0.88);border:1px solid rgba(245,158,11,0.45);padding:5px 12px;border-radius:8px;font-size:11px;font-weight:800;color:#fbbf24;">${titleVal}</div>`;
  } else {
    container.innerHTML = "";
  }
}
window.updateMotionOverlay = updateMotionOverlay;

// Earshot SFX preview local via WebAudio
function playEarshotSfx(sfxType) {
  if (!sfxType || sfxType === "none") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (sfxType === "drop") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + 0.4);
      gain.gain.setValueAtTime(0.65, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.45);
    } else if (sfxType === "whoosh") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(180, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(580, ctx.currentTime + 0.16);
      osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.34);
      gain.gain.setValueAtTime(0.02, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.38, ctx.currentTime + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.36);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.36);
    } else if (sfxType === "beep") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.35, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.22);
    } else if (sfxType === "heartbeat") {
      const thump = (t) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(62, t);
        osc.frequency.exponentialRampToValueAtTime(36, t + 0.15);
        gain.gain.setValueAtTime(0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.18);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.2);
      };
      thump(ctx.currentTime);
      thump(ctx.currentTime + 0.22);
    }
  } catch (_) {}
}

// Aplicar B-Roll personalizado no estado e no preview visual
function applyActiveBroll(brollData) {
  activeBroll = brollData || { id: "", name: "", url: "", isVideo: false };
  const vidEl = document.getElementById("broll-preview-video");
  const imgEl = document.getElementById("broll-preview-img");
  const statusEl = document.getElementById("broll-active-status");
  const clearBtn = document.getElementById("btn-clear-broll");
  const sceneTag = document.getElementById("video-scene-tag");

  showLayoutPreviewMode();

  if (!activeBroll.id) {
    if (vidEl) { vidEl.pause(); vidEl.removeAttribute("src"); vidEl.style.display = "none"; }
    if (imgEl) { imgEl.removeAttribute("src"); imgEl.style.display = "none"; }
    if (statusEl) statusEl.textContent = "Automático (IA / Acervo)";
    if (clearBtn) clearBtn.style.display = "none";
    if (sceneTag) {
      sceneTag.style.display = "block";
      sceneTag.textContent = "Fundo automático (IA / Acervo) — ou selecione um B-Roll ao lado";
    }
    return;
  }

  if (statusEl) statusEl.textContent = activeBroll.name;
  if (clearBtn) clearBtn.style.display = "inline-flex";
  if (sceneTag) sceneTag.style.display = "none";

  if (activeBroll.isVideo) {
    if (imgEl) imgEl.style.display = "none";
    if (vidEl) {
      vidEl.src = activeBroll.url;
      vidEl.style.display = "block";
      vidEl.play().catch(() => {});
    }
  } else {
    if (vidEl) { vidEl.pause(); vidEl.style.display = "none"; }
    if (imgEl) {
      imgEl.src = activeBroll.url;
      imgEl.style.display = "block";
    }
  }
}

async function setVideoBrollFromDataUrl(dataUrl, filename = "fundo_broll.png") {
  try {
    showHudToast("Enviando mídia para o B-Roll do Vídeo Studio...");
    const res = await postJson("/api/broll/upload", { data: dataUrl, filename });
    applyActiveBroll({
      id: res.broll_id,
      name: res.name,
      url: res.url,
      isVideo: res.is_video,
    });
    switchTab("video");
    showHudToast(`B-Roll "${res.name}" aplicado ao Vídeo Studio.`);
  } catch (err) {
    showHudToast(`Erro ao definir B-Roll: ${err.message}`);
  }
}
window.setVideoBrollFromDataUrl = setVideoBrollFromDataUrl;

// Listeners dos controles do Vídeo Studio
document.getElementById("video-format-select")?.addEventListener("change", (e) => {
  showLayoutPreviewMode();
  updateVideoMockupFormat(e.target.value);
});
document.getElementById("video-subtitle-select")?.addEventListener("change", () => {
  showLayoutPreviewMode();
  updateLiveSubtitlePreview();
});
document.getElementById("video-script-input")?.addEventListener("input", updateLiveSubtitlePreview);
document.getElementById("video-title-input")?.addEventListener("input", () => {
  const m = document.getElementById("motionmaxxing-select")?.value;
  if (m === "kinetic") updateMotionOverlay("kinetic");
});
document.getElementById("motionmaxxing-select")?.addEventListener("change", (e) => {
  showLayoutPreviewMode();
  updateMotionOverlay(e.target.value);
});
document.getElementById("earshot-sfx-select")?.addEventListener("change", (e) => {
  playEarshotSfx(e.target.value);
});

document.getElementById("broll-file-input")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 60 * 1024 * 1024) {
    showHudToast("Escolha um vídeo ou imagem de até 60 MB.");
    e.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = async (ev) => {
    await setVideoBrollFromDataUrl(ev.target.result, file.name);
    e.target.value = "";
  };
  reader.readAsDataURL(file);
});

document.getElementById("btn-clear-broll")?.addEventListener("click", () => {
  applyActiveBroll(null);
  showHudToast("B-Roll removido (usando fundo automático).");
});

document.getElementById("btn-cobalt-fetch")?.addEventListener("click", async () => {
  const btn = document.getElementById("btn-cobalt-fetch");
  const input = document.getElementById("cobalt-url-input");
  const url = (input?.value || "").trim();
  if (!url) {
    showHudToast("Cole um link válido do Instagram, TikTok ou YouTube.");
    return;
  }
  btn.disabled = true;
  btn.textContent = "Baixando...";
  try {
    const res = await postJson("/api/broll/import-url", { url });
    applyActiveBroll({
      id: res.broll_id,
      name: res.name,
      url: res.url,
      isVideo: res.is_video,
    });
    if (input) input.value = "";
    showHudToast("Vídeo B-Roll importado e aplicado ao fundo!");
  } catch (err) {
    showHudToast(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Importar Link";
  }
});

// Prévia REAL de Áudio (Edge-TTS + BGM + Earshot SFX)
document.getElementById("btn-audio-preview")?.addEventListener("click", async () => {
  const btn = document.getElementById("btn-audio-preview");
  const player = document.getElementById("audio-preview-player");
  const text = (document.getElementById("video-script-input")?.value || "").trim();
  if (!text) {
    showHudToast("Digite o roteiro primeiro para gerar a locução.");
    return;
  }
  btn.disabled = true;
  btn.textContent = "Gerando locução neural real...";
  try {
    const res = await postJson("/api/preview-audio", {
      text,
      voice: document.getElementById("video-voice-select")?.value || "pt-BR-AntonioNeural",
      bgm: document.getElementById("video-bgm-select")?.value || "none",
      sfx: document.getElementById("earshot-sfx-select")?.value || "none",
    });
    if (player) {
      player.src = res.url + "&t=" + Date.now();
      player.style.display = "block";
      player.play().catch(() => {});
    }
    showHudToast(`Prévia neural pronta (${res.duration}s).`);
  } catch (err) {
    showHudToast(`Erro na prévia de áudio: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = "Ouvir Prévia de Áudio Real (Voz + BGM + SFX)";
  }
});

// Renderização REAL de Vídeo MP4 via FFmpeg
document.getElementById("btn-render-video")?.addEventListener("click", async () => {
  const btn = document.getElementById("btn-render-video");
  const text = (document.getElementById("video-script-input")?.value || "").trim();
  if (!text) {
    showHudToast("Digite o roteiro antes de renderizar o vídeo.");
    return;
  }

  const payload = {
    title: document.getElementById("video-title-input")?.value || "Montanha Video",
    text,
    format: document.getElementById("video-format-select")?.value || "9:16",
    voice: document.getElementById("video-voice-select")?.value || "pt-BR-AntonioNeural",
    subtitle_style: document.getElementById("video-subtitle-select")?.value || "hormozi_gold",
    bgm: document.getElementById("video-bgm-select")?.value || "none",
    motion: document.getElementById("motionmaxxing-select")?.value || "none",
    sfx: document.getElementById("earshot-sfx-select")?.value || "none",
    broll_id: activeBroll.id || "",
  };

  btn.disabled = true;
  btn.textContent = "Renderizando MP4 com Edge-TTS + FFmpeg...";
  const stateBadge = document.getElementById("mockup-state-badge");
  if (stateBadge) stateBadge.textContent = "RENDERIZANDO...";

  try {
    const res = await postJson("/api/generate-video", payload);
    const player = document.getElementById("rendered-video-player");
    const live = document.getElementById("live-layout-preview");
    const actions = document.getElementById("rendered-video-actions");
    const dlBtn = document.getElementById("btn-download-rendered-mp4");

    if (live) live.style.display = "none";
    if (player) {
      player.src = `${res.url}&t=${Date.now()}`;
      player.style.display = "block";
      player.play().catch(() => {});
    }
    if (actions) actions.style.display = "flex";
    if (dlBtn) {
      dlBtn.href = `${res.url}&dl=1`;
      dlBtn.download = res.filename;
    }
    if (stateBadge) stateBadge.textContent = `PRONTO • ${res.duration}s • ${res.resolution}`;

    loadMediaLibrary();
    showHudToast(`Vídeo renderizado com sucesso (${res.filename})!`);
  } catch (err) {
    if (stateBadge) stateBadge.textContent = "ERRO NA RENDERIZAÇÃO";
    showHudToast(`Falha ao renderizar: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = "Renderizar Vídeo MP4 (FFmpeg Local)";
  }
});

document.getElementById("btn-back-to-preview")?.addEventListener("click", showLayoutPreviewMode);

// ==========================================================================
// 2. AI & TEXT-TO-PHOTO (Proporções Reais + FLUX.1 + Sem Tarja Queimada)
// ==========================================================================
const AI_ASPECT_CONFIG = {
  "1:1": { w: 1024, h: 1024, cssRatio: "1 / 1" },
  "4:5": { w: 896, h: 1152, cssRatio: "4 / 5" },
  "9:16": { w: 768, h: 1344, cssRatio: "9 / 16" },
  "16:9": { w: 1344, h: 768, cssRatio: "16 / 9" },
};

const aiRuns = new Map();
const aiGeneratedUrls = new Map(); // slotIdx -> dataUrl/src limpo

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Falha ao carregar imagem gerada"));
    img.src = src;
  });
}

async function waitForJob(jobId, signal, timeoutMs = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const res = await fetch("/api/ai/job?id=" + encodeURIComponent(jobId), { signal });
    const job = await res.json();
    if (job.status === "done") return job;
    if (job.status === "error") throw new Error(job.error || "Falha no motor geracional");
    await new Promise((r) => setTimeout(r, 900));
  }
  throw new Error("Tempo esgotado aguardando o motor geracional");
}

function buildAiResultCards(count, aspect) {
  const grid = document.getElementById("ai-results-grid");
  if (!grid) return;
  const spec = AI_ASPECT_CONFIG[aspect] || AI_ASPECT_CONFIG["16:9"];
  grid.innerHTML = "";
  grid.style.gridTemplateColumns = count === 1 ? "minmax(280px, 680px)" : "repeat(2, minmax(260px, 1fr))";
  grid.style.justifyContent = "center";

  for (let i = 1; i <= count; i++) {
    const card = document.createElement("div");
    card.className = "result-card";
    card.innerHTML = `
      <div class="result-img-box" style="display:flex;justify-content:center;align-items:center;background:#0b0d14;border-radius:10px;overflow:hidden;">
        <canvas id="canvas-ai-${i}" width="${spec.w}" height="${spec.h}"
          style="width:100%;max-height:440px;aspect-ratio:${spec.cssRatio};object-fit:contain;display:block;"></canvas>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11px;color:var(--text-secondary);">
        <span id="ai-meta-${i}">Variação ${i} (${aspect} • ${spec.w}×${spec.h})</span>
      </div>
      <div class="result-card-actions" style="margin-top:8px;">
        <button class="btn btn-sm btn-secondary" data-ai-photo="${i}">Abrir no Photo Lab</button>
        <button class="btn btn-sm btn-secondary" data-ai-broll="${i}">Usar no Vídeo Studio</button>
        <button class="btn btn-sm btn-primary" data-ai-dl="${i}">Download</button>
      </div>
    `;
    grid.appendChild(card);
  }

  grid.querySelectorAll("[data-ai-photo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = btn.getAttribute("data-ai-photo");
      const cvs = document.getElementById(`canvas-ai-${idx}`);
      if (!cvs) return;
      const dataUrl = cvs.toDataURL("image/png");
      window.PhotoLab?.addPhotoFromUrl(dataUrl, `Foto IA ${idx}`);
      switchTab("photo");
    });
  });

  grid.querySelectorAll("[data-ai-broll]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = btn.getAttribute("data-ai-broll");
      const cvs = document.getElementById(`canvas-ai-${idx}`);
      if (!cvs) return;
      await setVideoBrollFromDataUrl(cvs.toDataURL("image/png"), `ia_broll_${idx}.png`);
    });
  });

  grid.querySelectorAll("[data-ai-dl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = btn.getAttribute("data-ai-dl");
      const cvs = document.getElementById(`canvas-ai-${idx}`);
      if (!cvs) return;
      triggerDownload(cvs.toDataURL("image/png"), `montanha_ia_${aspect.replace(":", "x")}_${idx}_${Date.now()}.png`);
    });
  });
}

function drawAiLoading(canvas, labelText) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = "#0b0d14";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(245, 158, 11, 0.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 26px -apple-system, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("GERANDO IMAGEM REAL (FLUX.1)...", w / 2, h / 2 - 12);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "18px -apple-system, Segoe UI, sans-serif";
  ctx.fillText(labelText, w / 2, h / 2 + 24);
}

async function generateOneAiSlot(slotIdx, promptText, aspect, seed) {
  const canvasId = `canvas-ai-${slotIdx}`;
  const canvas = document.getElementById(canvasId);
  const metaEl = document.getElementById(`ai-meta-${slotIdx}`);
  if (!canvas) return;

  if (aiRuns.has(canvasId)) aiRuns.get(canvasId).abort();
  const ctrl = new AbortController();
  aiRuns.set(canvasId, ctrl);

  const spec = AI_ASPECT_CONFIG[aspect] || AI_ASPECT_CONFIG["16:9"];
  canvas.width = spec.w;
  canvas.height = spec.h;
  drawAiLoading(canvas, `Proporção ${aspect} (${spec.w}×${spec.h})`);
  if (metaEl) metaEl.textContent = `Gerando Variação ${slotIdx}...`;

  try {
    const job = await postJson("/api/ai/text2photo", { prompt: promptText, aspect, seed }, ctrl.signal);
    const done = job.status === "done" ? job : await waitForJob(job.job_id, ctrl.signal);
    const imgUrl = "/api/ai/image?id=" + encodeURIComponent(done.image_id);
    const img = await loadImage(imgUrl);

    // Desenha a imagem 100% limpa na proporção exata (cover centrado sem tarja/marca)
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, spec.w, spec.h);
    const scale = Math.max(spec.w / img.width, spec.h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (spec.w - dw) / 2, (spec.h - dh) / 2, dw, dh);

    aiGeneratedUrls.set(slotIdx, imgUrl);
    if (metaEl) metaEl.textContent = `Variação ${slotIdx} pronta • ${aspect} (${spec.w}×${spec.h}) • Motor: ${done.provider}`;
  } catch (err) {
    if (err.name === "AbortError") return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#130d10";
    ctx.fillRect(0, 0, spec.w, spec.h);
    ctx.fillStyle = "#f87171";
    ctx.font = "bold 22px -apple-system, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Falha na geração desta variação", spec.w / 2, spec.h / 2 - 10);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "16px -apple-system, Segoe UI, sans-serif";
    ctx.fillText(String(err.message).slice(0, 90), spec.w / 2, spec.h / 2 + 22);
    if (metaEl) metaEl.textContent = `Erro: ${err.message}`;
    showHudToast(`Erro na Variação ${slotIdx}: ${err.message}`);
  } finally {
    if (aiRuns.get(canvasId) === ctrl) aiRuns.delete(canvasId);
  }
}

async function initAiPlaceholders() {
  const aspect = document.getElementById("ai-aspect-select")?.value || "16:9";
  const count = parseInt(document.getElementById("ai-count-select")?.value || "2", 10);
  buildAiResultCards(count, aspect);
  const spec = AI_ASPECT_CONFIG[aspect] || AI_ASPECT_CONFIG["16:9"];

  for (let i = 1; i <= count; i++) {
    const cvs = document.getElementById(`canvas-ai-${i}`);
    if (!cvs) continue;
    try {
      const sample = await loadImage(i % 2 === 1 ? "sample_flux_1.jpg" : "sample_flux_2.jpg");
      const ctx = cvs.getContext("2d");
      const scale = Math.max(spec.w / sample.width, spec.h / sample.height);
      const dw = sample.width * scale, dh = sample.height * scale;
      ctx.drawImage(sample, (spec.w - dw) / 2, (spec.h - dh) / 2, dw, dh);
    } catch (_) {}
  }
}

document.getElementById("ai-aspect-select")?.addEventListener("change", initAiPlaceholders);
document.getElementById("ai-count-select")?.addEventListener("change", initAiPlaceholders);

document.getElementById("btn-generate-ai")?.addEventListener("click", async () => {
  const btn = document.getElementById("btn-generate-ai");
  const promptText = (document.getElementById("ai-prompt-input")?.value || "").trim();
  if (!promptText) {
    showHudToast("Digite a descrição da foto antes de gerar.");
    return;
  }
  const aspect = document.getElementById("ai-aspect-select")?.value || "16:9";
  const count = parseInt(document.getElementById("ai-count-select")?.value || "2", 10);

  buildAiResultCards(count, aspect);

  btn.disabled = true;
  btn.textContent = "Gerando com FLUX.1...";
  const baseSeed = Math.floor(Math.random() * 900000) + 1000;

  const tasks = [];
  for (let i = 1; i <= count; i++) {
    tasks.push(generateOneAiSlot(i, promptText, aspect, baseSeed + i * 137));
  }
  await Promise.allSettled(tasks);

  btn.disabled = false;
  btn.textContent = "Gerar Fotos Profissionais";
});

// ==========================================================================
// 3. CENTRAL DE MÍDIAS & VISÃO GERAL (Arquivos Reais de /api/videos)
// ==========================================================================
function formatBytes(bytes) {
  if (!bytes) return "0 KB";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

async function loadMediaLibrary() {
  const grid = document.getElementById("media-library-grid");
  const recentList = document.getElementById("hub-recent-list");
  try {
    const res = await fetch("/api/videos");
    const data = await res.json();
    const items = data.videos || [];

    if (recentList) {
      if (!items.length) {
        recentList.innerHTML = `<div style="color:var(--text-secondary);font-size:12px;padding:12px 0;">Nenhum arquivo renderizado ainda na pasta output.</div>`;
      } else {
        recentList.innerHTML = items.slice(0, 5).map((v) => `
          <div class="queue-item" style="cursor:pointer;" onclick="window.open('${v.url}', '_blank')">
            <div class="q-info">
              <strong>${v.name}</strong>
              <span>${v.is_video ? "Vídeo MP4" : "Imagem"} &bull; ${formatBytes(v.size)}</span>
            </div>
            <a href="${v.url}&dl=1" download="${v.name}" onclick="event.stopPropagation();" class="q-badge badge-done" style="text-decoration:none;">Baixar</a>
          </div>
        `).join("");
      }
    }

    if (grid) {
      if (!items.length) {
        grid.innerHTML = `<div style="grid-column:1/-1;color:var(--text-secondary);padding:28px;text-align:center;background:var(--bg-card);border-radius:12px;border:1px solid var(--border-subtle);">Nenhum vídeo ou imagem na pasta output ainda. Renderize um vídeo no Vídeo Studio para vê-lo aqui.</div>`;
      } else {
        grid.innerHTML = items.map((v) => `
          <div class="media-card">
            <div class="media-thumb" style="background:#0b0d14;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;">
              ${v.is_video
                ? `<video src="${v.url}" muted preload="metadata" style="width:100%;height:100%;object-fit:cover;"></video><span class="m-play">MP4</span>`
                : `<img src="${v.url}" alt="${v.name}" style="width:100%;height:100%;object-fit:cover;">`
              }
            </div>
            <div class="media-meta">
              <strong style="word-break:break-all;">${v.name}</strong>
              <span>${formatBytes(v.size)}</span>
              <div class="m-links">
                <a href="${v.url}&dl=1" download="${v.name}" class="link-download">Download</a>
                <a href="${v.url}" target="_blank" class="link-open">Visualizar</a>
              </div>
            </div>
          </div>
        `).join("");
      }
    }
  } catch (_) {}

  await loadMediaLabBridge();
}

async function loadMediaLabBridge() {
  const mlGrid = document.getElementById("medialab-resources-grid");
  const badge = document.getElementById("medialab-bridge-badge");
  if (!mlGrid) return;
  try {
    const res = await fetch("/api/medialab/resources");
    const json = await res.json();
    if (!json.success) {
      if (badge) badge.textContent = "Pasta Media Lab não localizada";
      mlGrid.innerHTML = "";
      return;
    }
    const videos = json.data?.videos || [];
    const transcripts = json.data?.transcripts || [];
    if (badge) badge.textContent = `${videos.length} vídeo(s) • ${transcripts.length} legenda(s)`;

    if (!videos.length && !transcripts.length) {
      mlGrid.innerHTML = `<div style="grid-column:1/-1;color:var(--text-secondary);font-size:12px;padding:16px;background:var(--bg-card);border-radius:10px;border:1px solid var(--border-subtle);">Nenhum vídeo ou legenda em <code>Montanha Media Lab/exports</code> ainda.</div>`;
      return;
    }

    const vidCards = videos.map((v) => `
      <div class="media-card">
        <div class="media-thumb" style="background:#0b0d14;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;">
          <video src="/api/medialab/media?file=${encodeURIComponent(v.file)}" muted preload="metadata" style="width:100%;height:100%;object-fit:cover;"></video>
          <span class="m-play">MEDIA LAB</span>
        </div>
        <div class="media-meta">
          <strong style="word-break:break-all;">${v.file}</strong>
          <span>Exportado pelo Montanha Media</span>
          <div class="m-links">
            <a href="#" class="link-download" onclick="useMediaLabVideoAsBroll('${v.file}'); return false;">Usar como B-Roll</a>
            <a href="/api/medialab/media?file=${encodeURIComponent(v.file)}&dl=1" download="${v.file}" class="link-open">Baixar</a>
          </div>
        </div>
      </div>
    `);

    const txtCards = transcripts.map((t) => `
      <div class="media-card">
        <div class="media-thumb" style="background:linear-gradient(135deg,#171a26 0%,#0b0d14 100%);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;">
          <span style="font-size:14px;font-weight:800;color:#fbbf24;">${t.ext.toUpperCase().replace(".", "")}</span>
          <span style="font-size:11px;color:var(--text-secondary);">Legenda / Roteiro</span>
        </div>
        <div class="media-meta">
          <strong style="word-break:break-all;">${t.file}</strong>
          <span>Transcrição Montanha Media</span>
          <div class="m-links">
            <a href="#" class="link-download" onclick="useMediaLabTranscriptAsScript('${t.file}'); return false;">Usar no Roteiro</a>
            <a href="/api/medialab/media?file=${encodeURIComponent(t.file)}&dl=1" download="${t.file}" class="link-open">Baixar</a>
          </div>
        </div>
      </div>
    `);

    mlGrid.innerHTML = [...vidCards, ...txtCards].join("");
  } catch (_) {}
}

window.useMediaLabVideoAsBroll = async function (filename) {
  try {
    showHudToast(`Importando "${filename}" do Media Lab...`);
    const res = await postJson("/api/broll/use-medialab", { file: filename });
    applyActiveBroll({
      id: res.broll_id,
      name: res.name,
      url: res.url,
      isVideo: res.is_video,
    });
    switchTab("video");
    showHudToast(`"${filename}" aplicado como B-Roll no Vídeo Studio!`);
  } catch (err) {
    showHudToast(err.message);
  }
};

window.useMediaLabTranscriptAsScript = async function (filename) {
  try {
    const res = await fetch(`/api/medialab/script?file=${encodeURIComponent(filename)}`);
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || "Erro ao ler legenda");
    const box = document.getElementById("video-script-input");
    if (box) {
      box.value = data.text;
      updateLiveSubtitlePreview();
    }
    switchTab("video");
    showHudToast(`Texto de "${filename}" carregado no Roteiro!`);
  } catch (err) {
    showHudToast(err.message);
  }
};

document.getElementById("btn-refresh-media")?.addEventListener("click", () => {
  loadMediaLibrary();
  showHudToast("Lista de mídias atualizada.");
});

document.getElementById("btn-open-local-folder")?.addEventListener("click", async () => {
  try {
    await postJson("/api/open-output-folder", {});
    showHudToast("Pasta local aberta no Windows Explorer.");
  } catch (err) {
    showHudToast(err.message);
  }
});

// Inicialização
window.addEventListener("DOMContentLoaded", () => {
  updateVideoMockupFormat("9:16");
  updateLiveSubtitlePreview();
  updateMotionOverlay("kinetic");
  initAiPlaceholders();
  loadMediaLibrary();
});
