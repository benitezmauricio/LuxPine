import asyncio, hmac, json, os, urllib.request
import logging
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from unicodedata import combining, normalize
from urllib.error import URLError

from dotenv import load_dotenv
from uagents import Agent, Context, Model, Protocol
from uagents.mailbox import register_in_agentverse
from uagents_core.contrib.protocols.chat import (
    ChatAcknowledgement,
    ChatMessage,
    EndSessionContent,
    TextContent,
    chat_protocol_spec,
)
from uagents_core.registration import AgentverseConnectRequest, RegistrationRequest

from .app.config import ENV_FILE
from .app.schemas import StoryAudience, StoryCreate, StoryLanguage, StorySuggestionRequest, StoryTone

LOCAL_API_URL = "http://127.0.0.1:8000"
PUBLIC_TREE_URL = "https://luxpine.vercel.app"
AGENT_PORT = 8001
LANGUAGE_REQUEST = re.compile(r"\b(?:in\s+(english|spanish)|en\s+(ingl[eé]s|espa[ñn]ol))\b", re.IGNORECASE)
SPANISH_WORDS = set(
    "el la los las un una unos unas y o en con sin sobre de del para por que escribe escribí escribi "
    "hacé hace haz crea creá inventa cuento historia navidad navideño navideña nieve árbol arbol".split()
)
ENGLISH_WORDS = set(
    "the a an and in on with about of to for is was were this that please "
    "story christmas santa snow tree write make create tell".split()
)
AUDIENCE_TERMS: dict[str, StoryAudience] = {
    "para grandes": "adults", "adultos": "adults", "for adults": "adults", "adults": "adults",
    "para ninos": "kids", "infantil": "kids", "for kids": "kids", "kids": "kids",
}
TONE_TERMS: dict[str, StoryTone] = {
    "aventura": "adventure", "adventure": "adventure",
    "graciosa": "funny", "comica": "funny", "humor": "funny", "funny": "funny", "comedia": "funny", "comedy": "funny",
    "nostalgica": "nostalgic", "melancolica": "nostalgic", "nostalgic": "nostalgic",
    "magica": "magical", "magical": "magical",
}
AUDIENCE_HINT = re.compile(r"\b(?:" + "|".join(AUDIENCE_TERMS) + r")\b")
TONE_HINT = re.compile(r"\b(?:" + "|".join(TONE_TERMS) + r")\b")
EXPLICIT_THEME = re.compile(
    r'\b(?:(?:tem[aá]tica|tema|theme|g[eé]nero|genre)(?:\s*[:=–—]\s*|\s+(?:es|is|de)\s+)|tem[aá]tica\s+)'
    r'(?:"([^"]+)"|“([^”]+)”|«([^»]+)»|([^"“«\r\n.!?,;]+))',
    re.IGNORECASE,
)
AFTER_THEME = re.compile(
    r"\s+(?:(?:y|and)\s+)?(?:para (?:grandes|adultos|ni[ñn]os)|for (?:adults|kids)|"
    r"en (?:ingl[eé]s|espa[ñn]ol)|in (?:english|spanish))\b",
    re.IGNORECASE,
)
GENRE_LABELS = (
    "comedia|comdia|comedy|aventura|aventra|adventure|magia|mágico|magico|magic|magical|"
    "nostalgia|misterio|mystery|amistad|friendship"
)
STORY_GENRE = re.compile(
    r"\b(?:historia|cuento)\s+de\s+(" + GENRE_LABELS + r")(?=\s*(?:[.!?,;]|$)|\s+(?:sobre|acerca de|para)\b)",
    re.IGNORECASE,
)
BARE_THEME = re.compile(GENRE_LABELS, re.IGNORECASE)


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
    api_url = os.getenv("LUXPINE_API_URL", "").strip() or LOCAL_API_URL
    request = urllib.request.Request(
        f"{api_url.rstrip('/')}/api/v1/stories{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=50) as response:
        return json.load(response)


def detect_language(idea: str) -> StoryLanguage:
    text = idea.casefold()
    requests = LANGUAGE_REQUEST.findall(text)
    if requests:
        in_language, en_language = requests[-1]
        return "en" if (in_language or en_language) in {"english", "inglés", "ingles"} else "es"
    if re.search(r"[ñ¿¡áéíóúü]", text):
        return "es"

    words = re.findall(r"[^\W\d_]+", text)
    english_score = sum(word in ENGLISH_WORDS for word in words)
    spanish_score = sum(word in SPANISH_WORDS for word in words)
    return "en" if english_score > spanish_score else "es"


def detect_story_preferences(idea: str) -> tuple[StoryAudience, StoryTone | None]:
    unaccented = "".join(character for character in normalize("NFKD", idea.casefold()) if not combining(character))
    text = " ".join(unaccented.split())
    audiences = AUDIENCE_HINT.findall(text)
    tones = TONE_HINT.findall(text)
    return (
        AUDIENCE_TERMS[audiences[-1]] if audiences else "kids",
        TONE_TERMS[tones[-1]] if tones else None,
    )


def explicit_theme(idea: str) -> str | None:
    if match := EXPLICIT_THEME.search(idea):
        quoted = next((group for group in match.groups()[:3] if group is not None), None)
        return quoted or AFTER_THEME.split(match[4], maxsplit=1)[0].strip() or None
    label = idea.strip().rstrip(".!?…")
    if BARE_THEME.fullmatch(label):
        return label
    if match := STORY_GENRE.search(idea):
        return match[1]
    return None


def write_chat_story(idea: str) -> str:
    language = detect_language(idea)
    audience, tone = detect_story_preferences(idea)
    request = StorySuggestionRequest(
        idea=idea, mode="complete", language=language, audience=audience, tone=tone, theme_hint=explicit_theme(idea),
    )
    draft = post_to_api("/suggest", request.model_dump(mode="json", exclude_none=True))
    payload = StoryCreate.model_validate({
        **draft, "theme": request.theme_hint or draft.get("theme"),
        "source": "ASI_ONE", "prompt_seed": idea, "language": language, "audience": audience,
    })
    story = post_to_api("", payload.model_dump(mode="json", exclude_none=True))

    heading = "Scene" if language == "en" else "Escena"
    scenes = "\n\n".join(
        f"{heading} {scene['scene_order']}\n\n{scene['narrative_text']}"
        for scene in sorted(story["scenes"], key=lambda scene: scene["scene_order"])
    )
    public_url = os.getenv("LUXPINE_PUBLIC_URL", "").strip().rstrip("/") or PUBLIC_TREE_URL
    link = f"{public_url}/?story={story['id']}"
    demo_label = "Demo mode" if language == "en" else "Modo demo"
    mode = f"\n{demo_label}" if draft["generation_mode"] == "demo" else ""
    return f"{story['title']}{mode}\n\n{scenes}\n\n{link}"


@chat.on_message(ChatMessage)
async def handle_message(ctx: Context, sender: str, msg: ChatMessage) -> None:
    track_shipmas_user(sender)
    await ctx.send(sender, ChatAcknowledgement(acknowledged_msg_id=msg.msg_id))

    text = " ".join(block.text for block in msg.content if isinstance(block, TextContent)).strip()
    idea = re.sub(r"^(?:@\S+\s*)+", "", text).strip()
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


class AgentHealth(Model):
    status: str


def build_agent(seed: str | None = None, *, health_port: int | None = None) -> Agent:
    enable_inspector = health_port is None
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    agent = Agent(
        name="LuxPine",
        seed=seed,
        port=AGENT_PORT + 1 if health_port == AGENT_PORT else AGENT_PORT,
        loop=loop,
        mailbox=True,
        enable_agent_inspector=enable_inspector,
        log_level=logging.INFO,
        publish_agent_details=True,
    )
    agent.include(chat, publish_manifest=True)

    if not enable_inspector:
        # In Mailbox mode uAgents can exit without a REST handler to keep its server running.
        # Render routes public traffic to the separate listener on PORT.
        @agent.on_rest_get("/health", AgentHealth)
        async def internal_health(ctx: Context) -> AgentHealth:
            return AgentHealth(status="ok")

    @agent.on_event("startup")
    async def connect_mailbox(ctx: Context) -> None:
        api_key = os.getenv("AGENTVERSE_API_KEY", "").strip()
        if not api_key:
            ctx.logger.info(
                "Conectá el Mailbox desde el Agent Inspector."
                if enable_inspector else "Configurá AGENTVERSE_API_KEY para registrar el Mailbox al arrancar."
            )
            return

        info = agent.info
        endpoint = agent.agentverse.mailbox_endpoint
        request = AgentverseConnectRequest(user_token=api_key, agent_type="mailbox", endpoint=endpoint)
        details = RegistrationRequest(
            address=info.address,
            name=agent.name,
            url=endpoint,
            agent_type="mailbox",
            endpoints=info.endpoints,
            protocols=info.protocols,
            metadata=info.metadata,
        )
        try:
            result = await asyncio.wait_for(
                register_in_agentverse(request, ctx.agent.identity, info.prefix, agent.agentverse, details),
                timeout=15,
            )
        except Exception:
            ctx.logger.warning("No se pudo registrar el Mailbox. Revisá la configuración en Agentverse.")
            return
        if result.success:
            ctx.logger.info("Mailbox registrado en Agentverse.")
        else:
            ctx.logger.warning("Agentverse rechazó el registro del Mailbox. Revisá la clave en Agentverse.")

    return agent


class HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.path.partition("?")[0] not in {"/", "/health"}:
            self.send_error(404)
            return

        body = b"OK\n"
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        # Render probes this listener continuously.
        pass


def run_agent(agent: Agent, health_port: int | None) -> None:
    if health_port is None:
        agent.run()
        return

    with ThreadingHTTPServer(("0.0.0.0", health_port), HealthHandler) as server:
        worker = Thread(target=server.serve_forever, name="luxpine-health", daemon=True)
        worker.start()
        print(f"Healthcheck HTTP activo en 0.0.0.0:{health_port}.", flush=True)
        try:
            agent.run()
        finally:
            server.shutdown()
            worker.join()


def main() -> None:
    load_dotenv(ENV_FILE)
    port = os.getenv("PORT")
    health_port = None
    if port is not None:
        try:
            health_port = int(port)
        except ValueError:
            raise SystemExit("PORT debe ser un entero entre 1 y 65535.") from None
        if not 1 <= health_port <= 65535:
            raise SystemExit("PORT debe ser un entero entre 1 y 65535.")

    seed = os.getenv("LUXPINE_AGENT_SEED", "").strip() or None
    # Mailbox runs without the local Inspector listener when Render supplies PORT.
    run_agent(build_agent(seed, health_port=health_port), health_port)


if __name__ == "__main__":
    main()
