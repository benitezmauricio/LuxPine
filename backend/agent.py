import asyncio, hmac, json, os, urllib.request
import logging
import re
from dataclasses import dataclass, field, replace
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from textwrap import shorten
from threading import Thread
from time import monotonic
from typing import Literal
from unicodedata import combining, normalize
from urllib.error import URLError
from uuid import UUID, uuid4

from dotenv import load_dotenv
from uagents import Agent, Context, Model, Protocol
from uagents.mailbox import register_in_agentverse
from uagents_core.contrib.protocols.chat import (
    AgentContent,
    ChatAcknowledgement,
    ChatMessage,
    EndSessionContent,
    MetadataContent,
    TextContent,
    chat_protocol_spec,
)
from uagents_core.contrib.protocols.chat.cards import CustomCardPayload, create_card_content, extract_card_response
from uagents_core.registration import AgentverseConnectRequest, RegistrationRequest
from uagents_core.types import DeliveryStatus

from .app.config import ENV_FILE
from .app.schemas import StoryAudience, StoryCreate, StoryLanguage, StorySuggestionRequest, StoryTone

LOCAL_API_URL = "http://127.0.0.1:8000"
PUBLIC_TREE_URL = "https://luxpine.vercel.app"
AGENT_PORT = 8001
PENDING_SECONDS = 600
LEADING_MENTIONS = re.compile(r"^(?:@[\w-]+(?:\.[\w-]+)*(?=$|[\s,:;.!?¡¿…])[\s,:;]*)+")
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
    "para ninos": "kids", "para chicos": "kids", "para los ninos": "kids", "para los chicos": "kids",
    "ninos": "kids", "chicos": "kids",
    "infantil": "kids", "for kids": "kids", "kids": "kids",
}
TONE_TERMS: dict[str, StoryTone] = {
    "aventura": "adventure", "adventure": "adventure",
    "graciosa": "funny", "comica": "funny", "humor": "funny", "funny": "funny", "comedia": "funny", "comedy": "funny",
    "nostalgica": "nostalgic", "melancolica": "nostalgic", "nostalgic": "nostalgic",
    "magica": "magical", "magical": "magical",
}
AUDIENCE_REQUEST = re.compile(
    r"\b(?:(?:publico|audiencia|audience)(?:\s*[:=]\s*|\s+(?:(?:es|is)\s+)?)("
    + "|".join(AUDIENCE_TERMS) + r")|("
    + "|".join(term for term in AUDIENCE_TERMS if " " in term) + r"))\b",
)
AUDIENCE_HINT = re.compile(r"\b(?:infantil|adultos|adults|kids)\b")
TONE_HINT = re.compile(r"\b(?:" + "|".join(TONE_TERMS) + r")\b")
EXPLICIT_THEME = re.compile(
    r'\b(?:(?:tem[aá]tica|tema|theme|g[eé]nero|genre)(?:\s*[:=–—]\s*|\s+(?:es|is|de)\s+)|tem[aá]tica\s+)'
    r'(?:"([^"]+)"|“([^”]+)”|«([^»]+)»|([^"“«\r\n.!?,;]+))',
    re.IGNORECASE,
)
AFTER_THEME = re.compile(
    r"\s+(?:(?:y|and)\s+)?(?:para (?:grandes|adultos|(?:los )?(?:ni[ñn]os|chicos))|for (?:adults|kids)|"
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
TITLE_HINT = re.compile(r"^[ \t]*(?:t[ií]tulo|title)[ \t]*:[ \t]*(\S[^\r\n]*)", re.IGNORECASE | re.MULTILINE)
AUDIENCE_REPLIES: dict[str, StoryAudience | None] = {
    **AUDIENCE_TERMS, "1": "kids", "2": "adults", "3": None,
    "me da igual": None, "cualquiera": None, "omitir": None, "skip": None, "any": None,
    "doesn't matter": None, "doesn't matter skip": None, "me da igual omitir": None,
}
CANCEL_REPLIES = {"cancelar", "cancel"}
INVALID_REPLIES = {"si", "no", "ok", "yes", "maybe", "quizas", "no se", "i don't know"}
AUDIENCE_MENU = {
    "es": ("¿Para quién es la historia?", ("Infantil", "Para grandes", "Me da igual (omitir)")),
    "en": ("Who is the story for?", ("Kids", "Adults", "Doesn't matter (skip)")),
}
IDEA_HELP = {
    "es": "Mandame una idea para la historia (hasta 1200 caracteres). Ejemplo: Un zorro encuentra un farol en la nieve.",
    "en": "Send me a story idea (up to 1,200 characters). Example: A fox finds a lantern in the snow.",
}
PENDING_HELP = {
    "es": "Elegí 1, 2 o 3, o mandame una idea nueva.",
    "en": "Choose 1, 2 or 3, or send a new idea.",
}
EXPIRED_HELP = {
    "es": "Esa opción ya no está disponible. Usá el menú más reciente o mandame una idea nueva.",
    "en": "That option is no longer available. Use the latest menu or send a new idea.",
}
CANCELLED = {
    "es": "Cancelé la idea pendiente. Mandame otra cuando quieras.",
    "en": "I cancelled the pending idea. Send a new one whenever you like.",
}
CAPABILITY_QUESTIONS = {
    "es": {
        "que puedes hacer", "que podes hacer", "para que sirves", "para que servis",
        "quien eres", "quien sos", "como funciona", "que hace luxpine", "ayuda", "hola",
    },
    "en": {
        "tell me what you were created to do", "what were you created to do", "what can you do",
        "who are you", "what do you do", "how does this work", "help", "hi", "hello",
    },
}
PROMPT_QUESTIONS = {
    "es": {
        "solo escribo la idea y ya", "como solo escribo la idea y ya", "como solo escribo la idea",
        "solo escribo la idea", "solo pongo la idea", "hace falta poner titulo", "necesito poner titulo",
        "tengo que poner publico", "es obligatorio el publico", "tengo que poner tematica",
        "como te lo escribo", "que tengo que poner", "como te uso", "y ahora que escribo",
    },
    "en": {
        "just write the idea", "do i just write the idea", "is that all", "do i need a title",
        "do i need a title or audience", "is audience required", "do i need to specify audience",
        "do i need a theme", "how should i write it", "what do i need to include", "how do i use you",
    },
}
CAPABILITY_HELP = {
    "es": (
        f"Soy LuxPine. Convierto tu idea en un cuento navideño de 3 escenas, en español o inglés, "
        f"y lo cuelgo como esfera en {PUBLIC_TREE_URL}.\n\n"
        "«Creá un cuento infantil sobre un oso que descubre las luces del pueblo.»\n"
        "«Creá una comedia para grandes sobre dos vecinos que compiten por las luces del balcón.»\n\n"
        "Cuando quieras, escribime tu idea."
    ),
    "en": (
        f"I'm LuxPine. I turn your idea into a 3-scene Christmas story in English or Spanish "
        f"and hang it as an ornament at {PUBLIC_TREE_URL}.\n\n"
        "“Write a kids’ story about a bear discovering the village lights.”\n"
        "“Write a comedy for adults about two neighbors competing over their balcony lights.”\n\n"
        "Send me your idea whenever you're ready."
    ),
}
PROMPT_HELP = {
    "es": (
        "¡Sí, exacto! Con escribir la idea alcanza. Si querés, también podés agregar:\n\n"
        "- **Título.** Poné `Título:` en una línea aparte con el nombre. Si lo omitís, lo genero.\n"
        "- **Público.** Podés indicar Infantil o Para grandes. Si no lo indicás, te pregunto con "
        "1 (Infantil), 2 (Para grandes) o 3 (Omitir).\n"
        "- **Temática.** Podés indicar una temática de 1 a 3 palabras (hasta 28 caracteres), "
        "como comedia, aventura o amistad. La respeto si la indicás. Si la omitís, la elijo yo.\n\n"
        "«Creá un cuento sobre un coro que pierde su partitura antes de Nochebuena.»"
    ),
    "en": (
        "Yes, exactly! Just sharing your idea is enough. You can also add any of these:\n\n"
        "- **Title.** Put `Title:` and the name on a separate line. If you leave it out, I'll create one.\n"
        "- **Audience.** You can say Kids or Adults. If you leave it out, I'll ask you to choose "
        "1 (Kids), 2 (Adults), or 3 (Skip).\n"
        "- **Theme.** You can name a theme in 1 to 3 words (up to 28 characters), such as comedy, adventure, "
        "or friendship. I'll keep your theme if you give me one. Otherwise, I'll choose one.\n\n"
        "“Write a story about a choir that loses its sheet music before Christmas Eve.”"
    ),
}
GUIDANCE_PENDING = {
    "es": "Tu idea «{excerpt}» sigue pendiente. ",
    "en": "Your idea “{excerpt}” is still waiting. ",
}
GuidanceIntent = Literal["what_can_you_do", "how_to_prompt"]


@dataclass(frozen=True)
class PendingStory:
    idea: str
    language: StoryLanguage
    card_id: UUID
    expires_at: float
    prompt_sent: bool = False
    reminded_intents: set[GuidanceIntent] = field(default_factory=set)


pending_stories: dict[str, PendingStory] = {}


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


def normalized_words(text: str) -> str:
    unaccented = "".join(character for character in normalize("NFKD", text.casefold()) if not combining(character))
    return " ".join(unaccented.replace("’", "'").split())


def intent_text(text: str) -> str:
    return " ".join(re.findall(r"[^\W_]+(?:'[^\W_]+)*", normalized_words(text)))


def detect_story_preferences(idea: str) -> tuple[StoryAudience | None, StoryTone | None]:
    text = normalized_words(idea)
    requests = AUDIENCE_REQUEST.findall(text)
    audiences = [label or phrase for label, phrase in requests] or AUDIENCE_HINT.findall(text)
    tones = TONE_HINT.findall(text)
    return (
        AUDIENCE_TERMS[audiences[-1]] if audiences else None,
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


def write_chat_story(idea: str, audience: StoryAudience | None) -> str:
    language = detect_language(idea)
    _, tone = detect_story_preferences(idea)
    title = TITLE_HINT.search(idea)
    title_hint = title[1].strip() if title else None
    request = StorySuggestionRequest(
        idea=idea, mode="complete", language=language, audience=audience, tone=tone, theme_hint=explicit_theme(idea),
        title_hint=title_hint if title_hint and len(title_hint) <= 160 else None,
    )
    draft = post_to_api("/suggest", request.model_dump(mode="json", exclude_none=True))
    payload = StoryCreate.model_validate({
        **draft, "title": request.title_hint or draft.get("title"), "theme": request.theme_hint or draft.get("theme"),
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


def localized_notice(messages: dict[str, str], language: StoryLanguage | None) -> str:
    return messages[language] if language else "\n\n".join(messages.values())


def guidance_intent(phrase: str) -> tuple[GuidanceIntent, StoryLanguage] | None:
    # Match the whole request so dialogue quoted inside a story idea stays part of the idea.
    phrase = re.sub(r"^(?:hola|hi|hello|please|por favor) | (?:please|por favor)$", "", phrase)
    spanish = re.sub(r"^(?:tu|vos) | (?:tu|vos)$", "", phrase)
    english = re.sub(r"\b(?:actually|really) ", "", phrase)
    for variant, language in ((spanish, "es"), (english, "en")):
        if variant in CAPABILITY_QUESTIONS[language]:
            return "what_can_you_do", language
        if variant in PROMPT_QUESTIONS[language]:
            return "how_to_prompt", language
    return None


def is_unusable_idea(phrase: str) -> bool:
    return (
        not any(character.isalpha() for character in phrase)
        or phrase in INVALID_REPLIES
        or re.fullmatch(r"(?:opcion|option)\s*\d+", phrase) is not None
    )


def valid_pending(pending: PendingStory) -> bool:
    idea = LEADING_MENTIONS.sub("", pending.idea.strip())
    phrase = intent_text(idea)
    return (
        pending.prompt_sent
        and len(idea) <= 1200
        and not is_unusable_idea(phrase)
        and phrase not in AUDIENCE_REPLIES
        and phrase not in CANCEL_REPLIES
        and guidance_intent(phrase) is None
        and detect_story_preferences(idea)[0] is None
    )


def guidance_reply(intent: GuidanceIntent, language: StoryLanguage, pending: PendingStory | None) -> str:
    reply = CAPABILITY_HELP[language] if intent == "what_can_you_do" else PROMPT_HELP[language]
    if pending and intent not in pending.reminded_intents:
        excerpt = shorten(pending.idea, width=90, placeholder="…")
        reply += "\n\n" + GUIDANCE_PENDING[language].format(excerpt=excerpt) + PENDING_HELP[language]
        pending.reminded_intents.add(intent)
    return reply


def audience_prompt(pending: PendingStory) -> list[AgentContent]:
    question, labels = AUDIENCE_MENU[pending.language]
    card = CustomCardPayload(root={
        "type": "section", "title": question, "children": [
            {
                "type": "button", "label": label,
                "action": {"selection": {"audience_choice": str(number), "audience_card_id": str(pending.card_id)}},
            }
            for number, label in enumerate(labels, 1)
        ],
    })
    menu = "\n".join(f"{number}) {label}" for number, label in enumerate(labels, 1))
    return [
        TextContent(f"{question}\n\n{menu}\n\n{PENDING_HELP[pending.language]}"),
        create_card_content(card, card_id=pending.card_id),
    ]


def card_selection(msg: ChatMessage, text: str) -> tuple[object, object] | None:
    for block in msg.content:
        if isinstance(block, MetadataContent) and (response := extract_card_response(block)) is not None:
            values = response.selection or {}
            choice = "cancel" if response.cancelled else values.get("audience_choice")
            card_id = str(response.card_id) if response.card_id else values.get("audience_card_id")
            return choice, card_id
    # Some ASI:One clients return the documented CTA selection as JSON text.
    if text.startswith("{") and len(text) <= 1200:
        try:
            values = json.loads(text)
        except ValueError:
            return None
        if isinstance(values, dict) and "audience_choice" in values:
            return values["audience_choice"], values.get("audience_card_id")
    return None


async def chat_reply(ctx: Context, sender: str, msg: ChatMessage) -> list[AgentContent] | None:
    text = " ".join(block.text for block in msg.content if isinstance(block, TextContent)).strip()
    idea = LEADING_MENTIONS.sub("", text).strip()
    now = monotonic()
    previous = pending_stories.get(sender)
    for key, pending in list(pending_stories.items()):
        if pending.expires_at <= now:
            del pending_stories[key]
    pending = pending_stories.get(sender)
    if pending and not valid_pending(pending):
        del pending_stories[sender]
        pending = None
    language = previous.language if previous else None
    choice = intent_text(idea)
    if selection := card_selection(msg, idea):
        selected, card_id = selection
        if not pending or card_id != str(pending.card_id):
            return [TextContent(localized_notice(EXPIRED_HELP, language))]
        choice = selected if isinstance(selected, str) and selected in {"1", "2", "3", "cancel"} else ""

    if choice in CANCEL_REPLIES:
        pending_stories.pop(sender, None)
        return [TextContent(localized_notice(CANCELLED, language or ("en" if choice == "cancel" else "es"))),
                EndSessionContent()]

    if choice in AUDIENCE_REPLIES:
        if not pending:
            return [TextContent(localized_notice(IDEA_HELP, language)), EndSessionContent()]
        idea, audience = pending.idea, AUDIENCE_REPLIES[choice]
        del pending_stories[sender]
    elif selection or is_unusable_idea(choice):
        if pending:
            return [TextContent(PENDING_HELP[pending.language])]
        return [TextContent(localized_notice(IDEA_HELP, language)), EndSessionContent()]
    elif len(idea) > 1200:
        reply = IDEA_HELP[detect_language(idea)]
        if pending:
            return [TextContent(reply + "\n\n" + PENDING_HELP[pending.language])]
        return [TextContent(reply), EndSessionContent()]
    elif guidance := guidance_intent(choice):
        return [TextContent(guidance_reply(*guidance, pending))]
    else:
        audience, _ = detect_story_preferences(idea)
        pending_stories.pop(sender, None)
        if audience is None:
            candidate = PendingStory(idea, detect_language(idea), uuid4(), expires_at=0)
            status = await ctx.send(sender, ChatMessage(content=audience_prompt(candidate)))
            if status.status in (DeliveryStatus.SENT, DeliveryStatus.DELIVERED):
                pending_stories[sender] = replace(candidate, expires_at=monotonic() + PENDING_SECONDS, prompt_sent=True)
            return None

    try:
        reply = await asyncio.to_thread(write_chat_story, idea, audience)
    except (URLError, TimeoutError, ValueError, KeyError, TypeError):
        reply = "No pude guardar el cuento en el árbol. Volvé a intentar en un momento."
    return [TextContent(reply), EndSessionContent()]


@chat.on_message(ChatMessage)
async def handle_message(ctx: Context, sender: str, msg: ChatMessage) -> None:
    track_shipmas_user(sender)
    await ctx.send(sender, ChatAcknowledgement(acknowledged_msg_id=msg.msg_id))

    if (reply := await chat_reply(ctx, sender, msg)) is not None:
        await ctx.send(sender, ChatMessage(content=reply))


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
