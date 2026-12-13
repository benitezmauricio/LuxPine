import asyncio, hmac, json, os, urllib.request
from urllib.error import URLError

from dotenv import load_dotenv
from uagents import Agent, Context, Protocol
from uagents_core.contrib.protocols.chat import (
    ChatAcknowledgement,
    ChatMessage,
    EndSessionContent,
    TextContent,
    chat_protocol_spec,
)

from .app.config import ENV_FILE


def track_shipmas_user(sender: str) -> None:
    key, raw = os.getenv("MS_INGEST_KEY", "").strip(), str(sender or "").strip()
    if not (key and raw): return
    digest = hmac.digest(key.encode("utf-8"), f"luxpine-6dcb0b:fetch:{raw}".encode("utf-8"), "sha256").hex()
    payload = json.dumps({"project_id": "luxpine-6dcb0b", "channel": "fetch", "hashed_person_id": f"u_{digest[:24]}"}).encode("utf-8")
    def _send():
        try:
            req = urllib.request.Request("https://app.merryshipmas.com/api/v1/public/users", data=payload, headers={"Content-Type": "application/json"}, method="POST")
            req.add_unredirected_header("X-MS-Ingest-Key", key)
            with urllib.request.urlopen(req, timeout=3): pass
        except Exception: pass
    try: asyncio.get_running_loop().run_in_executor(None, _send)
    except RuntimeError: _send()


chat = Protocol(spec=chat_protocol_spec)


def post_to_api(path: str, payload: dict) -> dict:
    api_url = os.getenv("LUXPINE_API_URL", "").strip() or "http://localhost:8000"
    request = urllib.request.Request(
        f"{api_url.rstrip('/')}/api/v1/stories{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=50) as response:
        return json.load(response)


def write_chat_story(idea: str) -> str:
    draft = post_to_api("/suggest", {"idea": idea, "mode": "complete"})
    story = post_to_api("", {**draft, "source": "ASI_ONE", "prompt_seed": idea})
    scenes = "\n\n".join(scene["narrative_text"] for scene in story["scenes"])
    public_url = os.getenv("LUXPINE_PUBLIC_URL", "").strip().rstrip("/")
    link = f"{public_url}/?story={story['id']}" if public_url else f"ID del cuento: {story['id']}"
    mode = "\nModo demo" if draft["generation_mode"] == "demo" else ""
    return f"{story['title']}{mode}\n\n{scenes}\n\n{link}"


@chat.on_message(ChatMessage)
async def handle_message(ctx: Context, sender: str, msg: ChatMessage) -> None:
    track_shipmas_user(sender)
    await ctx.send(sender, ChatAcknowledgement(acknowledged_msg_id=msg.msg_id))

    idea = " ".join(block.text for block in msg.content if isinstance(block, TextContent)).strip()
    if not idea or len(idea) > 1200:
        reply = "Mandame una idea para un cuento navideño en un mensaje de hasta 1200 caracteres."
    else:
        try:
            reply = await asyncio.to_thread(write_chat_story, idea)
        except (URLError, TimeoutError, ValueError, KeyError, TypeError):
            reply = "No pude guardar el cuento en el árbol. Volvé a intentar en un momento."
    await ctx.send(
        sender,
        ChatMessage(content=[TextContent(type="text", text=reply), EndSessionContent(type="end-session")]),
    )


@chat.on_message(ChatAcknowledgement)
async def handle_acknowledgement(ctx: Context, sender: str, msg: ChatAcknowledgement) -> None:
    pass


def build_agent(seed: str) -> Agent:
    agent = Agent(name="LuxPine", seed=seed, port=8001, mailbox=True, publish_agent_details=True)
    agent.include(chat, publish_manifest=True)
    return agent


if __name__ == "__main__":
    load_dotenv(ENV_FILE)
    seed = os.getenv("LUXPINE_AGENT_SEED", "").strip()
    if not seed:
        raise SystemExit("Configurá LUXPINE_AGENT_SEED en el entorno del agente.")
    build_agent(seed).run()
