"""
engine/image_gen.py - geração real de imagens por IA no backend.

- Somente biblioteca padrão (sem pip extra).
- Cadeia de provedores com fallback automático e cooldown inteligente:
  1. HfFluxProvider (FLUX.1-schnell via Gradio REST oficial + mirror, rápido e gratuito, respeita aspect ratio real)
  2. GeminiProvider (se GEMINI_API_KEY válida estiver configurada)
  3. CloudflareProvider (se CF_ACCOUNT_ID + CF_API_TOKEN estiverem configurados)
  4. PollinationsProvider (com respeito automático ao Retry-After do HTTP 402/429)
- Fila de workers para suportar múltiplas variações sem estourar RAM.
- Cache em disco por hash (prompt + aspecto + seed).
"""
import base64
import collections
import hashlib
import json
import os
import queue
import random
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

ALLOWED_ASPECTS = ("1:1", "4:5", "3:4", "9:16", "16:9")
# Múltiplos de 64 ideais para FLUX.1-schnell (entre 256 e 2048)
ASPECT_PIXELS = {
    "1:1": (1024, 1024),
    "4:5": (896, 1152),
    "3:4": (896, 1216),
    "9:16": (768, 1344),
    "16:9": (1344, 768),
}


def build_prompt(raw):
    """Limpa tags legadas (/...) e preserva fielmente o prompt do usuário."""
    text = (raw or "").strip()
    # Remove qualquer tag /modificador antiga caso digitada manualmente
    text = re.sub(r"(?:^|\s)/[A-Za-z0-9_-]+", " ", text).strip()
    text = re.sub(r"\s{2,}", " ", text)
    if not text:
        text = "Professional athletic training photography"
    lower = text.lower()
    if not any(w in lower for w in ("photo", "foto", "illustration", "ilustra", "render", "art", "vector")):
        return f"{text}, photorealistic photography, natural lighting, sharp focus, high detail", "clean"
    return f"{text}, high detail, sharp focus", "clean"


def _secret(name):
    value = os.environ.get(name)
    if value:
        return value
    base = os.environ.get("APPDATA") or os.path.expanduser("~")
    path = os.path.join(base, "MontanhaCreativeSuite", "secrets.json")
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f).get(name)
    except (OSError, ValueError):
        return None


class ProviderError(Exception):
    def __init__(self, message, status=None, retry_after=None):
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after

    def cooldown(self):
        if self.retry_after:
            return self.retry_after
        if self.status in (402, 429):
            return 45
        if self.status in (401, 403):
            return 3600
        return 15


def _request(url, payload=None, headers=None, timeout=90):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    hdrs = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) MontanhaCreative/3.1"}
    if payload is not None:
        hdrs["Content-Type"] = "application/json"
    hdrs.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=hdrs)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()
    except urllib.error.HTTPError as e:
        detail = e.read()[:280].decode("utf-8", "replace")
        ra = e.headers.get("Retry-After")
        retry_sec = float(ra) if ra and ra.isdigit() else None
        if retry_sec is None:
            m = re.search(r"Retry after (\d+)s", detail, re.IGNORECASE)
            if m:
                retry_sec = float(m.group(1)) + 1.0
        raise ProviderError(f"HTTP {e.code} {detail}", status=e.code, retry_after=retry_sec)
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise ProviderError(f"rede: {e}")


class HfFluxProvider:
    """FLUX.1-schnell gratuito via Gradio 5 API (Black Forest Labs + Mirror)."""

    def __init__(self, name, base_url):
        self.name = name
        self.base_url = base_url.rstrip("/")

    def available(self):
        return True

    def generate(self, prompt, aspect, seed):
        w, h = ASPECT_PIXELS.get(aspect, (1024, 1024))
        safe_seed = int(seed) % 2147483647
        call_raw = _request(
            f"{self.base_url}/gradio_api/call/infer",
            payload={"data": [prompt, safe_seed, False, w, h, 4]},
            timeout=20,
        )
        call_data = json.loads(call_raw.decode("utf-8", "replace"))
        event_id = call_data.get("event_id")
        if not event_id:
            raise ProviderError("HF Space não retornou event_id")

        sse_raw = _request(f"{self.base_url}/gradio_api/call/infer/{event_id}", timeout=75)
        sse_txt = sse_raw.decode("utf-8", "replace")

        if "event: error" in sse_txt:
            raise ProviderError(f"HF Space ocupada/quota: {sse_txt[:160]}", status=429, retry_after=25)

        img_url = None
        for line in sse_txt.splitlines():
            if line.startswith("data:"):
                raw_json = line[5:].strip()
                try:
                    arr = json.loads(raw_json)
                    if isinstance(arr, list) and arr:
                        first = arr[0]
                        if isinstance(first, dict):
                            img_url = first.get("url")
                            if not img_url and first.get("path"):
                                img_url = f"{self.base_url}/gradio_api/file={first['path']}"
                            if img_url:
                                break
                except Exception:
                    continue

        if not img_url:
            raise ProviderError("HF Space não retornou URL da imagem gerada")

        return _request(img_url, timeout=45)


class GeminiProvider:
    name = "gemini"

    def available(self):
        return bool(_secret("GEMINI_API_KEY"))

    def generate(self, prompt, aspect, seed):
        model = _secret("GEMINI_IMAGE_MODEL") or "gemini-2.5-flash-image"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseModalities": ["IMAGE"],
                "imageConfig": {"aspectRatio": aspect},
            },
        }
        raw = _request(url, payload, {"x-goog-api-key": _secret("GEMINI_API_KEY")})
        data = json.loads(raw)
        for cand in data.get("candidates", []):
            for part in (cand.get("content") or {}).get("parts", []):
                inline = part.get("inlineData") or part.get("inline_data")
                if inline and inline.get("data"):
                    return base64.b64decode(inline["data"])
        raise ProviderError("Gemini não devolveu imagem")


class CloudflareProvider:
    name = "cloudflare"

    def available(self):
        return bool(_secret("CF_ACCOUNT_ID") and _secret("CF_API_TOKEN"))

    def generate(self, prompt, aspect, seed):
        w, h = ASPECT_PIXELS.get(aspect, (1024, 1024))
        url = (
            f"https://api.cloudflare.com/client/v4/accounts/{_secret('CF_ACCOUNT_ID')}/ai/run/"
            "@cf/black-forest-labs/flux-1-schnell"
        )
        raw = _request(
            url,
            {"prompt": prompt, "steps": 6, "width": w, "height": h},
            {"Authorization": "Bearer " + _secret("CF_API_TOKEN")},
        )
        data = json.loads(raw)
        b64 = (data.get("result") or {}).get("image")
        if not b64:
            raise ProviderError("Cloudflare sem imagem na resposta")
        return base64.b64decode(b64)


class PollinationsProvider:
    name = "pollinations"

    def available(self):
        return True

    def generate(self, prompt, aspect, seed):
        w, h = ASPECT_PIXELS.get(aspect, (1024, 1024))
        url = (
            f"https://image.pollinations.ai/prompt/{urllib.parse.quote(prompt)}"
            f"?width={w}&height={h}&model=flux&nologo=true&seed={int(seed)}"
        )
        headers = {}
        token = _secret("POLLINATIONS_TOKEN")
        if token:
            headers["Authorization"] = "Bearer " + token
        try:
            return _request(url, None, headers, timeout=90)
        except ProviderError as e:
            # Se for rate-limit curto (ex: Retry after 10s), aguarda uma vez e tenta novamente
            if e.status in (402, 429) and e.retry_after and e.retry_after <= 25:
                time.sleep(e.retry_after)
                return _request(url, None, headers, timeout=90)
            raise


PROVIDERS = {
    p.name: p
    for p in (
        HfFluxProvider("flux-bfl", "https://black-forest-labs-flux-1-schnell.hf.space"),
        HfFluxProvider("flux-mirror", "https://multimodalart-flux-1-merged.hf.space"),
        CloudflareProvider(),
        GeminiProvider(),
        PollinationsProvider(),
    )
}
DEFAULT_PROVIDER_CHAIN = "flux-bfl,flux-mirror,cloudflare,gemini,pollinations"


def _sniff_ext(b):
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if b[:3] == b"\xff\xd8\xff":
        return "jpg"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return "webp"
    return None


class ImageService:
    def __init__(self, cache_dir, providers=None, max_queue=32, keep_jobs=120, workers=2):
        self.cache_dir = cache_dir
        os.makedirs(cache_dir, exist_ok=True)
        self._providers_override = providers
        self._queue = queue.Queue(maxsize=max_queue)
        self._jobs = {}
        self._order = collections.deque()
        self._keep = keep_jobs
        self._cooldown = {}
        self._lock = threading.Lock()
        for _ in range(max(1, workers)):
            threading.Thread(target=self._worker, daemon=True).start()

    def submit(self, prompt, aspect="1:1", seed=None):
        prompt = (prompt or "").strip()
        if not prompt:
            return {"status": "error", "error": "Prompt em branco"}
        if len(prompt) > 1500:
            return {"status": "error", "error": "Prompt muito longo (máx. 1500 caracteres)"}
        if aspect not in ALLOWED_ASPECTS:
            aspect = "1:1"
        try:
            seed = int(seed) if seed is not None else random.randint(1, 999999)
        except (TypeError, ValueError):
            seed = random.randint(1, 999999)

        w, h = ASPECT_PIXELS[aspect]
        job = {
            "job_id": uuid.uuid4().hex,
            "status": "queued",
            "image_id": None,
            "aspect": aspect,
            "width": w,
            "height": h,
            "error": None,
            "provider": None,
            "_prompt": prompt,
            "_aspect": aspect,
            "_seed": seed,
        }
        try:
            self._queue.put_nowait(job)
        except queue.Full:
            return {"status": "error", "error": "Fila cheia, tente em instantes"}
        with self._lock:
            self._jobs[job["job_id"]] = job
            self._order.append(job["job_id"])
            while len(self._order) > self._keep:
                self._jobs.pop(self._order.popleft(), None)
        return self._public(job)

    def get(self, job_id):
        with self._lock:
            job = self._jobs.get(job_id)
            return self._public(job) if job else {"status": "error", "error": "Job desconhecido"}

    def image_path(self, image_id):
        if not re.fullmatch(r"[a-f0-9]{32}\.(png|jpg|webp)", image_id or ""):
            return None
        path = os.path.join(self.cache_dir, image_id)
        return path if os.path.isfile(path) else None

    @staticmethod
    def _public(job):
        return {k: v for k, v in job.items() if not k.startswith("_")}

    def _providers(self):
        if self._providers_override is not None:
            return self._providers_override
        names = (_secret("IMAGE_PROVIDERS") or DEFAULT_PROVIDER_CHAIN).split(",")
        return [PROVIDERS[n.strip()] for n in names if n.strip() in PROVIDERS]

    def _find_cached(self, key):
        for ext in ("png", "jpg", "webp"):
            if os.path.isfile(os.path.join(self.cache_dir, f"{key}.{ext}")):
                return f"{key}.{ext}"
        return None

    def _worker(self):
        while True:
            job = self._queue.get()
            try:
                self._process(job)
            except Exception as e:
                job["status"], job["error"] = "error", f"Erro interno: {e}"

    def _process(self, job):
        job["status"] = "running"
        full_prompt, _ = build_prompt(job["_prompt"])
        key = hashlib.sha256(
            f"{full_prompt}|{job['_aspect']}|{job['_seed']}".encode("utf-8")
        ).hexdigest()[:32]

        cached = self._find_cached(key)
        if cached:
            job.update(status="done", image_id=cached, provider="cache")
            return

        errors = []
        for prov in self._providers():
            if not prov.available():
                continue
            with self._lock:
                wait = self._cooldown.get(prov.name, 0) - time.time()
            if wait > 0:
                errors.append(f"{prov.name} em cooldown ({int(wait)}s)")
                continue
            try:
                data = prov.generate(full_prompt, job["_aspect"], job["_seed"])
                ext = _sniff_ext(data)
                if not ext or len(data) < 3000:
                    raise ProviderError("resposta não é uma imagem válida")
                name = f"{key}.{ext}"
                tmp = os.path.join(self.cache_dir, name + ".tmp")
                with open(tmp, "wb") as f:
                    f.write(data)
                os.replace(tmp, os.path.join(self.cache_dir, name))
                job.update(status="done", image_id=name, provider=prov.name)
                return
            except ProviderError as e:
                with self._lock:
                    self._cooldown[prov.name] = time.time() + e.cooldown()
                errors.append(f"{prov.name}: {e}")
            except Exception as e:
                errors.append(f"{prov.name}: {e}")

        job.update(
            status="error",
            error="Nenhum motor geracional disponível no momento. Detalhes: " + " | ".join(errors),
        )
