import logging
import re

from openai import OpenAI, OpenAIError
from pydantic import ValidationError

from .config import DEFAULT_NEBIUS_MODEL, get_settings
from .schemas import SceneDraft, StoryDraft, StorySuggestion, StorySuggestionRequest

logger = logging.getLogger(__name__)
NEBIUS_BASE_URL = "https://api.studio.nebius.com/v1/"
ADULT_AUDIENCE = re.compile(
    r"^(?:Título sugerido: .*?\. )?(?:Tono: [^.]+\. )?Público: Para grandes(?:\. |\.$|$)",
    re.IGNORECASE,
)
SYSTEM_PROMPT = (
    "Devolvé solo JSON válido con title, ornament_color, theme, weather, "
    "palette (lista de colores hex), character y scenes (exactamente tres "
    "objetos con narrative_text, visual_cue y mood). En modo twist, "
    "proponé un giro sorpresivo; en modo complete, cerrá el cuento. "
    "Elegí el mood de cada escena según la premisa y el tono solicitado. "
    "La primera escena puede ser irónica, cómica, caótica o melancólica si la idea lo pide. "
    "No impongas un ánimo esperanzado al comienzo."
)
CHILDREN_PROMPT = (
    "Público Infantil: usá un tono tierno y lenguaje apto para niños. "
    "Conservá la idea central y adaptá los detalles que requieran un tratamiento infantil."
)
ADULT_PROMPT = (
    "Público Para grandes: respetá los elementos centrales de la premisa, incluidos personajes, "
    "situaciones y tono. Conservá la sátira, el humor ácido o la comedia cuando formen parte de la idea. "
    "Podés narrar situaciones cotidianas de adultos, como un personaje pasado de copas o desvelado, "
    "sin contenido explícito. No conviertas la premisa en un cuento infantil ni sustituyas "
    "su conflicto o su humor por una moraleja."
)


def demo_story(request: StorySuggestionRequest) -> StoryDraft:
    idea = request.idea[:240]
    if request.language == "en":
        title = "The Bell That Held a Star" if request.mode == "twist" else "The Last Lantern"
        discovery = (
            "A bell rang, and a tiny star flew out to ask for help."
            if request.mode == "twist" else "A dark lantern lit up when it heard a forgotten song."
        )
        ending = (
            "The neighbors hung lanterns along the path, and the star found its place in the sky."
            if request.mode == "twist" else "The neighbors finished the song, and its light guided families to the square."
        )
        return StoryDraft(
            title=title,
            ornament_color="#F3B65A",
            theme="friendship",
            weather="light snowfall",
            palette=["#192841", "#F3B65A", "#F5F0E3"],
            character="a girl collecting lanterns",
            scenes=[
                SceneDraft(
                    narrative_text=f"On Christmas Eve, a girl went to the square to follow an idea: {idea}.",
                    visual_cue="Snowy square with a golden lantern",
                    mood="curiosity",
                ),
                SceneDraft(narrative_text=discovery, visual_cue="Lamplit bell tower", mood="wonder"),
                SceneDraft(narrative_text=ending, visual_cue="Neighbors under the stars", mood="joy"),
            ],
        )
    if request.mode == "twist":
        title = "La campana que guardaba una estrella"
        discovery = "La campana del pueblo sonó y una estrella diminuta salió a pedir ayuda."
        ending = "Los vecinos colgaron faroles en el camino y la estrella encontró su lugar en el cielo."
    else:
        title = "El farol del último pesebre"
        discovery = "Un farol apagado se encendió al escuchar una canción que nadie recordaba."
        ending = "Los vecinos completaron la canción y su luz guio a las familias hasta la plaza."
    return StoryDraft(
        title=title,
        ornament_color="#F3B65A",
        theme="amistad",
        weather="nevada suave",
        palette=["#192841", "#F3B65A", "#F5F0E3"],
        character="una niña que recoge faroles",
        scenes=[
            SceneDraft(
                narrative_text=f"Todo empezó con esta idea: {idea}. En vísperas de Navidad una niña salió a recorrer la plaza.",
                visual_cue="Plaza nevada con un farol dorado",
                mood="curiosidad",
            ),
            SceneDraft(narrative_text=discovery, visual_cue="Campanario iluminado", mood="asombro"),
            SceneDraft(narrative_text=ending, visual_cue="Vecinos reunidos bajo las estrellas", mood="alegría"),
        ],
    )


def suggest_story(request: StorySuggestionRequest) -> StorySuggestion:
    settings = get_settings()
    llm_key = settings.llm_api_key.get_secret_value().strip() if settings.llm_api_key else ""
    key = llm_key
    if not key and settings.nebius_api_key:
        key = settings.nebius_api_key.get_secret_value().strip()
    if key:
        # Only send credentials to a custom endpoint when its own key is configured.
        base_url = (settings.llm_base_url.strip() if llm_key else "") or NEBIUS_BASE_URL
        model = settings.llm_model.strip() or settings.nebius_model.strip() or DEFAULT_NEBIUS_MODEL
        generation_mode = "nebius" if base_url.rstrip("/") == NEBIUS_BASE_URL.rstrip("/") else "llm"
        audience_prompt = ADULT_PROMPT if ADULT_AUDIENCE.match(request.idea) else CHILDREN_PROMPT
        language = "inglés" if request.language == "en" else "español"
        language_prompt = (
            f"Escribí el cuento navideño en {language}. Redactá el título y todos los campos narrativos "
            f"de las tres escenas en {language} aunque la premisa esté en otro idioma."
        )
        try:
            with OpenAI(base_url=base_url, api_key=key, timeout=20, max_retries=1) as client:
                completion = client.chat.completions.create(
                    model=model,
                    messages=[
                        {
                            "role": "system",
                            "content": f"{language_prompt}\n{SYSTEM_PROMPT}\n{audience_prompt}",
                        },
                        {"role": "user", "content": request.model_dump_json()},
                    ],
                    response_format={"type": "json_object"},
                    max_tokens=1000,
                )
            content = completion.choices[0].message.content if completion.choices else None
            draft = StoryDraft.model_validate_json(content or "")
            return StorySuggestion(**draft.model_dump(), generation_mode=generation_mode)
        except (OpenAIError, ValidationError):
            logger.warning("El proveedor LLM no entregó un cuento válido. Se usará el modo demo.")

    return StorySuggestion(**demo_story(request).model_dump(), generation_mode="demo")
