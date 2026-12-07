# Montanha Creative Suite

Plataforma criativa unificada e offline do Ecossistema Montanha (v3.0 Pro): funde **Montanha Video Studio**, **Montanha Photo Lab** e **Canvix Studio** num único hub local, sem custos de nuvem.

- **Docs de referência:** [PROJECT.md](PROJECT.md) (arquitetura/spec), [STATE.md](STATE.md) (estado atual), [ROADMAP.md](ROADMAP.md) (v3.1 pendente).
- **Regras para agentes:** [AGENTS.md](AGENTS.md).

## Os 4 motores (+ central de mídias)

1. **Vídeo Studio (9:16 & Reels)** — renderizador headless FFmpeg local, narração neural pt-BR (`pt-BR-AntonioNeural`, `pt-BR-FranciscaNeural` via edge-tts), masterização de áudio 24-bit/48kHz (SoundCraft CLI ou Loudnorm FFmpeg), legendas animadas estilo Hormozi.
2. **Photo Lab** — edição pro (curvas, brilho, vinheta, bloom), 18 filtros/LUTs, colagens, modos Combinar/Divisor de Fatias para Carrossel/Montagem para Impressão, exportação `.psd` via PhotoCraft CLI.
3. **Canvix Design** — canvas vetorial para capas, anúncios e stories, exportação 1080p/2K/4K em WebP e PNG.
4. **AI Text-to-Photo (Flux.1)** — fila local assíncrona de geração fotorrealista com fallback em cascata (HuggingFace, Pollinations, Wikimedia), cache em disco e envio direto ao Photo Lab.
5. **Central de Mídias & Google Drive** — ponte com o acervo do Google Drive.

## Arquitetura

- **Launcher desktop:** `SuiteLauncher.cs` (C# .NET Framework 4.8) — sobe o `server.py`, aguarda resposta na porta 8780 (máx. 10 s) e abre o Edge em modo app com perfil isolado em `Data\Profile`. O executável compilado (`MontanhaCreative.exe`) **não está neste repositório**.
- **Backend:** `server.py` (Python, `ThreadingHTTPServer`) em `http://127.0.0.1:8780/`, com proteção contra CSRF/Host rebind; log em `Data/server.log`.
- **Frontend:** zero dependências externas — HTML5 + CSS3 (design system Apple HIG/Stageshow) + JS modular (`app.js`, `engine_photo.js`).
- **Motores:** `engine/` (`MediaBridge`, `CraftBridge`, `MotionEngine`, `NeuralEngine`, `DownloaderEngine`, `ImageService`) e ponte com a suíte Craft instalada em `C:\Program Files` (PhotoCraft, SoundCraft, FilmCraft, VectorCraft, PdfCraft, EffectCraft, LightCraft).
- **CLI:** `cli_runner.py` — renderizador headless em lote (`--text`, `--script-file`, `--title`, `--format 9:16|1:1|16:9`).

## Como rodar

```bash
python server.py
```

Depois abra `http://127.0.0.1:8780/` no navegador. Porta padrão **8780** (`run_server(port=8780)` em `server.py`); no Windows, o launcher C# faz isso automaticamente.

**Como compilar o `MontanhaCreative.exe`: não verificado** — o fonte `SuiteLauncher.cs` existe, mas o comando de compilação não está documentado neste repositório. Não invente o passo a passo.

**Dependências Python: não verificado** — não há `requirements.txt`; `server.py` e `engine/` usam biblioteca padrão no trecho verificado, mas as dependências completas (ex.: edge-tts para narração) não foram confirmadas. Rode e documente o que faltar antes de afirmar.

## Configuração

`config.json` contém **só caminhos locais da máquina do Coach** (pastas do Drive, dos motores Craft e de saída) e host/porta — **não contém chaves, tokens ou senhas** (verificado). Mesmo assim, ele é específico da máquina do Coach e não reproduz em outro computador.

**Cada desenvolvedor deve copiar `config.example.json` para `config.json` e ajustar os caminhos locais** — nunca commite o seu `config.json` com caminhos pessoais. Não edite o `config.json` do repositório sem necessidade.

| Chave | Exemplo |
|---|---|
| `host` / `port` | `127.0.0.1` / `8780` |
| `gdrive_path` | caminho local do Google Drive |
| `media_lab_path` | caminho local do montanha-media-lab |
| `output_dir` / `temp_dir` | pastas de saída e temporários |
| `default_voice` | `pt-BR-AntonioNeural` |
| `craft_engines.*` | caminhos dos CLIs da suíte Craft em `C:\Program Files` |

## Testes

`tools/` traz scripts de verificação (`verify_all_4_engines.py`, `test_server_endpoints.py`, `verify_buttons.py`, entre outros). Como rodá-los e o que cada um cobre **não está documentado** — verificado apenas que existem. Rode-os e documente o resultado antes de afirmar cobertura.

## Licença

[MIT](LICENSE)
