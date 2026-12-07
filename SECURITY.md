# Política de segurança

## Reportar uma vulnerabilidade

Não abra uma issue pública com os detalhes. Abra um **GitHub Security Advisory** neste repositório (aba Security) ou contate o mantenedor (@Coach-Montanha) descrevendo o problema, o impacto e, se possível, como reproduzir.

## Regras

- Nunca commite chaves de API, tokens, senhas ou credenciais. `config.json` deve conter só caminhos locais — verificado que o atual não tem segredos; mantenha assim.
- O servidor (`server.py`) escuta só em `127.0.0.1:8780` e é um app local/offline por desenho: não o exponha na rede nem remova as proteções contra CSRF/Host rebind sem revisão.
- Os motores Craft são executáveis locais em `C:\Program Files` — não aponte `config.json` para binários de origem não confiável.
