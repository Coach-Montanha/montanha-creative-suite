/**
 * Montanha Creative — Photo Lab Workspace Orchestrator
 * Editor Monofoto, Colagens Interativas, Combinar Fotos, Estúdio de Impressão e Divisor (Splitter)
 * Com Drag & Drop via Pointer Events (compatível com WebView2/Tauri) + Drop nativo do Windows Explorer.
 */

window.PhotoLab = (function () {
  "use strict";

  const state = {
    activeSubMode: "editor", // 'editor' | 'collage' | 'combine' | 'print' | 'splitter'
    filmstripPool: [], // [{ id, name, img, src }]
    currentImageIndex: -1,
    currentImage: null,
    workingCanvas: null,
    editorZoom: 1.0,
    isComparing: false,

    history: [],
    historyIndex: -1,

    adjustments: {
      brightness: 0,
      contrast: 0,
      saturation: 0,
      temp: 0,
      tint: 0,
      vignette: 0,
      bloom: 0,
      sepia: 0,
      grayscale: 0,
      invert: 0,
      sharpness: 0,
      filter: "normal",
      frame: "none",
      gamma: 1.0,
    },

    // Colagens
    collageSlots: [],
    collageTemplate: "grid_1_top_2_down",
    collageWidth: 1200,
    collageHeight: 1200,
    collagePadding: 16,
    collageGap: 12,
    collageRadius: 8,
    collageBg: "#09090b",
    selectedCollageSlot: 0,
    isPanningCollage: false,
    panStart: { x: 0, y: 0 },

    // Combinar
    combineMode: "checker",
    combineColumns: 2,
    combineOuterMargin: 12,
    combineInterval: 12,
    combineRound: 8,
    combineMarginColor: "#09090b",

    // Impressão
    printPaper: "a4",
    printOrientation: "portrait",
    printPhotoSize: "5x7cm",
    printIntervalMm: 1,
    printFitMode: "paper_full",
    printDrawOutline: true,
    printAutoRotate: true,
    printGamma: 1.0,
    printFilter: "normal",

    // Divisor
    splitCols: 3,
    splitRows: 1,
  };

  let els = {};
  let pointerDrag = null; // { idx, item, startX, startY, active, ghost }

  function init() {
    cacheDom();
    bindEvents();
    renderPresets();
    renderFrames();
    renderFilmstrip();
    syncSliders();
    loadDemoPhotos(true);
  }

  function cacheDom() {
    els = {
      viewPhoto: document.getElementById("view-photo"),
      modeBtns: document.querySelectorAll(".photo-mode-tab"),
      subviews: document.querySelectorAll(".photo-subview"),

      filmstripBar: document.getElementById("photoFilmstripBar"),
      filmstrip: document.getElementById("photoFilmstrip"),
      fileInput: document.getElementById("photoFileInput"),
      btnDemo: document.getElementById("btnLoadDemoPhoto"),

      btnCopy: document.getElementById("photoCopyBtn"),
      btnUndo: document.getElementById("photoUndoBtn"),
      btnRedo: document.getElementById("photoRedoBtn"),
      btnExport: document.getElementById("photoExportBtn"),

      editorViewport: document.querySelector("#photo-subview-editor .photo-canvas-viewport"),
      canvasPlaceholder: document.getElementById("photoPlaceholder"),
      mainCanvas: document.getElementById("mainCanvas"),
      canvasHud: document.getElementById("photoCanvasHud"),
      hudZoomLevel: document.getElementById("hudZoomLevel"),
      btnHudZoomOut: document.getElementById("btnHudZoomOut"),
      btnHudZoomIn: document.getElementById("btnHudZoomIn"),
      btnHudFit: document.getElementById("btnHudFit"),
      btnHudOriginal: document.getElementById("btnHudOriginal"),
      btnHudCompare: document.getElementById("btnHudCompare"),
      btnHudFullscreen: document.getElementById("btnHudFullscreen"),

      btnRotateCW: document.getElementById("btnRotateCW"),
      btnFlipH: document.getElementById("btnFlipH"),
      btnResetAdjustments: document.getElementById("btnResetAdjustments"),
      btnPhotoToVideo: document.getElementById("btn-photo-to-video"),

      slBrightness: document.getElementById("slBrightness"),
      slContrast: document.getElementById("slContrast"),
      slSaturation: document.getElementById("slSaturation"),
      slTemp: document.getElementById("slTemp"),
      slVignette: document.getElementById("slVignette"),
      slBloom: document.getElementById("slBloom"),
      slSharpness: document.getElementById("slSharpness"),

      lblBrightness: document.getElementById("lblBrightness"),
      lblContrast: document.getElementById("lblContrast"),
      lblSaturation: document.getElementById("lblSaturation"),
      lblTemp: document.getElementById("lblTemp"),
      lblVignette: document.getElementById("lblVignette"),
      lblBloom: document.getElementById("lblBloom"),
      lblSharpness: document.getElementById("lblSharpness"),

      presetGrid: document.getElementById("presetGrid"),
      frameGrid: document.getElementById("frameGrid"),

      kokonInput: document.getElementById("kokon-prompt-input"),
      btnApplyKokon: document.getElementById("btn-apply-kokon"),

      collageCanvas: document.getElementById("collageCanvas"),
      slotToolbar: document.getElementById("slotToolbar"),
      slCollageSlotZoom: document.getElementById("slCollageSlotZoom"),
      lblCollageSlotZoom: document.getElementById("lblCollageSlotZoom"),
      btnRotateCollageSlot: document.getElementById("btnRotateCollageSlot"),
      btnFilterCollageSlot: document.getElementById("btnFilterCollageSlot"),
      btnClearCollageSlot: document.getElementById("btnClearCollageSlot"),
      slCollageMargin: document.getElementById("slCollageMargin"),
      lblCollageMargin: document.getElementById("lblCollageMargin"),
      slCollageGap: document.getElementById("slCollageGap"),
      lblCollageGap: document.getElementById("lblCollageGap"),
      slCollageRound: document.getElementById("slCollageRound"),
      lblCollageRound: document.getElementById("lblCollageRound"),
      colorCollageBg: document.getElementById("colorCollageBg"),

      combineCanvas: document.getElementById("combineCanvas"),
      btnModeDown: document.getElementById("btnModeDown"),
      btnModeSide: document.getElementById("btnModeSide"),
      btnModeChecker: document.getElementById("btnModeChecker"),
      slCombineCols: document.getElementById("slCombineCols"),
      lblCombineCols: document.getElementById("lblCombineCols"),
      slCombineOuterMargin: document.getElementById("slCombineOuterMargin"),
      lblCombineOuterMargin: document.getElementById("lblCombineOuterMargin"),
      slCombineInterval: document.getElementById("slCombineInterval"),
      lblCombineInterval: document.getElementById("lblCombineInterval"),
      slCombineRound: document.getElementById("slCombineRound"),
      lblCombineRound: document.getElementById("lblCombineRound"),
      colorCombineMargin: document.getElementById("colorCombineMargin"),
      lblCombineCanvasSize: document.getElementById("lblCombineCanvasSize"),

      printCanvas: document.getElementById("printCanvas"),
      btnTriggerPrint: document.getElementById("btnTriggerPrint"),
      lblPrintPaperInfo: document.getElementById("lblPrintPaperInfo"),
      lblPrintCount: document.getElementById("lblPrintCount"),
      selPrintPaper: document.getElementById("selPrintPaper"),
      radPrintPortrait: document.getElementById("radPrintPortrait"),
      radPrintLandscape: document.getElementById("radPrintLandscape"),
      selPrintSize: document.getElementById("selPrintSize"),
      slPrintInterval: document.getElementById("slPrintInterval"),
      lblPrintInterval: document.getElementById("lblPrintInterval"),
      radPrintPaperFull: document.getElementById("radPrintPaperFull"),
      radPrintImageFull: document.getElementById("radPrintImageFull"),
      chkPrintOutline: document.getElementById("chkPrintOutline"),
      chkPrintAutoRotate: document.getElementById("chkPrintAutoRotate"),
      slPrintGamma: document.getElementById("slPrintGamma"),
      lblPrintGamma: document.getElementById("lblPrintGamma"),
      btnFilterPrintGray: document.getElementById("btnFilterPrintGray"),
      btnFilterPrintSepia: document.getElementById("btnFilterPrintSepia"),
      btnFilterPrintReset: document.getElementById("btnFilterPrintReset"),
      btnResetPrintGamma: document.getElementById("btnResetPrintGamma"),

      splitCols: document.getElementById("splitCols"),
      splitRows: document.getElementById("splitRows"),
      btnExecuteSplit: document.getElementById("btnExecuteSplit"),
      splitPiecesContainer: document.getElementById("splitPiecesContainer"),

      photoExportModal: document.getElementById("photoExportModal"),
    };
  }

  function bindEvents() {
    els.modeBtns?.forEach((btn) => {
      btn.addEventListener("click", () => switchSubMode(btn.dataset.submode));
    });

    els.fileInput?.addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length) {
        addFilesToPool(Array.from(e.target.files));
        e.target.value = "";
      }
    });

    els.btnDemo?.addEventListener("click", () => loadDemoPhotos(false));

    window.addEventListener("paste", handleGlobalPaste);

    els.btnCopy?.addEventListener("click", copyActiveCanvasToClipboard);
    window.addEventListener("keydown", (e) => {
      const activePanel = document.querySelector(".view-panel.active");
      if (!activePanel || activePanel.id !== "view-photo") return;
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && !window.getSelection().toString()) {
        e.preventDefault();
        copyActiveCanvasToClipboard();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && state.activeSubMode === "editor") {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && state.activeSubMode === "editor") {
        e.preventDefault();
        redo();
      }
    });

    els.btnUndo?.addEventListener("click", undo);
    els.btnRedo?.addEventListener("click", redo);
    els.btnExport?.addEventListener("click", openExportModal);

    setupFileDropZones();
    setupPointerDragSystem();

    bindSlider(els.slBrightness, "brightness", els.lblBrightness);
    bindSlider(els.slContrast, "contrast", els.lblContrast);
    bindSlider(els.slSaturation, "saturation", els.lblSaturation);
    bindSlider(els.slTemp, "temp", els.lblTemp);
    bindSlider(els.slVignette, "vignette", els.lblVignette);
    bindSlider(els.slBloom, "bloom", els.lblBloom);
    bindSlider(els.slSharpness, "sharpness", els.lblSharpness);

    els.btnResetAdjustments?.addEventListener("click", resetEditor);

    els.btnRotateCW?.addEventListener("click", () => {
      if (!state.currentImage) return showToast("Selecione uma foto primeiro.");
      rotateCurrentImage(90);
    });

    els.btnFlipH?.addEventListener("click", () => {
      if (!state.currentImage) return showToast("Selecione uma foto primeiro.");
      flipCurrentImage();
    });

    els.btnHudZoomOut?.addEventListener("click", () => setEditorZoom(state.editorZoom - 0.15));
    els.btnHudZoomIn?.addEventListener("click", () => setEditorZoom(state.editorZoom + 0.15));
    els.btnHudFit?.addEventListener("click", fitEditorCanvas);
    els.btnHudOriginal?.addEventListener("click", () => setEditorZoom(1.0));

    if (els.btnHudCompare) {
      els.btnHudCompare.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        startCompare();
      });
      window.addEventListener("pointerup", stopCompare);
      els.btnHudCompare.addEventListener("pointerleave", stopCompare);
    }

    els.btnHudFullscreen?.addEventListener("click", toggleCanvasFullscreen);
    els.btnApplyKokon?.addEventListener("click", applyKokonPrompt);

    els.btnPhotoToVideo?.addEventListener("click", async () => {
      const cvs = getActiveCanvas();
      if (!cvs) {
        showToast("Nenhuma imagem ativa para enviar ao Vídeo Studio.");
        return;
      }
      const dataUrl = cvs.toDataURL("image/png");
      if (typeof window.setVideoBrollFromDataUrl === "function") {
        await window.setVideoBrollFromDataUrl(dataUrl, "photo_lab_bg.png");
      } else if (typeof window.switchTab === "function") {
        window.switchTab("video");
      }
    });

    document.querySelectorAll(".filter-tabs .btn-subtab")?.forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".filter-tabs .btn-subtab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        renderPresets(tab.dataset.cat || "all");
      });
    });

    setupCollageEvents();
    setupCombineEvents();
    setupPrintEvents();
    setupSplitterEvents();
  }

  // =========================================================================
  // SUBMODES
  // =========================================================================
  function switchSubMode(modeName) {
    state.activeSubMode = modeName;
    els.modeBtns?.forEach((b) => b.classList.toggle("active", b.dataset.submode === modeName));
    els.subviews?.forEach((v) => {
      const isTarget = v.id === `photo-subview-${modeName}`;
      v.classList.toggle("active", isTarget);
      v.classList.toggle("hidden", !isTarget);
    });

    if (modeName === "editor") renderEditor();
    else if (modeName === "collage") renderCollage();
    else if (modeName === "combine") renderCombine();
    else if (modeName === "print") renderPrint();
    else if (modeName === "splitter") renderSplitterPreview();
  }

  // =========================================================================
  // FILMSTRIP & FILE LOADING
  // =========================================================================
  function addFilesToPool(files, targetCollageSlot = null) {
    const validFiles = Array.from(files).filter(
      (f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name || "")
    );
    if (!validFiles.length) {
      showToast("Solte arquivos de imagem válidos (JPG, PNG, WebP).");
      return;
    }

    validFiles.forEach((file, fileIdx) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const item = {
            id: "img_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
            name: file.name || "Imagem",
            img,
            src: e.target.result,
          };
          state.filmstripPool.push(item);
          const newIndex = state.filmstripPool.length - 1;

          if (state.activeSubMode === "collage") {
            if (targetCollageSlot !== null && fileIdx === 0) {
              initCollageSlot(targetCollageSlot, img);
            } else {
              fillFirstEmptyCollageSlot(img);
            }
            renderFilmstrip();
            renderCollage();
          } else {
            selectFilmstripItem(newIndex);
          }
          showToast(`Foto "${item.name}" carregada para edição.`);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function addPhotoFromUrl(dataUrl, name = "Foto IA") {
    const img = new Image();
    img.onload = () => {
      const item = {
        id: "img_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        name,
        img,
        src: dataUrl,
      };
      state.filmstripPool.push(item);
      switchSubMode("editor");
      selectFilmstripItem(state.filmstripPool.length - 1);
      showToast(`"${name}" aberta no Photo Lab.`);
    };
    img.src = dataUrl;
  }

  function loadDemoPhotos(silent = false) {
    const demos = [
      { url: "sample_flux_1.jpg", name: "Treino Força Coach Montanha" },
      { url: "sample_flux_2.jpg", name: "Iluminação Editorial Estúdio" },
    ];

    let loaded = 0;
    demos.forEach((d) => {
      if (state.filmstripPool.some((p) => p.name === d.name)) return;
      const img = new Image();
      img.onload = () => {
        state.filmstripPool.push({
          id: "demo_" + Math.random().toString(36).slice(2, 7),
          name: d.name,
          img,
          src: d.url,
        });
        loaded++;
        if (state.currentImageIndex === -1) {
          selectFilmstripItem(0);
        } else {
          renderFilmstrip();
          refreshActiveSubMode();
        }
        if (!silent && loaded === demos.length) {
          showToast("Fotos de demonstração adicionadas à barra.");
        }
      };
      img.src = d.url;
    });
  }

  function refreshActiveSubMode() {
    if (state.activeSubMode === "editor") renderEditor();
    else if (state.activeSubMode === "collage") renderCollage();
    else if (state.activeSubMode === "combine") renderCombine();
    else if (state.activeSubMode === "print") renderPrint();
    else if (state.activeSubMode === "splitter") renderSplitterPreview();
  }

  function selectFilmstripItem(index) {
    if (index < 0 || index >= state.filmstripPool.length) return;
    state.currentImageIndex = index;
    const item = state.filmstripPool[index];
    state.currentImage = item.img;

    renderFilmstrip();

    if (state.activeSubMode === "editor") {
      resetAdjustments();
      state.history = [];
      state.historyIndex = -1;
      pushHistory();
      renderEditor();
      fitEditorCanvas();
      els.canvasPlaceholder?.classList.add("hidden");
      els.mainCanvas?.classList.remove("hidden");
      els.canvasHud?.classList.remove("hidden");
    } else if (state.activeSubMode === "collage") {
      // Clicar numa miniatura estando em Colagens coloca a foto no quadro selecionado!
      initCollageSlot(state.selectedCollageSlot, item.img);
      renderCollage();
      showToast(`Foto aplicada ao Quadro ${state.selectedCollageSlot + 1} da colagem.`);
    } else if (state.activeSubMode === "splitter") {
      renderSplitterPreview();
    } else if (state.activeSubMode === "combine") {
      renderCombine();
    } else if (state.activeSubMode === "print") {
      renderPrint();
    }
  }

  function removeFilmstripItem(index, e) {
    if (e) e.stopPropagation();
    state.filmstripPool.splice(index, 1);
    if (state.currentImageIndex >= state.filmstripPool.length) {
      state.currentImageIndex = state.filmstripPool.length - 1;
    }
    if (state.currentImageIndex >= 0) {
      state.currentImage = state.filmstripPool[state.currentImageIndex].img;
    } else {
      state.currentImage = null;
      els.mainCanvas?.classList.add("hidden");
      els.canvasPlaceholder?.classList.remove("hidden");
      els.canvasHud?.classList.add("hidden");
    }
    renderFilmstrip();
    refreshActiveSubMode();
  }

  function renderFilmstrip() {
    if (!els.filmstrip) return;
    els.filmstrip.innerHTML = "";

    state.filmstripPool.forEach((item, idx) => {
      const card = document.createElement("div");
      card.className = `filmstrip-item ${idx === state.currentImageIndex ? "active" : ""}`;
      card.title = `${item.name} (${item.img.width}×${item.img.height}) — Clique ou arraste para o editor/colagem`;
      card.style.touchAction = "none";
      card.style.cursor = "grab";

      card.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        if (ev.target.closest(".filmstrip-del")) return;
        ev.preventDefault();
        pointerDrag = {
          idx,
          item,
          startX: ev.clientX,
          startY: ev.clientY,
          active: false,
          ghost: null,
        };
      });

      const img = document.createElement("img");
      img.src = item.src;
      img.className = "filmstrip-img";
      img.alt = item.name;
      img.draggable = false;

      const btnDel = document.createElement("button");
      btnDel.className = "filmstrip-del";
      btnDel.innerHTML = "✕";
      btnDel.title = "Remover da barra";
      btnDel.addEventListener("click", (e) => removeFilmstripItem(idx, e));

      card.appendChild(img);
      card.appendChild(btnDel);
      els.filmstrip.appendChild(card);
    });
  }

  // Drag interno por Pointer Events (funciona 100% dentro do WebView2/Tauri)
  function setupPointerDragSystem() {
    window.addEventListener("pointermove", (ev) => {
      if (!pointerDrag) return;
      const dist = Math.hypot(ev.clientX - pointerDrag.startX, ev.clientY - pointerDrag.startY);
      if (!pointerDrag.active) {
        if (dist < 6) return;
        pointerDrag.active = true;
        const g = document.createElement("img");
        g.src = pointerDrag.item.src;
        g.style.cssText =
          "position:fixed;width:76px;height:56px;object-fit:cover;border-radius:8px;" +
          "border:2px solid #f59e0b;box-shadow:0 10px 24px rgba(0,0,0,0.65);pointer-events:none;z-index:9999;opacity:0.92;";
        document.body.appendChild(g);
        pointerDrag.ghost = g;
      }
      if (pointerDrag.ghost) {
        pointerDrag.ghost.style.left = `${ev.clientX + 10}px`;
        pointerDrag.ghost.style.top = `${ev.clientY + 10}px`;
      }
    });

    window.addEventListener("pointerup", (ev) => {
      if (!pointerDrag) return;
      const pd = pointerDrag;
      pointerDrag = null;
      if (pd.ghost) pd.ghost.remove();

      if (!pd.active) {
        // Foi clique simples na miniatura
        selectFilmstripItem(pd.idx);
        return;
      }

      // Foi arrasto! Verificar onde o usuário soltou:
      if (state.activeSubMode === "collage" && els.collageCanvas) {
        const rect = els.collageCanvas.getBoundingClientRect();
        if (ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
          const slotIdx = hitTestCollageSlot(ev.clientX, ev.clientY);
          const targetIdx = slotIdx !== -1 ? slotIdx : state.selectedCollageSlot;
          initCollageSlot(targetIdx, pd.item.img);
          renderCollage();
          showToast(`Foto solta no Quadro ${targetIdx + 1} da colagem.`);
          return;
        }
      }

      // Se soltou sobre o viewport do editor (ou qualquer área de trabalho), abre para edição
      const vp = document.querySelector(`#photo-subview-${state.activeSubMode} .photo-canvas-viewport`);
      if (vp) {
        const r = vp.getBoundingClientRect();
        if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
          selectFilmstripItem(pd.idx);
        }
      }
    });

    window.addEventListener("pointercancel", () => {
      if (!pointerDrag) return;
      if (pointerDrag.ghost) pointerDrag.ghost.remove();
      pointerDrag = null;
    });
  }

  // Drop de arquivos arrastados direto do Windows Explorer em toda a aba Photo Lab
  function setupFileDropZones() {
    document.addEventListener("dragover", (e) => {
      const activePanel = document.querySelector(".view-panel.active");
      if (activePanel && activePanel.id === "view-photo") {
        e.preventDefault();
      }
    });

    document.addEventListener("drop", (e) => {
      const activePanel = document.querySelector(".view-panel.active");
      if (!activePanel || activePanel.id !== "view-photo") return;
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();

      let targetSlot = null;
      if (state.activeSubMode === "collage" && els.collageCanvas) {
        const rect = els.collageCanvas.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          const hit = hitTestCollageSlot(e.clientX, e.clientY);
          if (hit !== -1) targetSlot = hit;
        }
      }
      addFilesToPool(e.dataTransfer.files, targetSlot);
    });
  }

  function handleGlobalPaste(e) {
    const activePanel = document.querySelector(".view-panel.active");
    if (!activePanel || activePanel.id !== "view-photo") return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.indexOf("image") !== -1) {
        const file = item.getAsFile();
        if (file) addFilesToPool([file]);
        break;
      }
    }
  }

  // =========================================================================
  // EDITOR MONOFOTO
  // =========================================================================
  function renderEditor() {
    if (!state.currentImage || !els.mainCanvas) return;

    els.canvasPlaceholder?.classList.add("hidden");
    els.mainCanvas.classList.remove("hidden");
    els.canvasHud?.classList.remove("hidden");

    const base = document.createElement("canvas");
    base.width = state.currentImage.width;
    base.height = state.currentImage.height;
    const bCtx = base.getContext("2d");
    bCtx.drawImage(state.currentImage, 0, 0);

    const adjusted = PhotoEngine.applyAdjustments(base, state.adjustments);
    const framed = PhotoEngine.applyFrame(adjusted, state.adjustments.frame);

    els.mainCanvas.width = framed.width;
    els.mainCanvas.height = framed.height;
    const mCtx = els.mainCanvas.getContext("2d");
    mCtx.clearRect(0, 0, framed.width, framed.height);
    mCtx.drawImage(framed, 0, 0);

    state.workingCanvas = framed;
  }

  function resetEditor() {
    if (!state.currentImage) return;
    resetAdjustments();
    renderPresets();
    renderFrames();
    renderEditor();
    pushHistory();
    showToast("Ajustes restaurados para a foto original.");
  }

  function bindSlider(slider, key, label) {
    if (!slider) return;
    slider.addEventListener("input", () => {
      state.adjustments[key] = parseFloat(slider.value);
      if (label) label.textContent = `${Math.round(state.adjustments[key] * 100)}%`;
      renderEditor();
    });
    slider.addEventListener("change", pushHistory);
  }

  function resetAdjustments() {
    state.adjustments = {
      brightness: 0,
      contrast: 0,
      saturation: 0,
      temp: 0,
      tint: 0,
      vignette: 0,
      bloom: 0,
      sepia: 0,
      grayscale: 0,
      invert: 0,
      sharpness: 0,
      filter: "normal",
      frame: "none",
      gamma: 1.0,
    };
    syncSliders();
  }

  function syncSliders() {
    const adj = state.adjustments;
    if (els.slBrightness) els.slBrightness.value = adj.brightness;
    if (els.slContrast) els.slContrast.value = adj.contrast;
    if (els.slSaturation) els.slSaturation.value = adj.saturation;
    if (els.slTemp) els.slTemp.value = adj.temp;
    if (els.slVignette) els.slVignette.value = adj.vignette;
    if (els.slBloom) els.slBloom.value = adj.bloom;
    if (els.slSharpness) els.slSharpness.value = adj.sharpness || 0;

    if (els.lblBrightness) els.lblBrightness.textContent = `${Math.round(adj.brightness * 100)}%`;
    if (els.lblContrast) els.lblContrast.textContent = `${Math.round(adj.contrast * 100)}%`;
    if (els.lblSaturation) els.lblSaturation.textContent = `${Math.round(adj.saturation * 100)}%`;
    if (els.lblTemp) els.lblTemp.textContent = `${Math.round(adj.temp * 100)}%`;
    if (els.lblVignette) els.lblVignette.textContent = `${Math.round(adj.vignette * 100)}%`;
    if (els.lblBloom) els.lblBloom.textContent = `${Math.round(adj.bloom * 100)}%`;
    if (els.lblSharpness) els.lblSharpness.textContent = `${Math.round((adj.sharpness || 0) * 100)}%`;
  }

  function renderPresets(category = "all") {
    if (!els.presetGrid) return;
    els.presetGrid.innerHTML = "";

    Object.entries(PhotoEngine.FILM_PRESETS).forEach(([key, preset]) => {
      if (category !== "all" && preset.category !== category) return;
      const btn = document.createElement("button");
      btn.className = `btn-filter ${state.adjustments.filter === key ? "active" : ""}`;
      btn.textContent = preset.name;

      btn.addEventListener("click", () => {
        if (!state.currentImage) return showToast("Abra uma foto primeiro.");
        state.adjustments.filter = key;
        const p = preset.params;
        Object.keys(state.adjustments).forEach((k) => {
          if (k === "gamma") state.adjustments.gamma = p.gamma !== undefined ? p.gamma : 1.0;
          else if (k !== "filter" && k !== "frame") state.adjustments[k] = p[k] || 0;
        });
        syncSliders();
        renderPresets(category);
        renderEditor();
        pushHistory();
        showToast(`Filtro "${preset.name}" aplicado.`);
      });

      els.presetGrid.appendChild(btn);
    });
  }

  function renderFrames() {
    if (!els.frameGrid) return;
    els.frameGrid.innerHTML = "";

    Object.entries(PhotoEngine.FRAME_PRESETS).forEach(([key, frame]) => {
      const btn = document.createElement("button");
      btn.className = `btn-frame ${state.adjustments.frame === key ? "active" : ""}`;
      btn.textContent = frame.name;
      btn.addEventListener("click", () => {
        if (!state.currentImage) return showToast("Abra uma foto primeiro.");
        state.adjustments.frame = key;
        renderFrames();
        renderEditor();
        pushHistory();
      });
      els.frameGrid.appendChild(btn);
    });
  }

  function rotateCurrentImage(angle = 90) {
    if (!state.currentImage) return;
    const canvas = document.createElement("canvas");
    if (angle === 90 || angle === 270) {
      canvas.width = state.currentImage.height;
      canvas.height = state.currentImage.width;
    } else {
      canvas.width = state.currentImage.width;
      canvas.height = state.currentImage.height;
    }
    const ctx = canvas.getContext("2d");
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.drawImage(state.currentImage, -state.currentImage.width / 2, -state.currentImage.height / 2);

    const dataUrl = canvas.toDataURL();
    const rotatedImg = new Image();
    rotatedImg.onload = () => {
      state.currentImage = rotatedImg;
      if (state.currentImageIndex >= 0 && state.filmstripPool[state.currentImageIndex]) {
        state.filmstripPool[state.currentImageIndex].img = rotatedImg;
        state.filmstripPool[state.currentImageIndex].src = dataUrl;
        renderFilmstrip();
      }
      renderEditor();
      pushHistory();
    };
    rotatedImg.src = dataUrl;
  }

  function flipCurrentImage() {
    if (!state.currentImage) return;
    const canvas = document.createElement("canvas");
    canvas.width = state.currentImage.width;
    canvas.height = state.currentImage.height;
    const ctx = canvas.getContext("2d");
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(state.currentImage, 0, 0);

    const dataUrl = canvas.toDataURL();
    const flippedImg = new Image();
    flippedImg.onload = () => {
      state.currentImage = flippedImg;
      if (state.currentImageIndex >= 0 && state.filmstripPool[state.currentImageIndex]) {
        state.filmstripPool[state.currentImageIndex].img = flippedImg;
        state.filmstripPool[state.currentImageIndex].src = dataUrl;
        renderFilmstrip();
      }
      renderEditor();
      pushHistory();
    };
    flippedImg.src = dataUrl;
  }

  function setEditorZoom(zoom) {
    state.editorZoom = Math.max(0.4, Math.min(3.5, zoom));
    if (els.mainCanvas) {
      els.mainCanvas.style.transform = `scale(${state.editorZoom})`;
      els.mainCanvas.style.transformOrigin = "center center";
    }
    if (els.hudZoomLevel) {
      els.hudZoomLevel.textContent = `${Math.round(state.editorZoom * 100)}%`;
    }
  }

  function fitEditorCanvas() {
    setEditorZoom(1.0);
  }

  function startCompare() {
    if (!state.currentImage || !els.mainCanvas) return;
    state.isComparing = true;
    els.mainCanvas.width = state.currentImage.width;
    els.mainCanvas.height = state.currentImage.height;
    const ctx = els.mainCanvas.getContext("2d");
    ctx.clearRect(0, 0, els.mainCanvas.width, els.mainCanvas.height);
    ctx.drawImage(state.currentImage, 0, 0);
  }

  function stopCompare() {
    if (!state.isComparing) return;
    state.isComparing = false;
    renderEditor();
  }

  function toggleCanvasFullscreen() {
    const vp = document.querySelector(`#photo-subview-${state.activeSubMode} .photo-canvas-viewport`);
    if (!vp) return;
    if (!document.fullscreenElement) vp.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }

  // =========================================================================
  // KOKON PRESETS
  // =========================================================================
  function applyKokonPrompt() {
    if (!state.currentImage) return showToast("Abra uma foto primeiro.");
    const text = (els.kokonInput?.value || "").toLowerCase().trim();
    if (text.includes("dourad") || text.includes("gold") || text.includes("quente")) applyKokonPreset("gold");
    else if (text.includes("dark") || text.includes("titan") || text.includes("escur") || text.includes("somb")) applyKokonPreset("obsidian");
    else if (text.includes("isol") || text.includes("foco") || text.includes("vinheta")) applyKokonPreset("isolate");
    else applyKokonPreset("muscle");
  }

  window.applyKokonPreset = function (preset) {
    if (!state.currentImage) return showToast("Abra uma foto primeiro.");
    if (preset === "muscle") {
      Object.assign(state.adjustments, {
        brightness: -0.03, contrast: 0.26, saturation: 0.14, temp: 0.04,
        vignette: 0.32, bloom: 0.10, sharpness: 0.45, filter: "velvia", gamma: 1.0,
      });
      showToast("Preset Foco Muscular aplicado.");
    } else if (preset === "gold") {
      Object.assign(state.adjustments, {
        brightness: 0.06, contrast: 0.18, saturation: 0.22, temp: 0.22,
        vignette: 0.20, bloom: 0.25, sharpness: 0.25, filter: "juno", gamma: 1.0,
      });
      showToast("Preset Golden Hour aplicado.");
    } else if (preset === "obsidian") {
      Object.assign(state.adjustments, {
        brightness: -0.08, contrast: 0.32, saturation: -0.14, temp: -0.05,
        vignette: 0.50, bloom: 0.08, sharpness: 0.35, filter: "cinema", gamma: 1.0,
      });
      showToast("Preset Dark Titan aplicado.");
    } else if (preset === "isolate") {
      Object.assign(state.adjustments, {
        brightness: 0.03, contrast: 0.22, saturation: 0.08, temp: 0.0,
        vignette: 0.65, bloom: 0.15, sharpness: 0.55, filter: "clarendon", gamma: 1.0,
      });
      showToast("Preset Foco Atleta aplicado.");
    }
    syncSliders();
    renderPresets();
    renderEditor();
    pushHistory();
  };

  // =========================================================================
  // UNDO / REDO
  // =========================================================================
  function pushHistory() {
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push({ adjustments: { ...state.adjustments } });
    state.historyIndex++;
    updateHistoryButtons();
  }

  function undo() {
    if (state.historyIndex > 0) {
      state.historyIndex--;
      state.adjustments = { ...state.history[state.historyIndex].adjustments };
      syncSliders();
      renderPresets();
      renderFrames();
      renderEditor();
      updateHistoryButtons();
      showToast("Desfeito (Ctrl+Z)");
    }
  }

  function redo() {
    if (state.historyIndex < state.history.length - 1) {
      state.historyIndex++;
      state.adjustments = { ...state.history[state.historyIndex].adjustments };
      syncSliders();
      renderPresets();
      renderFrames();
      renderEditor();
      updateHistoryButtons();
      showToast("Refeito (Ctrl+Y)");
    }
  }

  function updateHistoryButtons() {
    if (els.btnUndo) els.btnUndo.disabled = state.historyIndex <= 0;
    if (els.btnRedo) els.btnRedo.disabled = state.historyIndex >= state.history.length - 1;
  }

  // =========================================================================
  // COLAGENS INTERATIVAS (Conectado a PhotoEngine.renderInteractiveCollage)
  // =========================================================================
  function hitTestCollageSlot(clientX, clientY) {
    if (!els.collageCanvas) return -1;
    const rect = els.collageCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    const scaleX = els.collageCanvas.width / rect.width;
    const scaleY = els.collageCanvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    const slotRects = PhotoEngine.getSlotRects(
      state.collageTemplate,
      state.collageWidth,
      state.collageHeight,
      state.collagePadding,
      state.collageGap
    );
    return slotRects.findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  }

  function setupCollageEvents() {
    document.querySelectorAll(".btn-collage-tmpl")?.forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".btn-collage-tmpl").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.collageTemplate = btn.dataset.template;
        state.selectedCollageSlot = 0;
        renderCollage();
        showToast(`Modelo "${btn.textContent.trim()}" aplicado.`);
      });
    });

    els.slCollageMargin?.addEventListener("input", (e) => {
      state.collagePadding = parseInt(e.target.value, 10);
      if (els.lblCollageMargin) els.lblCollageMargin.textContent = `${state.collagePadding}px`;
      renderCollage();
    });

    els.slCollageGap?.addEventListener("input", (e) => {
      state.collageGap = parseInt(e.target.value, 10);
      if (els.lblCollageGap) els.lblCollageGap.textContent = `${state.collageGap}px`;
      renderCollage();
    });

    els.slCollageRound?.addEventListener("input", (e) => {
      state.collageRadius = parseInt(e.target.value, 10);
      if (els.lblCollageRound) els.lblCollageRound.textContent = `${state.collageRadius}px`;
      renderCollage();
    });

    els.colorCollageBg?.addEventListener("input", (e) => {
      state.collageBg = e.target.value;
      renderCollage();
    });

    els.slCollageSlotZoom?.addEventListener("input", (e) => {
      const slot = state.collageSlots[state.selectedCollageSlot];
      if (!slot) return;
      slot.zoom = parseFloat(e.target.value);
      if (els.lblCollageSlotZoom) els.lblCollageSlotZoom.textContent = `${Math.round(slot.zoom * 100)}%`;
      renderCollage();
    });

    els.btnRotateCollageSlot?.addEventListener("click", () => {
      const slot = state.collageSlots[state.selectedCollageSlot];
      if (!slot || !slot.image) return;
      slot.rotation = ((slot.rotation || 0) + 90) % 360;
      renderCollage();
    });

    els.btnFilterCollageSlot?.addEventListener("click", () => {
      const slot = state.collageSlots[state.selectedCollageSlot];
      if (!slot || !slot.image) return;
      const filters = ["normal", "grayscale", "sepia", "velvia"];
      const cur = filters.indexOf(slot.filter || "normal");
      slot.filter = filters[(cur + 1) % filters.length];
      showToast(`Filtro do Quadro ${state.selectedCollageSlot + 1}: ${slot.filter}`);
      renderCollage();
    });

    els.btnClearCollageSlot?.addEventListener("click", () => {
      state.collageSlots[state.selectedCollageSlot] = { empty: true };
      renderCollage();
    });

    els.collageCanvas?.addEventListener("pointerdown", (e) => {
      const clickedIdx = hitTestCollageSlot(e.clientX, e.clientY);
      if (clickedIdx !== -1) {
        state.selectedCollageSlot = clickedIdx;
        state.isPanningCollage = true;
        state.panStart = { x: e.clientX, y: e.clientY };
        try { els.collageCanvas.setPointerCapture(e.pointerId); } catch (_) {}
        syncSlotControls();
        renderCollage();
      }
    });

    els.collageCanvas?.addEventListener("pointermove", (e) => {
      if (!state.isPanningCollage) return;
      const slot = state.collageSlots[state.selectedCollageSlot];
      if (!slot || !slot.image) return;

      const dx = e.clientX - state.panStart.x;
      const dy = e.clientY - state.panStart.y;
      state.panStart = { x: e.clientX, y: e.clientY };

      const rect = els.collageCanvas.getBoundingClientRect();
      const scaleFactor = rect.width ? state.collageWidth / rect.width : 1;
      slot.panX = (slot.panX || 0) + dx * scaleFactor;
      slot.panY = (slot.panY || 0) + dy * scaleFactor;
      renderCollage();
    });

    const endPan = () => { state.isPanningCollage = false; };
    els.collageCanvas?.addEventListener("pointerup", endPan);
    els.collageCanvas?.addEventListener("pointercancel", endPan);

    els.collageCanvas?.addEventListener("wheel", (e) => {
      e.preventDefault();
      const slot = state.collageSlots[state.selectedCollageSlot];
      if (!slot || !slot.image) return;
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      slot.zoom = Math.max(0.5, Math.min(3.5, (slot.zoom || 1.0) + delta));
      syncSlotControls();
      renderCollage();
    }, { passive: false });
  }

  function initCollageSlot(idx, img) {
    state.collageSlots[idx] = {
      image: img,
      zoom: 1.0,
      panX: 0,
      panY: 0,
      rotation: 0,
      filter: "normal",
    };
    state.selectedCollageSlot = idx;
    syncSlotControls();
  }

  function fillFirstEmptyCollageSlot(img) {
    const slotRects = PhotoEngine.getSlotRects(
      state.collageTemplate,
      state.collageWidth,
      state.collageHeight,
      state.collagePadding,
      state.collageGap
    );
    for (let i = 0; i < slotRects.length; i++) {
      if (!state.collageSlots[i] || !state.collageSlots[i].image) {
        initCollageSlot(i, img);
        return;
      }
    }
    initCollageSlot(state.selectedCollageSlot, img);
  }

  function syncSlotControls() {
    const slot = state.collageSlots[state.selectedCollageSlot];
    if (els.slCollageSlotZoom) {
      const z = slot && slot.image ? slot.zoom || 1.0 : 1.0;
      els.slCollageSlotZoom.value = z;
      if (els.lblCollageSlotZoom) els.lblCollageSlotZoom.textContent = `${Math.round(z * 100)}%`;
    }
  }

  function renderCollage(forExport = false) {
    if (!els.collageCanvas) return null;

    const slotRects = PhotoEngine.getSlotRects(
      state.collageTemplate,
      state.collageWidth,
      state.collageHeight,
      state.collagePadding,
      state.collageGap
    );

    if (state.filmstripPool.length > 0) {
      slotRects.forEach((_, idx) => {
        if (!state.collageSlots[idx]) {
          const poolItem = state.filmstripPool[idx % state.filmstripPool.length];
          if (poolItem) {
            state.collageSlots[idx] = {
              image: poolItem.img,
              zoom: 1.0,
              panX: 0,
              panY: 0,
              rotation: 0,
              filter: "normal",
            };
          }
        }
      });
    }

    const rendered = PhotoEngine.renderInteractiveCollage(state.collageSlots, state.collageTemplate, {
      width: state.collageWidth,
      height: state.collageHeight,
      padding: state.collagePadding,
      gap: state.collageGap,
      radius: state.collageRadius,
      bgColor: state.collageBg,
      selectedSlotIndex: forExport ? -1 : state.selectedCollageSlot,
    });

    if (forExport) return rendered;

    els.collageCanvas.width = rendered.width;
    els.collageCanvas.height = rendered.height;
    const ctx = els.collageCanvas.getContext("2d");
    ctx.clearRect(0, 0, rendered.width, rendered.height);
    ctx.drawImage(rendered, 0, 0);
    return rendered;
  }

  // =========================================================================
  // COMBINAR FOTOS (Conectado a PhotoEngine.combineImagesAdvanced)
  // =========================================================================
  function setupCombineEvents() {
    els.btnModeDown?.addEventListener("click", () => setCombineMode("down"));
    els.btnModeSide?.addEventListener("click", () => setCombineMode("side"));
    els.btnModeChecker?.addEventListener("click", () => setCombineMode("checker"));

    els.slCombineCols?.addEventListener("input", (e) => {
      state.combineColumns = parseInt(e.target.value, 10);
      if (els.lblCombineCols) els.lblCombineCols.textContent = state.combineColumns;
      renderCombine();
    });

    els.slCombineOuterMargin?.addEventListener("input", (e) => {
      state.combineOuterMargin = parseInt(e.target.value, 10);
      if (els.lblCombineOuterMargin) els.lblCombineOuterMargin.textContent = `${state.combineOuterMargin}px`;
      renderCombine();
    });

    els.slCombineInterval?.addEventListener("input", (e) => {
      state.combineInterval = parseInt(e.target.value, 10);
      if (els.lblCombineInterval) els.lblCombineInterval.textContent = `${state.combineInterval}px`;
      renderCombine();
    });

    els.slCombineRound?.addEventListener("input", (e) => {
      state.combineRound = parseInt(e.target.value, 10);
      if (els.lblCombineRound) els.lblCombineRound.textContent = `${state.combineRound}px`;
      renderCombine();
    });

    els.colorCombineMargin?.addEventListener("input", (e) => {
      state.combineMarginColor = e.target.value;
      renderCombine();
    });
  }

  function setCombineMode(mode) {
    state.combineMode = mode;
    [els.btnModeDown, els.btnModeSide, els.btnModeChecker].forEach((btn) => {
      if (!btn) return;
      const isTarget =
        (mode === "down" && btn.id === "btnModeDown") ||
        (mode === "side" && btn.id === "btnModeSide") ||
        (mode === "checker" && btn.id === "btnModeChecker");
      btn.classList.toggle("active", isTarget);
    });
    renderCombine();
  }

  function renderCombine() {
    if (!els.combineCanvas) return;
    const images = state.filmstripPool.map((i) => i.img);
    if (!images.length) {
      els.combineCanvas.width = 800;
      els.combineCanvas.height = 400;
      const ctx = els.combineCanvas.getContext("2d");
      ctx.fillStyle = "#10121a";
      ctx.fillRect(0, 0, 800, 400);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 18px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Adicione 2 ou mais fotos na barra superior para combinar", 400, 200);
      if (els.lblCombineCanvasSize) els.lblCombineCanvasSize.textContent = "0 × 0 px";
      return;
    }

    const rendered = PhotoEngine.combineImagesAdvanced(images, {
      mode: state.combineMode,
      columns: state.combineColumns,
      outerMargin: state.combineOuterMargin,
      interval: state.combineInterval,
      round: state.combineRound,
      marginColor: state.combineMarginColor,
      resizeRatio: 100,
    });

    if (!rendered) return;
    els.combineCanvas.width = rendered.width;
    els.combineCanvas.height = rendered.height;
    const ctx = els.combineCanvas.getContext("2d");
    ctx.drawImage(rendered, 0, 0);

    if (els.lblCombineCanvasSize) {
      els.lblCombineCanvasSize.textContent = `${rendered.width} × ${rendered.height} px`;
    }
  }

  // =========================================================================
  // ESTÚDIO DE IMPRESSÃO (Conectado a PhotoEngine.renderPrintPage)
  // =========================================================================
  function setupPrintEvents() {
    els.btnTriggerPrint?.addEventListener("click", executeBrowserPrint);
    els.selPrintPaper?.addEventListener("change", (e) => {
      state.printPaper = e.target.value;
      renderPrint();
    });
    els.radPrintPortrait?.addEventListener("change", () => {
      state.printOrientation = "portrait";
      renderPrint();
    });
    els.radPrintLandscape?.addEventListener("change", () => {
      state.printOrientation = "landscape";
      renderPrint();
    });
    els.selPrintSize?.addEventListener("change", (e) => {
      state.printPhotoSize = e.target.value;
      renderPrint();
    });
    els.slPrintInterval?.addEventListener("input", (e) => {
      state.printIntervalMm = parseInt(e.target.value, 10);
      if (els.lblPrintInterval) els.lblPrintInterval.textContent = `${state.printIntervalMm} mm`;
      renderPrint();
    });
    els.radPrintPaperFull?.addEventListener("change", () => {
      state.printFitMode = "paper_full";
      renderPrint();
    });
    els.radPrintImageFull?.addEventListener("change", () => {
      state.printFitMode = "image_full";
      renderPrint();
    });
    els.chkPrintOutline?.addEventListener("change", (e) => {
      state.printDrawOutline = e.target.checked;
      renderPrint();
    });
    els.chkPrintAutoRotate?.addEventListener("change", (e) => {
      state.printAutoRotate = e.target.checked;
      renderPrint();
    });
    els.slPrintGamma?.addEventListener("input", (e) => {
      state.printGamma = parseFloat(e.target.value);
      renderPrint();
    });
    els.btnResetPrintGamma?.addEventListener("click", () => {
      state.printGamma = 1.0;
      if (els.slPrintGamma) els.slPrintGamma.value = 1.0;
      renderPrint();
    });
    els.btnFilterPrintGray?.addEventListener("click", () => {
      state.printFilter = "grayscale";
      renderPrint();
    });
    els.btnFilterPrintSepia?.addEventListener("click", () => {
      state.printFilter = "sepia";
      renderPrint();
    });
    els.btnFilterPrintReset?.addEventListener("click", () => {
      state.printFilter = "normal";
      renderPrint();
    });
  }

  function renderPrint() {
    if (!els.printCanvas) return;
    const images = state.filmstripPool.map((i) => i.img);

    const res = PhotoEngine.renderPrintPage(images, {
      paper: state.printPaper,
      orientation: state.printOrientation,
      photoSize: state.printPhotoSize,
      intervalMm: state.printIntervalMm,
      fitMode: state.printFitMode,
      drawOutline: state.printDrawOutline,
      autoRotate: state.printAutoRotate,
      gamma: state.printGamma,
      filter: state.printFilter,
      dpi: 200,
    });

    els.printCanvas.width = res.canvas.width;
    els.printCanvas.height = res.canvas.height;
    const ctx = els.printCanvas.getContext("2d");
    ctx.drawImage(res.canvas, 0, 0);

    if (els.lblPrintPaperInfo) {
      els.lblPrintPaperInfo.textContent = `Área Imprimível: ${res.printableW} × ${res.printableH} mm`;
    }
    if (els.lblPrintCount) {
      els.lblPrintCount.textContent = `${res.photosPerPage} fotos por página (${res.cols}×${res.rows})`;
    }
  }

  function executeBrowserPrint() {
    if (!els.printCanvas) return;
    const dataUrl = els.printCanvas.toDataURL("image/png");
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      triggerDownload(dataUrl, `folha_impressao_${state.printPaper}_${Date.now()}.png`);
      showToast("Folha de impressão baixada em alta resolução para imprimir.");
      return;
    }
    printWindow.document.write(`<!DOCTYPE html><html><head><title>Imprimir — Photo Lab</title>
      <style>@page{size:auto;margin:0}body{margin:0;display:flex;align-items:center;justify-content:center}img{max-width:100%;height:auto;display:block}</style>
      </head><body onload="window.print();window.close();"><img src="${dataUrl}"></body></html>`);
    printWindow.document.close();
  }

  // =========================================================================
  // SPLITTER (Conectado a PhotoEngine.splitImage)
  // =========================================================================
  function setupSplitterEvents() {
    els.btnExecuteSplit?.addEventListener("click", executeSplitter);
  }

  function renderSplitterPreview() {
    if (!els.splitPiecesContainer) return;
    if (!state.currentImage) {
      els.splitPiecesContainer.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:30px;color:var(--text-secondary);">Abra ou selecione uma foto na barra superior para fatiar.</div>`;
      return;
    }
    const srcUrl = state.filmstripPool[state.currentImageIndex]?.src || "";
    els.splitPiecesContainer.innerHTML = `
      <div style="grid-column: 1 / -1; text-align:center; padding: 20px; color: var(--text-secondary);">
        <img src="${srcUrl}" style="max-height: 240px; border-radius: 8px; border: 1px solid var(--border-subtle); margin-bottom: 12px; display:inline-block;">
        <div>Imagem pronta para fatiar (${state.currentImage.width} × ${state.currentImage.height} px).</div>
        <div style="font-size: 11px; margin-top: 4px;">Defina colunas/linhas e clique em "Fatiar Imagem Ativa".</div>
      </div>
    `;
  }

  function executeSplitter() {
    const sourceImg = state.workingCanvas || state.currentImage;
    if (!sourceImg || !els.splitPiecesContainer) {
      showToast("Selecione uma foto na barra superior primeiro.");
      return;
    }

    const cols = Math.max(1, Math.min(10, parseInt(els.splitCols?.value || "3", 10)));
    const rows = Math.max(1, Math.min(10, parseInt(els.splitRows?.value || "1", 10)));
    const pieces = PhotoEngine.splitImage(sourceImg, cols, rows);

    els.splitPiecesContainer.innerHTML = "";
    pieces.forEach((piece, idx) => {
      const dataUrl = piece.canvas.toDataURL("image/png");
      const card = document.createElement("div");
      card.style.cssText =
        "background:var(--bg-card);border:1px solid var(--border-subtle);border-radius:var(--radius-sm);" +
        "padding:10px;display:flex;flex-direction:column;gap:8px;";

      const img = document.createElement("img");
      img.src = dataUrl;
      img.style.cssText = "width:100%;border-radius:4px;";

      const label = document.createElement("div");
      label.style.cssText = "font-size:11px;font-weight:700;";
      label.textContent = `Fatia ${idx + 1} (Col ${piece.col} × Lin ${piece.row}) — ${piece.canvas.width}×${piece.canvas.height}px`;

      const btnDl = document.createElement("button");
      btnDl.className = "btn btn-secondary btn-sm btn-block";
      btnDl.textContent = "Baixar Fatia PNG";
      btnDl.onclick = () => triggerDownload(dataUrl, piece.filename || `fatia_${idx + 1}.png`);

      card.appendChild(img);
      card.appendChild(label);
      card.appendChild(btnDl);
      els.splitPiecesContainer.appendChild(card);
    });

    showToast(`Imagem fatiada em ${pieces.length} partes.`);
  }

  // =========================================================================
  // EXPORT & CLIPBOARD
  // =========================================================================
  function getActiveCanvas(cleanForExport = false) {
    if (state.activeSubMode === "editor") return state.workingCanvas || els.mainCanvas;
    if (state.activeSubMode === "collage") return cleanForExport ? renderCollage(true) : els.collageCanvas;
    if (state.activeSubMode === "combine") return els.combineCanvas;
    if (state.activeSubMode === "print") return els.printCanvas;
    return state.workingCanvas || els.mainCanvas;
  }

  function openExportModal() {
    const cvs = getActiveCanvas(true);
    if (!cvs || !cvs.width) {
      showToast("Nenhuma imagem disponível para exportar.");
      return;
    }
    els.photoExportModal?.classList.remove("hidden");
  }

  window.closePhotoExportModal = function () {
    els.photoExportModal?.classList.add("hidden");
  };

  window.confirmPhotoExport = async function () {
    const cvs = getActiveCanvas(true);
    if (!cvs) return;

    const fmtCard = document.querySelector("#photoExportModal .fmt-card.active");
    const format = fmtCard?.dataset.fmt || "webp";
    const quality = parseInt(document.getElementById("exportQuality")?.value || "95", 10) / 100;
    const filename = `montanha_photo_${Date.now()}`;

    if (format === "psd") {
      const btn = document.getElementById("btnConfirmExportText");
      if (btn) btn.textContent = "Convertendo PSD...";
      try {
        const dataUrl = cvs.toDataURL("image/png");
        const res = await fetch("/api/artcraft/export-psd", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: dataUrl, filename: filename + ".psd" }),
        });
        const ct = res.headers.get("Content-Type") || "";
        if (res.ok && ct.includes("photoshop")) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          triggerDownload(url, `${filename}.psd`);
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          showToast("Arquivo PSD exportado com sucesso.");
        } else {
          const errData = await res.json().catch(() => ({}));
          showToast(errData.error || "PhotoCraft CLI não instalado — use PNG 24-bit sem perdas.");
        }
      } catch (err) {
        showToast("Falha na exportação PSD: " + err.message);
      } finally {
        if (btn) btn.textContent = "Baixar Imagem";
        window.closePhotoExportModal();
      }
      return;
    }

    let mime = "image/webp";
    let ext = "webp";
    if (format === "png") {
      mime = "image/png";
      ext = "png";
    } else if (format === "jpeg") {
      mime = "image/jpeg";
      ext = "jpg";
    }

    const dataUrl = cvs.toDataURL(mime, quality);
    triggerDownload(dataUrl, `${filename}.${ext}`);
    window.closePhotoExportModal();
    showToast(`Imagem salva como ${filename}.${ext}`);
  };

  async function copyActiveCanvasToClipboard() {
    const cvs = getActiveCanvas(true);
    if (!cvs) {
      showToast("Nenhuma imagem ativa para copiar.");
      return;
    }
    try {
      cvs.toBlob(async (blob) => {
        if (!blob) return;
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        showToast("Imagem copiada para a área de transferência (Ctrl+V).");
      });
    } catch (err) {
      showToast("Erro ao copiar: " + err.message);
    }
  }

  function triggerDownload(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function showToast(msg) {
    if (typeof window.showHudToast === "function") {
      window.showHudToast(msg);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  return {
    init,
    addPhotoFromUrl,
    addFilesToPool,
    selectFilmstripItem,
    switchSubMode,
    getActiveCanvas,
    openExportModal,
    resetEditor,
    renderEditor,
    renderCollage,
    renderCombine,
    renderPrint,
  };
})();
