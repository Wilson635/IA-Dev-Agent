# ArchiTech — Agent IA expert en architecture logicielle industrielle

ArchiTech est un agent conversationnel spécialisé en architecture logicielle et systèmes industriels (MES, SCADA, ERP, IIoT). L'utilisateur discute avec l'agent en français dans une interface de chat, l'agent répond en streaming à partir d'un LLM avec un system prompt "ArchiTech" (expert, méthodique, garde-fous sécurité/conformité).

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API Node (port 8080, `/api`)
- `python3 artifacts/api-server/python_agent/main.py` — service Python FastAPI de l'agent IA (port 8082, préfixe `/agent`), démarré par le workflow "AI Agent (Python)"
- `pnpm --filter @workspace/architech-agent run dev` — frontend React/Vite (chat UI), workflow "artifacts/architech-agent: web"
- `pnpm run typecheck` — typecheck complet (packages Node/TS uniquement)
- Env requis : `DATABASE_URL` (Postgres, historique des conversations), `OPENAI_API_KEY` (clé personnelle de l'utilisateur — voir Gotchas)

## Stack

- Frontend : Vite + React + Tailwind (artifact `architech-agent`, kind web, previewPath `/`)
- Agent IA : Python 3.11, FastAPI, SDK `google-genai` (Gemini, fournisseur par défaut) avec repli sur `openai` si seule une clé OpenAI est présente, streaming SSE, `asyncpg` pour la persistance — vit dans `artifacts/api-server/python_agent/`, un **deuxième service** à l'intérieur de l'artifact "API Server" existant (pas un artifact séparé, car aucun type d'artifact "python" n'existe)
- API Node existante (Express) : `artifacts/api-server`, service séparé sur le même artifact, inchangée par ce travail

## Where things live

- `artifacts/api-server/python_agent/main.py` — service FastAPI complet : system prompt ArchiTech, endpoints `/agent/health`, `/agent/chat/stream` (SSE), `/agent/chat/{conversation_id}/messages`, tables Postgres `agent_conversations`/`agent_messages` créées au démarrage
- `artifacts/api-server/.replit-artifact/artifact.toml` — déclare les deux services (Node sur 8080/`/api`, Python sur 8082/`/agent`)
- `artifacts/architech-agent/src/` — chat UI (React), appelle directement `/agent/...` via `fetch`/SSE (pas de hooks générés, car ce backend n'est pas décrit dans `lib/api-spec/openapi.yaml`)

## Architecture decisions

- Choix explicite de l'utilisateur : backend réel en Python plutôt que réutiliser l'API Node/TS existante, malgré la complexité additionnelle d'un service séparé.
- Le service Python est ajouté comme second `[[services]]` dans l'artifact "API Server" existant plutôt que via un nouvel artifact — le système ne supporte pas un artifactType "python" autonome.
- Communication frontend ↔ agent Python en SSE brut (fetch + ReadableStream), car ce n'est pas un flux normalisable en hooks React Query générés à partir d'OpenAPI.
- Historique de conversation persisté dans Postgres (tables créées par le service Python lui-même au démarrage) plutôt qu'en mémoire, car `DATABASE_URL` était déjà disponible.

## Product

- Écran de chat unique avec un état d'accueil ("amorçage") proposant des requêtes types d'architecture industrielle.
- Réponses de l'agent en streaming token-par-token, rendu markdown (titres, listes, blocs de code).
- Conversation persistée via un `conversation_id` (uuid) stocké côté client, permettant de reprendre après rafraîchissement.

## User preferences

- L'utilisateur a explicitement demandé un vrai backend Python (FastAPI) plutôt que le service Node/TS existant pour cet agent, en acceptant la complexité d'un service supplémentaire.

## Gotchas

- L'intégration Replit AI Integrations (OpenAI et Gemini) n'est pas activée sur ce compte (`awaiting_account_upgrade`) : les clés `OPENAI_API_KEY`/`GEMINI_API_KEY` utilisées sont celles fournies directement par l'utilisateur, pas le proxy Replit. La clé OpenAI d'origine a renvoyé une erreur 429 `insufficient_quota` (pas de crédit actif) ; Gemini est donc devenu le fournisseur par défaut (`gemini-3-flash-preview`) — `main.py` bascule automatiquement sur OpenAI seulement si aucune clé Gemini n'est présente.
- Les clés API ne doivent jamais être collées dans le chat par l'utilisateur — toujours les rediriger vers `requestSecrets` (formulaire sécurisé) et ignorer toute valeur de clé apparue en clair dans la conversation.
- Le proxy partagé ne réécrit pas les chemins : toutes les routes FastAPI sont déclarées avec le préfixe `/agent` directement (`APIRouter(prefix="/agent")`).
- Dans `artifact.toml`, la commande `run` d'un service est exécutée avec le répertoire de l'artifact comme cwd — ne pas répéter `artifacts/api-server/` dans le chemin du script.
- Les endpoints `/agent/chat/*` n'ont pas d'authentification : quiconque connaît/devine un `conversation_id` (uuid) peut lire/écrire cette conversation. Acceptable pour un premier build sans comptes utilisateurs, mais à traiter avant toute exposition publique sensible (voir `replit-auth`/`clerk-auth`).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
