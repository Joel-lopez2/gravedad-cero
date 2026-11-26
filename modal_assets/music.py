"""Genera la música del juego en Modal con ACE-Step (Apache 2.0).

Uso:
    python -m modal run modal_assets/music.py               # las dos pistas
    python -m modal run modal_assets/music.py --only partida

Los MP3 se guardan en public/assets/.
"""
from pathlib import Path

import modal

app = modal.App("gravedad-cero-musica")
cache = modal.Volume.from_name("vuelta-rapida-acestep", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("git", "ffmpeg", "libsndfile1")
    .pip_install("torch==2.5.1", "torchaudio==2.5.1")
    .pip_install("git+https://github.com/ace-step/ACE-Step.git")
    .env({"HF_HOME": "/cache/hf"})
)

# nombre -> (etiquetas de estilo, duración en segundos)
TRACKS = {
    "menu": (
        "dreamy space ambient game menu music, instrumental, warm analog synth pads, soft arpeggios, "
        "gentle electronic beat, glittering bells, 90 bpm, calm, wonder, cosmic, loopable",
        80,
    ),
    "partida": (
        "energetic space action game battle music, instrumental, driving electronic drums, pulsing synth bass, "
        "heroic synth lead, arpeggiated synths, 140 bpm, intense, exciting, cosmic, loopable",
        120,
    ),
}


@app.cls(image=image, gpu="L40S", volumes={"/cache": cache}, timeout=2400, scaledown_window=60)
class Music:
    @modal.enter()
    def load(self):
        from acestep.pipeline_ace_step import ACEStepPipeline

        self.pipe = ACEStepPipeline(checkpoint_dir="/cache/acestep", dtype="bfloat16")

    @modal.method()
    def generate(self, name: str, seed: int = 11) -> bytes:
        import subprocess

        tags, seconds = TRACKS[name]
        wav = f"/tmp/{name}.wav"
        self.pipe(
            format="wav",
            audio_duration=seconds,
            prompt=tags,
            lyrics="[inst]",
            infer_step=60,
            guidance_scale=15,
            manual_seeds=[seed],
            save_path=wav,
        )
        cache.commit()
        mp3 = f"/tmp/{name}.mp3"
        # fundido corto al final para que el bucle no dé un golpe
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", wav,
             "-af", f"afade=t=out:st={seconds - 1.5}:d=1.5", "-b:a", "160k", mp3],
            check=True,
        )
        return Path(mp3).read_bytes()


@app.local_entrypoint()
def main(only: str = "", seed: int = 11):
    out = Path(__file__).resolve().parent.parent / "public" / "assets"
    out.mkdir(parents=True, exist_ok=True)
    gen = Music()
    for name in ([only] if only else list(TRACKS)):
        data = gen.generate.remote(name, seed)
        (out / f"musica-{name}.mp3").write_bytes(data)
        print(f"Guardado public/assets/musica-{name}.mp3 ({len(data) // 1024} KB)")
