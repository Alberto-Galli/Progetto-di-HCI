# Istruzioni per l'avvio del dev server (localhost / anteprima)

Questo repository contiene tre progetti web principali:
- `prototipo/` — App principale (Vite + React, porta default `5173`, usa `prototipo/.env.local` gitignored per `VITE_GEMINI_API_KEY`)
- `figma-prototype/` — Prototipo Figma (Vite + React)
- `website-v2/` — Sito statico HTML/CSS/JS

Quando l'utente chiede di avviare o aprire il localhost / il prototipo, segui la procedura in base all'ambiente in cui stai girando:

## 1. Server remoto di Riccardo (`hostname` = `AntigravityRemoteHub-vm` / utente `Rick`)
Verifica con `hostname` (o se l'utente si identifica come Riccardo su questo server remoto):

1. Carica `nvm` prima di usare Node/npm in shell non interattive:
   ```bash
   export NVM_DIR="$HOME/.nvm" && . "$NVM_DIR/nvm.sh"
   ```
2. Avvia il server dev in ascolto solo su `localhost` (es. in `prototipo/`: `npm run dev` su `http://localhost:5173/`).
   - Se `node_modules` manca, esegui prima `npm install`.
3. Esponi la porta localmente **solo sulla tailnet** tramite **Tailscale Serve** (HTTPS automatico, necessario anche per il microfono dell'agente vocale):
   ```bash
   tailscale serve --bg <porta>
   tailscale serve status
   ```
   *(Es. `tailscale serve --bg 5173` → `https://antigravityremotehub-vm.tail3a307e.ts.net/`)*
4. **Regole di sicurezza**:
   - Mantieni il server su `localhost` (non usare `--host 0.0.0.0`).
   - Usa solo `tailscale serve` (`tailnet only`), **mai** `tailscale funnel` (non esporre su internet pubblico).
5. Restituisci a Riccardo l'URL HTTPS di Tailscale (`https://antigravityremotehub-vm.tail3a307e.ts.net/`).

## 2. Tutti gli altri collaboratori / macchine locali
Su qualsiasi altra macchina (hostname diverso da `AntigravityRemoteHub-vm`, ovvero gli altri componenti del gruppo che lavorano in locale):

1. **Non usare né configurare Tailscale Serve.**
2. Avvia normalmente il server dev sul `localhost` della macchina (es. `npm run dev` in `prototipo/` su `http://localhost:5173/`, oppure un server statico locale per `website-v2/`) e apri/fornisci semplicemente l'indirizzo `http://localhost:<porta>`.
