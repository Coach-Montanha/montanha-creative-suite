import base64
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import uuid
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "Data")
os.makedirs(DATA_DIR, exist_ok=True)
SERVER_LOG = os.path.join(DATA_DIR, "server.log")


class SafeLogWriter:
    def __init__(self, filepath):
        self.filepath = filepath

    def write(self, text):
        try:
            if text:
                with open(self.filepath, "a", encoding="utf-8") as f:
                    f.write(text)
        except Exception:
            pass

    def flush(self):
        pass


if sys.stdout is None or not hasattr(sys.stdout, "write"):
    sys.stdout = SafeLogWriter(SERVER_LOG)
if sys.stderr is None or not hasattr(sys.stderr, "write"):
    sys.stderr = SafeLogWriter(SERVER_LOG)

from engine import MediaBridge, CraftBridge, MotionEngine, NeuralEngine, DownloaderEngine, ImageService

CONFIG_PATH = os.path.join(BASE_DIR, "config.json")
AI_CACHE_DIR = os.path.join(BASE_DIR, "temp", "ai_cache")
BROLL_DIR = os.path.join(BASE_DIR, "temp", "broll")
os.makedirs(BROLL_DIR, exist_ok=True)

IMAGES = ImageService(AI_CACHE_DIR)

ALLOWED_CONFIG_KEYS = {
    "output_dir", "temp_dir", "gdrive_scripts_dir", "gdrive_videos_dir",
    "default_voice", "default_format", "soundcraft_enabled",
}
MAX_POST_BYTES = 85 * 1024 * 1024  # suporta upload de vídeo curto B-Roll (até ~60MB raw -> base64)
PUBLIC_STATIC_EXTS = {
    ".html", ".css", ".js", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".svg", ".woff", ".woff2", ".ttf",
}
BLOCKED_DIR_PREFIXES = ("/Data/", "/engine/", "/tools/", "/temp/", "/output/", "/graphify-out/")
ALLOWED_BROLL_EXTS = {".mp4", ".mov", ".webm", ".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_YTDLP_HOSTS = ("instagram.com", "tiktok.com", "youtube.com", "youtu.be")


def load_config():
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {
        "output_dir": os.path.join(BASE_DIR, "output"),
        "temp_dir": os.path.join(BASE_DIR, "temp"),
        "gdrive_scripts_dir": r"H:\Meu Drive\Montanha Media Lab\Roteiros",
        "gdrive_videos_dir": r"H:\Meu Drive\Montanha Media Lab\Videos Renderizados",
        "default_voice": "pt-BR-AntonioNeural",
        "default_format": "9:16",
        "soundcraft_enabled": True,
    }


def save_config(cfg):
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)


def resolve_broll_id(broll_id: str):
    if not broll_id or not re.fullmatch(r"broll_[a-f0-9]{12,32}\.(mp4|mov|webm|jpg|jpeg|png|webp)", broll_id):
        return None
    full = os.path.join(BROLL_DIR, broll_id)
    return full if os.path.isfile(full) else None


def resolve_medialab_export(filename: str):
    if not filename or filename != os.path.basename(filename):
        return None
    cfg = load_config()
    bridge = MediaBridge(cfg)
    exp_dir = os.path.abspath(os.path.join(bridge.media_lab_path, "exports"))
    cand = os.path.abspath(os.path.join(exp_dir, filename))
    if not cand.startswith(exp_dir + os.sep) or not os.path.isfile(cand):
        return None
    return cand


def guess_mime(ext: str) -> str:
    ext = ext.lower()
    return {
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".webm": "video/webm",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".m4a": "audio/mp4",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }.get(ext, "application/octet-stream")


class SuiteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        p = urllib.parse.urlparse(self.path).path.lower()
        if p in ("", "/") or p.endswith((".html", ".js", ".css")):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def log_message(self, format, *args):
        try:
            line = "%s - - [%s] %s\n" % (self.address_string(), self.log_date_time_string(), format % args)
            if sys.stderr and hasattr(sys.stderr, "write"):
                sys.stderr.write(line)
        except Exception:
            pass

    def origin_ok(self):
        server_port = self.server.server_address[1]
        valid_hosts = {
            f"127.0.0.1:{server_port}",
            f"localhost:{server_port}",
            "127.0.0.1",
            "localhost",
        }
        host = self.headers.get("Host", "")
        if host not in valid_hosts:
            return False
        origin = self.headers.get("Origin")
        if origin is None:
            return True
        clean_origin = origin.replace("http://", "").replace("https://", "")
        return clean_origin in valid_hosts

    def stream_file(self, file_path: str, disposition: str = None):
        if not file_path or not os.path.isfile(file_path):
            self.send_error(404, "File not found")
            return
        file_size = os.path.getsize(file_path)
        ext = os.path.splitext(file_path)[1].lower()
        mime = guess_mime(ext)
        range_hdr = self.headers.get("Range")

        if range_hdr and range_hdr.startswith("bytes="):
            try:
                parts = range_hdr[6:].split("-")
                start = int(parts[0]) if parts[0] else 0
                end = int(parts[1]) if len(parts) > 1 and parts[1] else file_size - 1
                start = max(0, min(start, file_size - 1))
                end = max(start, min(end, file_size - 1))
                length = end - start + 1
                self.send_response(206)
                self.send_header("Content-Type", mime)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
                self.send_header("Content-Length", str(length))
                if disposition:
                    self.send_header("Content-Disposition", disposition)
                self.end_headers()
                with open(file_path, "rb") as f:
                    f.seek(start)
                    rem = length
                    while rem > 0:
                        chunk = f.read(min(1024 * 512, rem))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        rem -= len(chunk)
                return
            except Exception:
                pass

        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(file_size))
        if disposition:
            self.send_header("Content-Disposition", disposition)
        self.end_headers()
        with open(file_path, "rb") as f:
            while True:
                chunk = f.read(1024 * 1024)
                if not chunk:
                    break
                self.wfile.write(chunk)

    def serve_ai_image(self, image_id):
        path = IMAGES.image_path(image_id)
        if not path:
            self.send_error(404, "Imagem não encontrada")
            return
        self.stream_file(path)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        query = urllib.parse.parse_qs(parsed.query)

        if path in ("", "/"):
            self.path = "/index.html"
            return super().do_GET()

        if path.startswith("/api/"):
            if not self.origin_ok():
                self.send_error(403, "Origem não permitida")
                return

        if path == "/api/ping":
            self.send_json({"status": "ok", "app": "Montanha Creative", "port": self.server.server_address[1]})
        elif path == "/api/config":
            self.send_json(load_config())
        elif path == "/api/craft/status":
            cfg = load_config()
            craft = CraftBridge(cfg)
            self.send_json(craft.check_engines())
        elif path == "/api/gdrive/files":
            cfg = load_config()
            bridge = MediaBridge(cfg)
            folder = query.get("folder", [None])[0]
            self.send_json(bridge.list_gdrive_scripts(folder=folder))
        elif path == "/api/medialab/resources":
            cfg = load_config()
            bridge = MediaBridge(cfg)
            self.send_json(bridge.list_media_lab_resources())
        elif path == "/api/medialab/script":
            fname = query.get("file", [None])[0]
            fpath = resolve_medialab_export(fname)
            if not fpath or os.path.splitext(fpath)[1].lower() not in (".srt", ".ass", ".txt"):
                self.send_json({"success": False, "error": "Legenda/transcrição não encontrada"}, status=404)
                return
            try:
                raw_txt = open(fpath, "r", encoding="utf-8", errors="replace").read()
                ext = os.path.splitext(fpath)[1].lower()
                lines = []
                for ln in raw_txt.splitlines():
                    s = ln.strip()
                    if not s or s.isdigit() or "-->" in s:
                        continue
                    if ext == ".ass":
                        if s.startswith("Dialogue:"):
                            parts = s.split(",", 9)
                            if len(parts) == 10:
                                clean = re.sub(r"\{[^}]*\}", "", parts[9]).replace("\\N", " ").strip()
                                if clean:
                                    lines.append(clean)
                    else:
                        lines.append(s)
                self.send_json({"success": True, "file": os.path.basename(fpath), "text": " ".join(lines)})
            except Exception as e:
                self.send_json({"success": False, "error": str(e)}, status=500)
        elif path == "/api/medialab/media":
            fname = query.get("file", [None])[0]
            dl_flag = query.get("dl", ["0"])[0] == "1"
            fpath = resolve_medialab_export(fname)
            if not fpath:
                self.send_error(404, "Arquivo do Media Lab não encontrado")
                return
            disp = f'{"attachment" if dl_flag else "inline"}; filename="{os.path.basename(fpath)}"'
            self.stream_file(fpath, disposition=disp)
        elif path == "/api/ai/job":
            job_id = query.get("id", [""])[0]
            self.send_json(IMAGES.get(job_id))
        elif path == "/api/ai/image":
            image_id = query.get("id", [""])[0]
            self.serve_ai_image(image_id)
        elif path == "/api/broll/file":
            broll_id = query.get("id", [""])[0]
            bpath = resolve_broll_id(broll_id)
            if not bpath:
                self.send_error(404, "B-Roll não encontrado")
                return
            self.stream_file(bpath)
        elif path == "/api/videos":
            cfg = load_config()
            out_dir = cfg.get("output_dir", os.path.join(BASE_DIR, "output"))
            videos = []
            if os.path.exists(out_dir):
                for f in os.listdir(out_dir):
                    if f.startswith("preview_audio_"):
                        continue
                    if f.lower().endswith((".mp4", ".mov", ".webm", ".png", ".jpg", ".jpeg", ".webp")):
                        full = os.path.join(out_dir, f)
                        videos.append({
                            "name": f,
                            "size": os.path.getsize(full),
                            "mtime": os.path.getmtime(full),
                            "is_video": f.lower().endswith((".mp4", ".mov", ".webm")),
                            "url": f"/download?file={urllib.parse.quote(f)}",
                        })
                videos.sort(key=lambda x: x["mtime"], reverse=True)
            self.send_json({"success": True, "videos": videos})
        elif path == "/download":
            filename = query.get("file", [None])[0]
            dl_flag = query.get("dl", ["0"])[0] == "1"
            if not filename:
                self.send_error(400, "Missing file parameter")
                return
            cfg = load_config()
            out_dir = cfg.get("output_dir", os.path.join(BASE_DIR, "output"))
            safe_name = os.path.basename(filename)
            file_path = os.path.join(out_dir, safe_name)
            disp_type = "attachment" if dl_flag else "inline"
            self.stream_file(file_path, disposition=f'{disp_type}; filename="{safe_name}"')
        else:
            norm = path.replace("\\", "/")
            parts = [seg for seg in norm.split("/") if seg]
            if (
                not parts
                or any(seg.startswith(".") or seg == ".." for seg in parts)
                or any((norm + "/").startswith(pref) for pref in BLOCKED_DIR_PREFIXES)
                or os.path.splitext(parts[-1])[1].lower() not in PUBLIC_STATIC_EXTS
            ):
                self.send_error(404, "Not Found")
                return
            return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if not self.origin_ok():
            self.send_error(403, "Origem não permitida")
            return

        content_length = int(self.headers.get("Content-Length", 0))
        if content_length > MAX_POST_BYTES:
            self.send_error(413, "Payload excede limite permitido (85MB)")
            return
        post_data = self.rfile.read(content_length) if content_length > 0 else b"{}"

        try:
            body = json.loads(post_data.decode("utf-8"))
        except Exception:
            body = {}

        if path == "/api/config":
            cfg = load_config()
            for k, v in body.items():
                if k in ALLOWED_CONFIG_KEYS:
                    cfg[k] = v
            save_config(cfg)
            self.send_json({"success": True, "config": cfg})

        elif path == "/api/broll/upload":
            data_b64 = body.get("data", "")
            orig_name = os.path.basename(body.get("filename", "broll.mp4"))
            ext = os.path.splitext(orig_name)[1].lower()
            if ext not in ALLOWED_BROLL_EXTS:
                self.send_json({"success": False, "error": f"Extensão não suportada: {ext}"}, status=400)
                return
            if "," in data_b64:
                data_b64 = data_b64.split(",", 1)[1]
            try:
                raw_bytes = base64.b64decode(data_b64)
            except Exception:
                self.send_json({"success": False, "error": "Dados base64 inválidos"}, status=400)
                return
            if len(raw_bytes) < 100:
                self.send_json({"success": False, "error": "Arquivo vazio ou corrompido"}, status=400)
                return
            broll_id = f"broll_{uuid.uuid4().hex[:16]}{ext}"
            dest = os.path.join(BROLL_DIR, broll_id)
            with open(dest, "wb") as f:
                f.write(raw_bytes)
            is_video = ext in (".mp4", ".mov", ".webm")
            self.send_json({
                "success": True,
                "broll_id": broll_id,
                "name": orig_name,
                "is_video": is_video,
                "url": f"/api/broll/file?id={broll_id}",
            })

        elif path == "/api/broll/use-medialab":
            fname = os.path.basename((body.get("file") or "").strip())
            fpath = resolve_medialab_export(fname)
            ext = os.path.splitext(fname)[1].lower()
            if not fpath or ext not in ALLOWED_BROLL_EXTS:
                self.send_json({"success": False, "error": "Mídia do Media Lab inválida ou não encontrada"}, status=404)
                return
            broll_id = f"broll_{uuid.uuid4().hex[:16]}{ext}"
            shutil.copy2(fpath, os.path.join(BROLL_DIR, broll_id))
            self.send_json({
                "success": True,
                "broll_id": broll_id,
                "name": f"Media Lab: {fname}",
                "is_video": ext in (".mp4", ".mov", ".webm"),
                "url": f"/api/broll/file?id={broll_id}",
            })

        elif path == "/api/broll/import-url":
            raw_url = (body.get("url") or "").strip()
            u_parsed = urllib.parse.urlparse(raw_url)
            host = (u_parsed.hostname or "").lower()
            if u_parsed.scheme not in ("http", "https") or not any(
                host == h or host.endswith("." + h) for h in ALLOWED_YTDLP_HOSTS
            ):
                self.send_json(
                    {"success": False, "error": "Informe um link válido do Instagram, TikTok ou YouTube."},
                    status=400,
                )
                return
            if not shutil.which("yt-dlp"):
                self.send_json({"success": False, "error": "yt-dlp não encontrado no sistema."}, status=500)
                return
            token = uuid.uuid4().hex[:16]
            out_tmpl = os.path.join(BROLL_DIR, f"broll_{token}.%(ext)s")
            cmd = [
                "yt-dlp", "--no-playlist", "--max-filesize", "60M",
                "-f", "mp4/bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
                "--merge-output-format", "mp4",
                "-o", out_tmpl, raw_url,
            ]
            try:
                res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
                found = [f for f in os.listdir(BROLL_DIR) if f.startswith(f"broll_{token}.")]
                if res.returncode != 0 or not found:
                    self.send_json(
                        {"success": False, "error": "Não foi possível baixar este link (privado ou indisponível)."},
                        status=400,
                    )
                    return
                broll_id = found[0]
                ext = os.path.splitext(broll_id)[1].lower()
                self.send_json({
                    "success": True,
                    "broll_id": broll_id,
                    "name": f"Importado ({host})",
                    "is_video": ext in (".mp4", ".mov", ".webm"),
                    "url": f"/api/broll/file?id={broll_id}",
                })
            except Exception as e:
                self.send_json({"success": False, "error": str(e)}, status=500)

        elif path == "/api/preview-audio":
            cfg = load_config()
            script_text = (body.get("text") or "").strip()
            voice = body.get("voice", cfg.get("default_voice", "pt-BR-AntonioNeural"))
            bgm = body.get("bgm", "none")
            sfx = body.get("sfx", "none")
            if not script_text:
                self.send_json({"success": False, "error": "Digite o roteiro para ouvir a locução."}, status=400)
                return
            try:
                craft = CraftBridge(cfg)
                motion = MotionEngine(cfg, craft, image_service=IMAGES)
                res = motion.generate_audio_preview(script_text, voice=voice, bgm=bgm, sfx=sfx)
                self.send_json(res)
            except Exception as e:
                self.send_json({"success": False, "error": str(e)}, status=500)

        elif path == "/api/generate-video":
            cfg = load_config()
            script_text = (body.get("text") or "").strip()
            title = (body.get("title") or "Montanha Video").strip()
            fmt = body.get("format", cfg.get("default_format", "9:16"))
            voice = body.get("voice", cfg.get("default_voice", "pt-BR-AntonioNeural"))
            subtitle_style = body.get("subtitle_style", "hormozi_gold")
            bgm = body.get("bgm", "none")
            motion_type = body.get("motion", "none")
            sfx = body.get("sfx", "none")
            broll_id = body.get("broll_id", "")
            bg_mode = body.get("bg_mode", "auto")

            if not script_text:
                self.send_json({"success": False, "error": "O roteiro está em branco."}, status=400)
                return

            broll_path = resolve_broll_id(broll_id) if broll_id else None

            try:
                craft = CraftBridge(cfg)
                motion = MotionEngine(cfg, craft, image_service=IMAGES)
                res = motion.render_motion_video(
                    text=script_text,
                    title=title,
                    broll_path=broll_path,
                    format_type=fmt,
                    voice=voice,
                    subtitle_style=subtitle_style,
                    bgm=bgm,
                    motion=motion_type,
                    sfx=sfx,
                    bg_mode=bg_mode,
                )
                self.send_json(res)
            except Exception as e:
                self.send_json({"success": False, "error": str(e)}, status=500)

        elif path == "/api/ai/text2photo":
            prompt = body.get("prompt", "")
            aspect = body.get("aspect", "1:1")
            seed = body.get("seed")
            self.send_json(IMAGES.submit(prompt=prompt, aspect=aspect, seed=seed))

        elif path == "/api/open-output-folder":
            cfg = load_config()
            out_dir = cfg.get("output_dir", os.path.join(BASE_DIR, "output"))
            os.makedirs(out_dir, exist_ok=True)
            if sys.platform == "win32":
                subprocess.Popen(["explorer", os.path.normpath(out_dir)])
            self.send_json({"success": True, "path": out_dir})

        elif path == "/api/artcraft/export-psd":
            cfg = load_config()
            image_data = body.get("image", "")
            if not image_data:
                self.send_json({"success": False, "error": "Imagem vazia"}, status=400)
                return

            if "," in image_data:
                image_data = image_data.split(",", 1)[1]
            temp_dir = cfg.get("temp_dir", os.path.join(BASE_DIR, "temp"))
            os.makedirs(temp_dir, exist_ok=True)
            temp_id = uuid.uuid4().hex[:8]
            temp_png = os.path.join(temp_dir, f"export_{temp_id}.png")
            temp_psd = os.path.join(temp_dir, f"export_{temp_id}.psd")

            try:
                with open(temp_png, "wb") as f:
                    f.write(base64.b64decode(image_data))
                craft = CraftBridge(cfg)
                res = craft.convert_to_psd(temp_png, temp_psd)
                if res.get("success") and os.path.exists(temp_psd):
                    with open(temp_psd, "rb") as pf:
                        psd_bytes = pf.read()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/x-photoshop")
                    self.send_header("Content-Disposition", f'attachment; filename="montanha_creative_{temp_id}.psd"')
                    self.send_header("Content-Length", str(len(psd_bytes)))
                    self.end_headers()
                    self.wfile.write(psd_bytes)
                else:
                    self.send_json({"success": False, "error": res.get("error", "PhotoCraft CLI não instalado")}, status=400)
            except Exception as e:
                self.send_json({"success": False, "error": str(e)}, status=500)
            finally:
                for p in (temp_png, temp_psd):
                    if os.path.exists(p):
                        try:
                            os.remove(p)
                        except Exception:
                            pass
        else:
            self.send_error(404, "Unknown API route")

    def send_json(self, data, status=200):
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        server_port = self.server.server_address[1]
        self.send_header("Access-Control-Allow-Origin", f"http://127.0.0.1:{server_port}")
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode("utf-8"))


def run_server(port=8780):
    server = ThreadingHTTPServer(("127.0.0.1", port), SuiteHandler)
    print(f"Montanha Creative Server ativo em http://127.0.0.1:{port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    p = 8780
    if len(sys.argv) > 1:
        try:
            p = int(sys.argv[1])
        except ValueError:
            pass
    run_server(p)
