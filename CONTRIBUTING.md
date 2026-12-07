# Como contribuir

## Fluxo

1. Crie uma branch a partir da `main`.
2. Antes de abrir o PR, rode `python server.py` e confirme que o hub abre em `http://127.0.0.1:8780/`, e rode os scripts relevantes em `tools/`.
3. Abra o PR para a `main` descrevendo o que mudou e como foi testado. **Não mergeie direto na `main`.**

## Regras

- Não commite chaves, tokens ou credenciais — veja [SECURITY.md](SECURITY.md).
- Não commite o seu `config.json` pessoal: copie `config.example.json` e ajuste localmente.
- Não commite `Data/server.log`, `output/` nem `temp/`.
- Siga a arquitetura descrita em [PROJECT.md](PROJECT.md) e no [AGENTS.md](AGENTS.md).
