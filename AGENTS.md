# AGENTS.md — montanha-creative-suite

## Projeto

Hub criativo offline (v3.0 Pro): Video Studio + Photo Lab + Canvix + AI Text-to-Photo (Flux.1) + Central de Mídias. Launcher C# (`SuiteLauncher.cs`) + backend Python (`server.py`, porta 8780) + frontend zero-deps (`index.html`, `app.js`, `engine_photo.js`).

## Rodar

```bash
python server.py     # http://127.0.0.1:8780/
```

## Regras

- **Nunca commitar segredos.** `config.json` só tem caminhos locais — mantenha assim: sem chaves, tokens ou senhas. Cada dev copia `config.example.json` para `config.json` e ajusta os caminhos da própria máquina. **Não edite o `config.json` do repositório sem necessidade.**
- **Não commite `Data/server.log`, `output/` nem `temp/`** gerados em execução.
- `server.py` escuta só em `127.0.0.1:8780` — não exponha o servidor na rede.
- Mudanças nos motores ficam em `engine/`; mudanças de UI em `index.html`/`app.js`/`engine_photo.js`. Não misture os dois num único PR grande.
- Verificações em `tools/` (`verify_all_4_engines.py`, `test_server_endpoints.py`) — rode as relevantes antes de abrir o PR.

## Não verificado

- Comando de compilação do `MontanhaCreative.exe`, dependências Python completas e cobertura dos scripts em `tools/` — ver README.
