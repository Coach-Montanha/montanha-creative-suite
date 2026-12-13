# Graphify Knowledge Graph Report

## 📌 Project Architecture Overview
- **Root Directory:** `C:\Users\Administrator\Documents\Projetos\Ecossistema Montanha\Montanha Creative`
- **Total Indexable Files:** 19
- **Total Relationships:** 48

## 🏛️ Key Modules ("God Nodes")
- **`photo_lab.js`** (55.3 KB) — Exporta: `init, cacheDom, bindEvents, switchSubMode, addFilesToPool`
- **`app.js`** (33.8 KB) — Exporta: `showHudToast, switchTab, triggerDownload, addModifier, drawCanvasLoading`
- **`engine/image_gen.py`** (11.6 KB) — Exporta: `build_prompt, _secret, ProviderError, _request, GeminiProvider`
- **`engine_photo.js`** (30.0 KB) — Exporta: `factor, sr, sg, sb, px`
- **`server.py`** (12.3 KB) — Exporta: `SafeLogWriter, load_config, save_config, SuiteHandler, run_server`
- **`cli_runner.py`** (4.5 KB) — Exporta: `load_config, main`
- **`engine/craft_bridge.py`** (3.1 KB) — Exporta: `CraftBridge`
- **`engine/downloader_engine.py`** (1.9 KB) — Exporta: `DownloaderEngine`
- **`engine/media_lab_bridge.py`** (4.8 KB) — Exporta: `MediaBridge`
- **`engine/motion_engine.py`** (11.7 KB) — Exporta: `MotionEngine`

## 🔗 Dependency Map
### `cli_runner.py`
  Imports: `os`, `sys`, `json`, `argparse`, `engine`

### `engine/craft_bridge.py`
  Imports: `os`, `subprocess`, `json`

### `engine/downloader_engine.py`
  Imports: `os`, `subprocess`, `time`

### `engine/image_gen.py`
  Imports: `base64`, `collections`, `hashlib`, `json`, `os`, `queue`, `random`, `threading`, `time`, `urllib.error`, `urllib.parse`, `urllib.request`, `uuid`

### `engine/media_lab_bridge.py`
  Imports: `os`, `json`, `glob`

### `engine/motion_engine.py`
  Imports: `os`, `subprocess`, `time`, `re`, `json`, `urllib.request`, `urllib.parse`

### `engine/neural_engine.py`
  Imports: `os`, `time`

### `engine/__init__.py`
  Imports: `.media_lab_bridge`, `.craft_bridge`, `.motion_engine`, `.neural_engine`, `.downloader_engine`, `.image_gen`

### `server.py`
  Imports: `os`, `sys`, `json`, `urllib.parse`, `http.server`, `engine`

## ⚡ Zero-Token Context Usage
Utilize este relatório como referência primária de arquitetura para evitar chamadas de leitura desnecessárias.
