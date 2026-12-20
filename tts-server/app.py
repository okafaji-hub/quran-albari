import hashlib
from pathlib import Path
import edge_tts
import gradio as gr
import spaces

CACHE_DIR = Path("/tmp/quran_albari_tts_cache")
CACHE_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_VOICES = {
    "ar-SA-HamedNeural",
    "ar-IQ-BasselNeural",
    "ar-YE-SalehNeural",
    "ar-AE-HamdanNeural",
    "ar-EG-ShakirNeural",
}


def resolve_voice(voice: str) -> str:
    if voice == "hybrid-HamedBassel":
        return "ar-SA-HamedNeural"
    return voice if voice in ALLOWED_VOICES else "ar-SA-HamedNeural"


@spaces.GPU
def ping_gpu():
    return "جاهز ✅"


async def synthesize(text: str, voice: str = "ar-SA-HamedNeural"):
    clean_text = " ".join((text or "").split()).strip()
    if not clean_text:
        return None
    chosen_voice = resolve_voice(voice)
    key = hashlib.md5(f"{chosen_voice}:{clean_text}".encode("utf-8")).hexdigest()
    out_file = CACHE_DIR / f"{key}.mp3"

    if not out_file.exists() or out_file.stat().st_size < 500:
        communicate = edge_tts.Communicate(clean_text, chosen_voice)
        await communicate.save(str(out_file))

    return str(out_file)


with gr.Blocks(title="Quran Albari TTS") as demo:
    gr.Markdown("## محرك الصوت السحابي لتطبيق قرآن الباري (الشيخ حامد والشيخ باسل)")
    txt = gr.Textbox(label="النص", value="بسم الله الرحمن الرحيم")
    vc = gr.Dropdown(
        label="الصوت",
        choices=list(ALLOWED_VOICES),
        value="ar-SA-HamedNeural",
    )
    aud = gr.Audio(label="الصوت الناتج", type="filepath")
    btn = gr.Button("توليد الصوت")
    btn.click(synthesize, inputs=[txt, vc], outputs=aud, api_name="tts")

if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0", server_port=7860)
