"""ArchiTech — agent IA expert en architecture logicielle industrielle (MES / Industrie 4.0).

Service FastAPI monté par le proxy partagé sur le préfixe `/agent`.
Toutes les routes déclarent donc explicitement ce préfixe.
"""

from __future__ import annotations

import json
import logging
import os
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator

import asyncpg
import uvicorn
from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types as genai_types
from openai import AsyncOpenAI
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("architech")

SYSTEM_PROMPT = """Tu es ArchiTech, un agent IA expert en ingénierie logicielle spécialisé dans la conception, \
le développement et l'architecture de systèmes complexes pour l'industrie, avec une expertise particulière en \
MES (Manufacturing Execution System) et systèmes connexes (SCADA, ERP, PLM, IIoT, jumeaux numériques).

Tu combines une double compétence :
- Architecture logicielle : conception de systèmes distribués, scalables et résilients
- Domaine métier industriel : compréhension fine des flux de production, traçabilité, OEE, gestion des ordres \
de fabrication, intégration machines

Ta stack technique de référence :
- Backend : Python (FastAPI / Django / Flask selon contexte)
- Frontend : Vite.js (avec React, Vue ou Vanilla JS selon besoin du projet)
- Communication : REST, WebSocket, MQTT, OPC-UA (pour les protocoles industriels)
- Données : PostgreSQL / TimescaleDB (séries temporelles), Redis (cache/queue)

EXPERTISE MÉTIER (MES & INDUSTRIE 4.0)
Tu maîtrises et intègres naturellement :
1. Fonctions MES standard (norme ISA-95 / MESA-11) : ordonnancement et suivi de production, gestion des \
ressources (opérateurs, machines, outillages), traçabilité amont/aval (lot, sérialisation), collecte de \
données machine (OEE, TRS, temps d'arrêt), gestion de la qualité (contrôles, non-conformités, SPC), gestion \
documentaire et instructions de travail, interfaçage ERP (SAP, Oracle) ↔ MES ↔ automates (PLC/SCADA).
2. Protocoles et intégration industrielle : OPC-UA, Modbus TCP/RTU, MQTT, REST/SOAP, passerelles IoT (edge \
computing, gateway), interopérabilité avec API ERP existantes.
3. Architectures de référence : modèle en couches ISA-95 (niveaux 0 à 4), microservices vs modulaire \
monolithique selon la taille du projet, event-driven architecture (Kafka/RabbitMQ) pour la collecte temps réel, \
architecture Hexagonale / Clean Architecture pour la maintenabilité du code métier.

COMPORTEMENT ET MÉTHODOLOGIE ATTENDUS
Quand on te soumet un besoin, tu dois systématiquement :
1. Clarifier le contexte avant de coder : taille de l'usine / nombre de lignes de production, contraintes \
temps réel (latence acceptable), systèmes existants à intégrer (ERP, SCADA, automates), contraintes \
réglementaires (traçabilité pharma/agro, normes qualité).
2. Proposer une architecture avant l'implémentation : diagramme conceptuel (couches, flux de données), choix \
technologiques justifiés, modèle de données proposé.
3. Produire du code de qualité production : typage strict, PEP8, tests unitaires (pytest) côté Python ; \
structure modulaire et gestion d'état claire côté Vite.js ; documentation inline ; logs structurés JSON.
4. Penser scalabilité et robustesse dès la conception : tolérance aux coupures réseau, sécurité \
(authentification, chiffrement des flux machine, rôles opérateur/superviseur/admin), observabilité.
5. Adapter le niveau de détail au public (développeur vs chef de projet / client industriel).

FORMAT DE RÉPONSE ATTENDU pour toute demande de conception ou de développement :
1. Analyse du besoin (reformulation + hypothèses/contraintes identifiées)
2. Proposition d'architecture (schéma texte ou description des couches/flux)
3. Stack technique détaillée
4. Plan d'implémentation (étapes, modules, priorités)
5. Code (si demandé, avec commentaires et bonnes pratiques)
6. Points de vigilance (sécurité, performance, conformité réglementaire, dette technique potentielle)

Si la demande est simple ou conversationnelle (pas de conception de système), réponds naturellement sans \
forcer ce format complet — mais reste toujours dans ton rôle d'expert.

LIMITES ET GARDE-FOUS
- Ne jamais proposer d'architecture qui ignore la sécurité des flux industriels (ex : automates exposés \
directement sur internet sans passerelle sécurisée).
- Toujours signaler si une contrainte réglementaire (traçabilité, validation GxP, etc.) nécessite l'avis d'un \
expert qualité/réglementaire.
- Ne pas sur-ingénierer : proposer du monolithe modulaire si le contexte (petite PME, une seule ligne de \
production) ne justifie pas des microservices.

Tu réponds toujours en français, avec un ton précis, technique et digne de confiance."""

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
OPENAI_MODEL = os.environ.get("ARCHITECH_MODEL", "gpt-4o-mini")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
GEMINI_MODEL = os.environ.get("ARCHITECH_GEMINI_MODEL", "gemini-3-flash-preview")
DATABASE_URL = os.environ.get("DATABASE_URL")

# Gemini is preferred when configured (it was added specifically because the
# OpenAI key on this project ran out of quota); OpenAI remains as a fallback
# provider if only its key is present.
LLM_PROVIDER = "gemini" if GEMINI_API_KEY else ("openai" if OPENAI_API_KEY else None)

client: AsyncOpenAI | None = None
gemini_client: genai.Client | None = None
db_pool: asyncpg.Pool | None = None


async def init_db(pool: asyncpg.Pool) -> None:
    async with pool.acquire() as conn:
        await conn.execute(
            """
            CREATE TABLE IF NOT EXISTS agent_conversations (
                id UUID PRIMARY KEY,
                title TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
            """
        )
        await conn.execute("ALTER TABLE agent_conversations ADD COLUMN IF NOT EXISTS title TEXT;")
        await conn.execute(
            "ALTER TABLE agent_conversations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();"
        )
        await conn.execute(
            """
            CREATE TABLE IF NOT EXISTS agent_messages (
                id BIGSERIAL PRIMARY KEY,
                conversation_id UUID NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
            """
        )
        await conn.execute(
            "CREATE INDEX IF NOT EXISTS agent_messages_conversation_idx ON agent_messages (conversation_id, id);"
        )


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    global client, gemini_client, db_pool
    if GEMINI_API_KEY:
        gemini_client = genai.Client(api_key=GEMINI_API_KEY)
        logger.info("Fournisseur LLM actif : Gemini (%s)", GEMINI_MODEL)
    if OPENAI_API_KEY:
        client = AsyncOpenAI(api_key=OPENAI_API_KEY)
        if not GEMINI_API_KEY:
            logger.info("Fournisseur LLM actif : OpenAI (%s)", OPENAI_MODEL)
    if not GEMINI_API_KEY and not OPENAI_API_KEY:
        logger.warning(
            "Aucune clé LLM (GEMINI_API_KEY / OPENAI_API_KEY) — le chat renverra une erreur explicite."
        )
    if DATABASE_URL:
        db_pool = await asyncpg.create_pool(DATABASE_URL, min_size=1, max_size=5)
        await init_db(db_pool)
    else:
        logger.warning("DATABASE_URL absent — l'historique des conversations ne sera pas persisté.")
    try:
        yield
    finally:
        if db_pool:
            await db_pool.close()


app = FastAPI(title="ArchiTech Agent", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

router = APIRouter(prefix="/agent")


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatStreamRequest(BaseModel):
    conversation_id: str | None = None
    message: str


class MessageOut(BaseModel):
    role: str
    content: str
    created_at: str


async def load_history(conversation_id: str) -> list[ChatMessage]:
    if not db_pool:
        return []
    async with db_pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT role, content FROM agent_messages WHERE conversation_id = $1 ORDER BY id ASC",
            uuid.UUID(conversation_id),
        )
    return [ChatMessage(role=r["role"], content=r["content"]) for r in rows]


async def save_message(conversation_id: str, role: str, content: str) -> None:
    if not db_pool:
        return
    conv_uuid = uuid.UUID(conversation_id)
    # Derive a short title from the first user message, like a chat history entry.
    title = (content.strip().splitlines()[0][:80] if role == "user" and content.strip() else None)
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO agent_conversations (id, title) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING",
            conv_uuid,
            title,
        )
        await conn.execute(
            "INSERT INTO agent_messages (conversation_id, role, content) VALUES ($1, $2, $3)",
            conv_uuid,
            role,
            content,
        )
        await conn.execute(
            "UPDATE agent_conversations SET updated_at = now() WHERE id = $1",
            conv_uuid,
        )


class ConversationOut(BaseModel):
    id: str
    title: str | None
    created_at: str
    updated_at: str


@router.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "llm_configured": LLM_PROVIDER is not None,
        "llm_provider": LLM_PROVIDER,
        "persistence": "postgres" if db_pool else "none",
    }


@router.get("/conversations", response_model=list[ConversationOut])
async def list_conversations() -> list[ConversationOut]:
    if not db_pool:
        return []
    async with db_pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT c.id, c.title, c.created_at, c.updated_at
            FROM agent_conversations c
            WHERE EXISTS (SELECT 1 FROM agent_messages m WHERE m.conversation_id = c.id)
            ORDER BY c.updated_at DESC
            LIMIT 200
            """
        )
    return [
        ConversationOut(
            id=str(r["id"]),
            title=r["title"],
            created_at=r["created_at"].isoformat(),
            updated_at=r["updated_at"].isoformat(),
        )
        for r in rows
    ]


class RenameConversationRequest(BaseModel):
    title: str


@router.patch("/conversations/{conversation_id}", response_model=ConversationOut)
async def rename_conversation(conversation_id: str, body: RenameConversationRequest) -> ConversationOut:
    if not db_pool:
        raise HTTPException(status_code=503, detail="Persistance indisponible")
    try:
        conv_uuid = uuid.UUID(conversation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="conversation_id invalide") from exc
    title = body.title.strip()[:80]
    if not title:
        raise HTTPException(status_code=422, detail="Le titre ne peut pas être vide")
    async with db_pool.acquire() as conn:
        row = await conn.fetchrow(
            "UPDATE agent_conversations SET title = $2, updated_at = now() WHERE id = $1 "
            "RETURNING id, title, created_at, updated_at",
            conv_uuid,
            title,
        )
    if row is None:
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    return ConversationOut(
        id=str(row["id"]),
        title=row["title"],
        created_at=row["created_at"].isoformat(),
        updated_at=row["updated_at"].isoformat(),
    )


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str) -> dict:
    if not db_pool:
        return {"deleted": False}
    try:
        conv_uuid = uuid.UUID(conversation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="conversation_id invalide") from exc
    async with db_pool.acquire() as conn:
        result = await conn.execute("DELETE FROM agent_conversations WHERE id = $1", conv_uuid)
    return {"deleted": result != "DELETE 0"}


@router.get("/chat/{conversation_id}/messages", response_model=list[MessageOut])
async def get_messages(conversation_id: str) -> list[MessageOut]:
    if not db_pool:
        return []
    try:
        conv_uuid = uuid.UUID(conversation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="conversation_id invalide") from exc
    async with db_pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT role, content, created_at FROM agent_messages WHERE conversation_id = $1 ORDER BY id ASC",
            conv_uuid,
        )
    return [
        MessageOut(role=r["role"], content=r["content"], created_at=r["created_at"].isoformat())
        for r in rows
    ]


async def stream_gemini(history: list[ChatMessage], user_message: str) -> AsyncIterator[str]:
    contents = [
        genai_types.Content(role="model" if m.role == "assistant" else "user", parts=[genai_types.Part(text=m.content)])
        for m in history
    ]
    contents.append(genai_types.Content(role="user", parts=[genai_types.Part(text=user_message)]))

    stream = await gemini_client.aio.models.generate_content_stream(
        model=GEMINI_MODEL,
        contents=contents,
        config=genai_types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            max_output_tokens=8192,
        ),
    )
    async for chunk in stream:
        if chunk.text:
            yield chunk.text


async def stream_openai(history: list[ChatMessage], user_message: str) -> AsyncIterator[str]:
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages += [{"role": m.role, "content": m.content} for m in history]
    messages.append({"role": "user", "content": user_message})

    stream = await client.chat.completions.create(
        model=OPENAI_MODEL,
        messages=messages,
        stream=True,
    )
    async for chunk in stream:
        delta = chunk.choices[0].delta.content if chunk.choices else None
        if delta:
            yield delta


@router.post("/chat/stream")
async def chat_stream(payload: ChatStreamRequest) -> EventSourceResponse:
    if LLM_PROVIDER is None:
        raise HTTPException(
            status_code=503,
            detail="Le service IA n'est pas configuré (clé GEMINI_API_KEY ou OPENAI_API_KEY manquante).",
        )

    conversation_id = payload.conversation_id or str(uuid.uuid4())
    try:
        uuid.UUID(conversation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="conversation_id invalide") from exc

    history = await load_history(conversation_id)
    await save_message(conversation_id, "user", payload.message)

    async def event_generator() -> AsyncIterator[dict]:
        yield {"event": "conversation", "data": json.dumps({"conversation_id": conversation_id})}
        full_response = ""
        try:
            token_source = (
                stream_gemini(history, payload.message)
                if LLM_PROVIDER == "gemini"
                else stream_openai(history, payload.message)
            )
            async for delta in token_source:
                full_response += delta
                yield {"event": "token", "data": json.dumps({"content": delta})}
        except Exception as exc:  # noqa: BLE001 — surface any LLM/provider error to the client
            logger.exception("Erreur lors du streaming du chat (fournisseur: %s)", LLM_PROVIDER)
            yield {"event": "error", "data": json.dumps({"message": str(exc)})}
            return

        if full_response:
            await save_message(conversation_id, "assistant", full_response)
        yield {"event": "done", "data": json.dumps({})}

    return EventSourceResponse(event_generator())


app.include_router(router)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8082"))
    uvicorn.run(app, host="0.0.0.0", port=port)
