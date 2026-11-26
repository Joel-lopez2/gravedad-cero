"""Genera los modelos 3D del juego en Modal: SDXL hace una imagen de referencia de cada objeto
y TRELLIS (microsoft/TRELLIS-image-large, licencia MIT) la convierte en un GLB con textura.

Uso:
    python -m modal run modal_assets/models3d.py                  # todos
    python -m modal run modal_assets/models3d.py --only hielo     # uno
    python -m modal run modal_assets/models3d.py --seed 5         # otra variante

Salida: public/assets/models/<nombre>.glb y la imagen de referencia <nombre>.png
"""
import io
from pathlib import Path

import modal

app = modal.App("gravedad-cero-modelos3d")
hf_sdxl = modal.Volume.from_name("vuelta-rapida-hf-cache", create_if_missing=True)   # SDXL ya descargado
hf_trellis = modal.Volume.from_name("gravedad-cero-trellis", create_if_missing=True)

STYLE = ("single object, isolated on a plain white background, centered, full object in frame, "
         "stylized high quality 3d game asset, soft studio lighting, crisp detail")
HEADV = "front view, head only, no body, no neck, cute stylized character head, "
OBJECTS = {
    "asteroide1": "product shot of one lone potato-shaped asteroid floating on a pure white background, grey-blue cratered rock, white frost patches, one cyan ice crystal vein, " + STYLE,
    "asteroide2": "a large lumpy asteroid of frozen rock, deep navy stone with white snow caps and violet ice shards, " + STYLE,
    "asteroide3": "a cracked space rock with sharp blue ice crystals growing out of it, frosty surface, " + STYLE,
    "hielo": "a chunk of glacier ice, translucent pale blue crystal block with sharp faceted edges, " + STYLE,
    "blaster": "product shot of a sci-fi toy blaster pistol, sleek white and graphite body, orange accent panels, glowing cyan energy barrel, side view, " + STYLE,
    "granada": "product shot of a sci-fi magnetic grenade, round metal sphere with orange bands, glowing cyan core window and small antenna, " + STYLE,
    "jetpack": "product shot of a compact astronaut jetpack backpack seen from behind, white rounded shell, orange stripes, two chrome thruster nozzles at the bottom, " + STYLE,
    "chatarra": "a small sci-fi cargo crate, white metal panels with orange stripes and bolts, slightly dented, " + STYLE,
    # ---- armas (se ven en la mano y de cerca: mucho detalle, de perfil, una sola) ----
    "francotirador": "product shot of exactly one single sci-fi sniper rifle shown once, complete and uncropped, long slim barrel, large scope on top, white and graphite body with orange accents, glowing cyan energy cells, side view, " + STYLE,
    "escopeta": "product shot of exactly one single compact sci-fi shotgun shown once, complete and uncropped with space around it, short wide barrel, chunky graphite body with orange grip panels, glowing cyan vents, side view, " + STYLE,
    # ---- rocas de cada planeta ----
    "roca_luna": "product shot of one lone grey moon rock boulder, pale grey regolith with small craters and dusty surface, " + STYLE,
    "roca_marte": "product shot of one lone martian boulder, rusty red-orange rock with dark basalt layers and dust, " + STYLE,
    "roca_alien": "product shot of one lone alien rock, deep purple stone with glowing teal crystal veins and pink mineral spots, " + STYLE,
    "hielo_anillo": "product shot of one lone chunk of planetary ring ice, creamy dirty ice block with clean white fractured faces, " + STYLE,
    # ---- piezas de los mapas ----
    "modulo_aterrizaje": "product shot of one small lunar lander module, gold foil body on four spindly legs with round footpads, small antennas, " + STYLE,
    "caja_suministros": "product shot of one sci-fi supply crate, white and orange hard case with handles and bolts, " + STYLE,
    "cupula": "product shot of one sci-fi habitat dome, white panelled half sphere on a ring base, round windows glowing warm, small airlock door, " + STYLE,
    "rover": "product shot of exactly one six wheeled mars rover floating on a pure white background, no ground, white body, solar panel deck on top, camera mast, chunky wheels, " + STYLE,
    "chimenea_roca": "product shot of one lone desert hoodoo rock pillar, tall red sandstone column with layered bands and a wider cap rock, " + STYLE,
    "meseta": "product shot of one lone flat topped red rock mesa block, layered sandstone cliffs, " + STYLE,
    "seta_gigante": "product shot of one alien giant mushroom, tall pale blue glowing stem, wide flat purple cap with white spots, bioluminescent, " + STYLE,
    "monolito": "product shot of one alien black obsidian monolith slab, glowing teal and pink rune carvings, " + STYLE,
    "aguja_cristal": "product shot of one tall alien crystal spire, hexagonal teal glowing crystal shard, " + STYLE,
    "contenedor": "product shot of exactly one single small sci-fi cargo container shown once, rusty red corrugated metal box with doors, three quarter view, " + STYLE,
    "tanque": "product shot of one round spherical fuel tank, white metal sphere with orange band and pipes, " + STYLE,
    "casco_nave": "product shot of one broken spaceship hull section, white cylindrical fuselage with torn open rear, panel lines and windows, " + STYLE,
    # ---- cabezas de personaje (el cuerpo animado sigue hecho en código) ----
    "cabeza_astro": "product shot of one astronaut space helmet, white rounded shell with large reflective gold visor, small side lamps, front view, " + STYLE,
    "cabeza_piloto": "product shot of one sci-fi fighter pilot helmet, dark graphite shell with black T shaped visor and orange crest, front view, " + STYLE,
    "cabeza_gris": "product shot of one grey alien head, big glossy black almond eyes, smooth pale grey skin, " + HEADV + STYLE,
    "cabeza_ciclope": "product shot of one green cyclops alien head, single big eye with orange iris, two small horns, " + HEADV + STYLE,
    "cabeza_pulpo": "product shot of one pink octopus alien head with short tentacles hanging below, big friendly eyes, " + HEADV + STYLE,
    "cabeza_gelatina": "product shot of one translucent turquoise jelly slime alien head with two eyes and a smile, " + HEADV + STYLE,
    "cabeza_insecto": "product shot of one insect alien head, glossy compound eyes, antennae and small mandibles, green and purple shell, " + HEADV + STYLE,
    "cabeza_reptil": "product shot of one lizard alien head, green scales, yellow slit eyes, small head frill, " + HEADV + STYLE,
    "cabeza_droide": "product shot of one robot droid head, white rounded casing with one round cyan camera eye, front view, " + STYLE,
    "cabeza_dron": "product shot of one spherical floating robot drone head, big round lens eye, two small antennas, front view, " + STYLE,
    "cabeza_mecha": "product shot of one boxy mecha robot head, grey armor plates, twin glowing yellow round eyes, vent grill mouth, front view, " + STYLE,
    "acc_chistera": "product shot of one black top hat with a colored ribbon band, " + STYLE,
    "acc_corona": "product shot of one small golden crown with red jewels, " + STYLE,
}
SEEDS = {"asteroide1": 21, "francotirador": 41, "escopeta": 52, "contenedor": 63, "rover": 74}   # semillas que dieron mejor resultado
NEGATIVE = "multiple objects, two objects, duplicates, several weapons, collage, split screen, sand, desert floor, terrain, pile of rocks, many rocks, landscape, close-up, background scenery, text, watermark, ground, shadow on floor, cropped, blurry, people"

# ---------- imagen de referencia (SDXL) ----------
sdxl_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("torch==2.5.1", "diffusers==0.32.2", "transformers==4.48.3", "accelerate==1.3.0",
                 "safetensors==0.5.2", "pillow==11.1.0", "hf_transfer==0.1.9")
    .env({"HF_HOME": "/cache", "HF_HUB_ENABLE_HF_TRANSFER": "1"})
)


@app.cls(image=sdxl_image, gpu="L40S", volumes={"/cache": hf_sdxl}, timeout=1200, scaledown_window=30)
class Painter:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import StableDiffusionXLPipeline
        self.pipe = StableDiffusionXLPipeline.from_pretrained(
            "stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16", use_safetensors=True).to("cuda")

    @modal.method()
    def paint(self, name: str, seed: int) -> bytes:
        import torch
        img = self.pipe(prompt=OBJECTS[name], negative_prompt=NEGATIVE, width=1024, height=1024, num_inference_steps=30,
                        guidance_scale=6.5, generator=torch.Generator("cuda").manual_seed(seed)).images[0]
        buf = io.BytesIO(); img.save(buf, format="PNG")
        return buf.getvalue()


# ---------- imagen a 3D (TRELLIS) ----------
ARCH = "8.0;8.6;8.9"   # A100, A10/A6000, L40S
trellis_image = (
    modal.Image.from_registry("nvidia/cuda:12.1.1-devel-ubuntu22.04", add_python="3.11")
    .apt_install("git", "build-essential", "libgl1", "libglib2.0-0", "ninja-build")
    .pip_install("torch==2.4.0", "torchvision==0.19.0", index_url="https://download.pytorch.org/whl/cu121")
    .pip_install("xformers==0.0.27.post2", index_url="https://download.pytorch.org/whl/cu121")
    .pip_install("pillow", "imageio", "imageio-ffmpeg", "tqdm", "easydict", "opencv-python-headless", "scipy", "ninja",
                 "rembg", "onnxruntime", "trimesh", "open3d", "xatlas", "pyvista", "pymeshfix", "igraph",
                 "transformers==4.46.3", "huggingface_hub", "hf_transfer", "spconv-cu120", "plyfile", "setuptools", "wheel")
    .pip_install("git+https://github.com/EasternJournalist/utils3d.git@9a4eb15e4021b67b12c460c7057d642626897ec8")
    .pip_install("kaolin", find_links="https://nvidia-kaolin.s3.us-east-2.amazonaws.com/torch-2.4.0_cu121.html")
    .apt_install("clang")
    .env({"TORCH_CUDA_ARCH_LIST": ARCH, "FORCE_CUDA": "1", "CUDA_HOME": "/usr/local/cuda", "CC": "gcc", "CXX": "g++"})
    .run_commands(
        "git clone --branch v0.3.3 --depth 1 https://github.com/NVlabs/nvdiffrast.git /opt/ext/nvdiffrast && pip install --no-build-isolation /opt/ext/nvdiffrast",
        "git clone --recurse-submodules https://github.com/JeffreyXiang/diffoctreerast.git /opt/ext/diffoctreerast && pip install --no-build-isolation /opt/ext/diffoctreerast",
        "git clone https://github.com/autonomousvision/mip-splatting.git /opt/ext/mip-splatting && pip install --no-build-isolation /opt/ext/mip-splatting/submodules/diff-gaussian-rasterization/",
        "git clone --recurse-submodules https://github.com/microsoft/TRELLIS.git /opt/TRELLIS",
    )
    .apt_install("libegl1", "libgomp1", "libxext6", "libxrender1", "libsm6", "libx11-6", "libusb-1.0-0", "libxi6", "libxxf86vm1", "libxfixes3", "libxkbcommon0", "libglu1-mesa")   # open3d
    .env({"PYTHONPATH": "/opt/TRELLIS", "ATTN_BACKEND": "xformers", "SPCONV_ALGO": "native",
          "HF_HOME": "/cache", "HF_HUB_ENABLE_HF_TRANSFER": "1", "U2NET_HOME": "/cache/u2net"})
)


@app.cls(image=trellis_image, gpu="L40S", volumes={"/cache": hf_trellis}, timeout=2400, scaledown_window=30)
class Sculptor:
    @modal.enter()
    def load(self):
        from trellis.pipelines import TrellisImageTo3DPipeline
        self.pipe = TrellisImageTo3DPipeline.from_pretrained("microsoft/TRELLIS-image-large")
        self.pipe.cuda()
        hf_trellis.commit()

    @modal.method()
    def sculpt(self, png: bytes, seed: int, simplify: float = 0.95) -> bytes:
        from PIL import Image
        from trellis.utils import postprocessing_utils
        image = Image.open(io.BytesIO(png)).convert("RGB")
        out = self.pipe.run(image, seed=seed)
        glb = postprocessing_utils.to_glb(out["gaussian"][0], out["mesh"][0], simplify=simplify, texture_size=1024)
        buf = io.BytesIO(); glb.export(buf, file_type="glb")
        hf_trellis.commit()
        return buf.getvalue()


@app.local_entrypoint()
def main(only: str = "", seed: int = 3, simplify: float = 0.985, paint_only: bool = False, sculpt_only: bool = False):
    # paint_only: solo las imágenes de referencia (para revisarlas); sculpt_only: 3D a partir de las imágenes ya guardadas
    out = Path(__file__).resolve().parent.parent / "public" / "assets" / "models"
    out.mkdir(parents=True, exist_ok=True)
    names = only.split(",") if only else list(OBJECTS)
    seeds = {n: SEEDS.get(n, seed) for n in names}
    if sculpt_only:
        pngs = {n: (out / f"{n}.png").read_bytes() for n in names}
    else:
        painter = Painter()
        pngs = dict(zip(names, painter.paint.map(names, [seeds[n] for n in names])))
        for n, png in pngs.items():
            (out / f"{n}.png").write_bytes(png)
            print(f"Imagen de referencia: public/assets/models/{n}.png")
    if paint_only:
        return
    sculptor = Sculptor()
    ns = list(pngs)
    # en paralelo (varias GPU a la vez); cada uno se guarda en cuanto llega
    for n, data in zip(ns, sculptor.sculpt.map([pngs[n] for n in ns], [seeds[n] for n in ns], [simplify] * len(ns))):
        (out / f"{n}.glb").write_bytes(data)
        print(f"Guardado public/assets/models/{n}.glb ({len(data) // 1024} KB)", flush=True)
