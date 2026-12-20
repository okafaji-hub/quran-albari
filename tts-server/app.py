import hashlib
from pathlib import Path
import edge_tts
import gradio as gr
import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

api = FastAPI(title="Quran Albari Neural TTS Server")

api.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CACHE_DIR = Path("/tmp/quran_albari_tts_cache")
CACHE_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_VOICES = {
    "ar-SA-HamedNeural",
    "ar-IQ-BasselNeural",
    "ar-YE-SalehNeural",
    "ar-AE-HamdanNeural",
    "ar-EG-ShakirNeural",
}


class TTSRequest(BaseModel):
    text: str
    voice: str = "ar-SA-HamedNeural"


def resolve_voice(voice: str) -> str:
    if voice == "hybrid-HamedBassel":
        return "ar-SA-HamedNeural"
    return voice if voice in ALLOWED_VOICES else "ar-SA-HamedNeural"


async def generate_mp3(text: str, voice: str) -> str:
    clean_text = " ".join(text.split()).strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text is empty")
    chosen_voice = resolve_voice(voice)
    key = hashlib.md5(f"{chosen_voice}:{clean_text}".encode("utf-8")).hexdigest()
    out_file = CACHE_DIR / f"{key}.mp3"

    if not out_file.exists() or out_file.stat().st_size < 500:
        communicate = edge_tts.Communicate(clean_text, chosen_voice)
        await communicate.save(str(out_file))

    return key


@api.post("/api/tts")
async def tts_post(req: TTSRequest):
    key = await generate_mp3(req.text, req.voice)
    return {"url": f"/api/audio/{key}.mp3", "hash": key}


@api.get("/api/tts")
async def tts_get(text: str = Query(...), voice: str = Query("ar-SA-HamedNeural")):
    key = await generate_mp3(text, voice)
    return FileResponse(str(CACHE_DIR / f"{key}.mp3"), media_type="audio/mpeg")


@api.get("/api/audio/{audio_hash}.mp3")
def get_audio(audio_hash: str):
    safe_hash = "".join(c for c in audio_hash if c.isalnum())
    file_path = CACHE_DIR / f"{safe_hash}.mp3"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Audio not found")
    return FileResponse(str(file_path), media_type="audio/mpeg")


with gr.Blocks(title="Quran Albari TTS") as demo:
    gr.Markdown("## محرك الصوت السحابي لتطبيق قرآن الباري (الشيخ حامد والشيخ باسل)")
    gr.Markdown("الخادم يعمل بنجاح.")

app = gr.mount_gradio_app(api, demo, path="/")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=7860)
