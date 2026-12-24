import os
import re
import time
import subprocess
from pathlib import Path

FORMAT_DIMENSIONS = {
    "9:16": (1080, 1920),
    "4:5": (1080, 1350),
    "1:1": (1080, 1080),
    "16:9": (1920, 1080),
    "21:9": (2560, 1080),
}

VALID_VOICES = {
    "pt-BR-AntonioNeural",
    "pt-BR-FranciscaNeural",
    "pt-BR-ThalitaMultilingualNeural",
}


def clean_voice_name(raw_voice: str, fallback: str = "pt-BR-AntonioNeural") -> str:
    if not raw_voice:
        return fallback
    token = raw_voice.strip().split()[0]
    return token if token in VALID_VOICES else fallback


def safe_slug(title: str) -> str:
    s = re.sub(r"[^A-Za-z0-9_-]+", "_", (title or "video").strip()).strip("_")
    return (s[:48] or "video").lower()


class MotionEngine:
    def __init__(self, config, craft_bridge, image_service=None):
        self.config = config
        self.craft = craft_bridge
        self.images = image_service
        base_dir = Path(__file__).resolve().parent.parent
        self.output_dir = config.get("output_dir") or str(base_dir / "output")
        self.temp_dir = config.get("temp_dir") or str(base_dir / "temp")
        self.frames_catalog = r"C:\Users\Administrator\Documents\Projetos\Produção de Vídeos\frames_movimentos"
        os.makedirs(self.output_dir, exist_ok=True)
        os.makedirs(self.temp_dir, exist_ok=True)

    def find_exercise_asset(self, text: str):
        if not os.path.exists(self.frames_catalog):
            return None
        keywords = [
            "terra", "deadlift", "agachamento", "squat", "supino", "bench",
            "stiff", "remada", "barra fixa", "desenvolvimento", "leg press",
            "elevacao lateral", "rosca", "triceps", "abdominal",
            "kettlebell", "panturrilha", "afundo", "biceps", "crucifixo",
        ]
        text_lower = (text or "").lower()
        matched_kw = next((kw for kw in keywords if kw in text_lower), None)
        if not matched_kw:
            return None
        try:
            files = [f for f in os.listdir(self.frames_catalog) if f.lower().endswith((".jpg", ".png", ".webp"))]
            for f in files:
                fl = f.lower()
                if matched_kw in fl and any(p in fl for p in ("meio", "final", "inicio")):
                    return os.path.join(self.frames_catalog, f)
            for f in files:
                if matched_kw in f.lower():
                    return os.path.join(self.frames_catalog, f)
        except Exception:
            pass
        return None

    def generate_ai_background(self, theme_text: str, format_type: str = "9:16"):
        """Gera imagem temática real via ImageService (FLUX.1) na proporção do vídeo."""
        if not self.images:
            return None
        aspect = format_type if format_type in ("1:1", "4:5", "9:16", "16:9") else "16:9"
        snippet = re.sub(r"\s+", " ", (theme_text or "").strip())[:160]
        prompt = (
            f"Cinematic athletic gym scene illustrating: {snippet}, "
            "dramatic side rim lighting, dark background, photorealistic, high contrast, no text"
        )
        job = self.images.submit(prompt=prompt, aspect=aspect)
        job_id = job.get("job_id")
        if not job_id:
            return None
        t0 = time.time()
        while time.time() - t0 < 35:
            st = self.images.get(job_id)
            if st.get("status") == "done" and st.get("image_id"):
                return self.images.image_path(st["image_id"])
            if st.get("status") == "error":
                return None
            time.sleep(0.5)
        return None

    def generate_speech(self, text: str, voice: str = None):
        voice = clean_voice_name(voice, self.config.get("default_voice", "pt-BR-AntonioNeural"))
        ts = f"{int(time.time() * 1000)}"
        audio_file = os.path.join(self.temp_dir, f"tts_{ts}.mp3")
        sub_file = os.path.join(self.temp_dir, f"sub_{ts}.srt")

        cmd = [
            "edge-tts",
            "--voice", voice,
            "--text", text.strip(),
            "--write-media", audio_file,
            "--write-subtitles", sub_file,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=45)
        if res.returncode != 0 or not os.path.exists(audio_file):
            raise RuntimeError(f"Erro ao gerar locução com edge-tts: {res.stderr}")

        mastered_wav = os.path.join(self.temp_dir, f"tts_master_{ts}.wav")
        norm_res = self.craft.normalize_audio(audio_file, mastered_wav)
        final_audio = mastered_wav if norm_res.get("success") and os.path.exists(mastered_wav) else audio_file
        return final_audio, sub_file

    def get_audio_duration(self, audio_file: str) -> float:
        try:
            cmd = [
                "ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", audio_file,
            ]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
            return max(1.5, float(res.stdout.strip()))
        except Exception:
            return 8.0

    def mix_audio_track(self, voice_audio: str, duration: float, bgm: str = "none", sfx: str = "none") -> str:
        """Mixa a locução neural com BGM sintética offline e Earshot SFX selecionados."""
        bgm = (bgm or "none").lower()
        sfx = (sfx or "none").lower()
        if bgm in ("none", "sem", "") and sfx in ("none", "sem", ""):
            return voice_audio

        ts = f"{int(time.time() * 1000)}"
        mixed_out = os.path.join(self.temp_dir, f"mixed_{ts}.m4a")
        inputs = ["-i", voice_audio]
        filter_parts = ["[0:a]aresample=48000,volume=1.05[voice]"]
        mix_labels = ["[voice]"]
        idx = 1

        # 1. BGM sintetizada via lavfi (100% offline, zero copyright, resposta grave limpa)
        if bgm == "dark_trap":
            expr = (
                "0.14*sin(2*PI*55*t)*exp(-2.8*mod(t,0.75))"
                "+0.06*sin(2*PI*110*t)*exp(-3.5*mod(t+0.375,0.75))"
                "+0.04*sin(2*PI*82.4*t)"
            )
            inputs += ["-f", "lavfi", "-t", f"{duration:.2f}", "-i", f"aevalsrc='{expr}':s=48000:c=stereo"]
            filter_parts.append(f"[{idx}:a]lowpass=f=240,afade=t=out:st={max(0.5, duration - 1.2):.2f}:d=1.1[bgm]")
            mix_labels.append("[bgm]")
            idx += 1
        elif bgm == "workout_drive":
            expr = (
                "0.16*sin(2*PI*65*t)*exp(-5.0*mod(t,0.468))"
                "+0.08*sin(2*PI*130*t)*exp(-6.0*mod(t+0.234,0.468))"
                "+0.05*sin(2*PI*98*t)"
            )
            inputs += ["-f", "lavfi", "-t", f"{duration:.2f}", "-i", f"aevalsrc='{expr}':s=48000:c=stereo"]
            filter_parts.append(f"[{idx}:a]lowpass=f=360,afade=t=out:st={max(0.5, duration - 1.2):.2f}:d=1.1[bgm]")
            mix_labels.append("[bgm]")
            idx += 1

        # 2. Earshot SFX no impacto inicial
        sfx_expr = None
        sfx_dur = 0.5
        if sfx == "drop":
            sfx_dur = 0.55
            sfx_expr = "0.45*sin(2*PI*(115*exp(-3.2*t)+34)*t)*exp(-4.5*t)"
        elif sfx == "whoosh":
            sfx_dur = 0.42
            sfx_expr = "0.30*sin(2*PI*(180+420*sin(PI*t/0.42))*t)*sin(PI*t/0.42)"
        elif sfx == "beep":
            sfx_dur = 0.25
            sfx_expr = "0.32*sin(2*PI*880*t)*exp(-8*t)"
        elif sfx == "heartbeat":
            sfx_dur = 0.55
            sfx_expr = "0.42*sin(2*PI*58*t)*(exp(-18*t)+0.85*gt(t,0.22)*exp(-18*(t-0.22)))"

        if sfx_expr:
            inputs += ["-f", "lavfi", "-t", f"{sfx_dur:.2f}", "-i", f"aevalsrc='{sfx_expr}':s=48000:c=stereo"]
            filter_parts.append(f"[{idx}:a]apad=whole_dur={duration:.2f}[sfx]")
            mix_labels.append("[sfx]")
            idx += 1

        n_inputs = len(mix_labels)
        filter_parts.append(f"{''.join(mix_labels)}amix=inputs={n_inputs}:duration=first:dropout_transition=0,alimiter=limit=0.95[aout]")
        cmd = [
            "ffmpeg", "-y",
            *inputs,
            "-filter_complex", ";".join(filter_parts),
            "-map", "[aout]",
            "-c:a", "aac", "-b:a", "192k",
            mixed_out,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        if res.returncode == 0 and os.path.exists(mixed_out):
            return mixed_out
        return voice_audio

    def generate_audio_preview(self, text: str, voice: str = None, bgm: str = "none", sfx: str = "none") -> dict:
        """Gera prévia real em MP3 com Voz Neural + BGM + SFX para audição imediata no Vídeo Studio."""
        voice_audio, _ = self.generate_speech(text, voice)
        dur = self.get_audio_duration(voice_audio)
        mixed = self.mix_audio_track(voice_audio, dur, bgm=bgm, sfx=sfx)

        preview_name = f"preview_audio_{int(time.time() * 1000)}.mp3"
        preview_out = os.path.join(self.output_dir, preview_name)
        cmd = ["ffmpeg", "-y", "-i", mixed, "-c:a", "libmp3lame", "-b:a", "192k", preview_out]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
        if res.returncode != 0 or not os.path.exists(preview_out):
            raise RuntimeError("Falha ao exportar MP3 de prévia")
        return {
            "success": True,
            "filename": preview_name,
            "url": f"/download?file={preview_name}",
            "duration": round(dur, 2),
        }

    @staticmethod
    def _parse_time_sec(t_str: str) -> float:
        t_str = t_str.strip().replace(",", ".")
        parts = t_str.split(":")
        if len(parts) == 2:
            h, m, s = 0, int(parts[0]), float(parts[1])
        else:
            h, m, s = int(parts[0]), int(parts[1]), float(parts[2])
        return h * 3600.0 + m * 60.0 + s

    @staticmethod
    def _sec_to_ass(sec: float) -> str:
        sec = max(0.0, sec)
        h = int(sec // 3600)
        m = int((sec % 3600) // 60)
        s = int(sec % 60)
        cs = int(round((sec - int(sec)) * 100))
        if cs >= 100:
            cs = 99
        return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

    def build_ass_overlays(
        self,
        sub_path: str,
        ass_path: str,
        width: int,
        height: int,
        duration: float,
        subtitle_style: str = "hormozi_gold",
        motion: str = "none",
        title: str = "Montanha Video",
    ):
        """Gera legendas sincronizadas (chunked 4-5 palavras) + HUD MotionMaxxing em Layer 1."""
        is_vertical = height >= width
        font_size = int(round(height * (0.040 if is_vertical else 0.058)))
        hud_size = int(round(height * (0.022 if is_vertical else 0.036)))
        margin_v = int(round(height * (0.18 if is_vertical else 0.10)))
        hud_margin_top = int(round(height * 0.05))

        subtitle_style = (subtitle_style or "hormozi_gold").lower()
        if subtitle_style == "viral_box":
            # Tarja preta opaca BorderStyle=3
            sub_style_line = (
                f"Style: SubMain,Arial Black,{font_size},&H00FFFFFF,&H0000D0FF,&H00000000,&HC8000000,"
                f"-1,0,0,0,100,100,1,0,3,14,0,2,60,60,{margin_v},1"
            )
            hi_tag = r"{\c&H0024BFFF&}"
        elif subtitle_style == "minimal_white":
            sub_style_line = (
                f"Style: SubMain,Segoe UI,{int(font_size * 0.88)},&H00FFFFFF,&H00FFFFFF,&H00101010,&H64000000,"
                f"-1,0,0,0,100,100,0.5,0,1,2.5,1,2,70,70,{margin_v},1"
            )
            hi_tag = ""
        else:
            # Hormozi Gold (padrão)
            sub_style_line = (
                f"Style: SubMain,Impact,{font_size},&H00FFFFFF,&H0000D0FF,&H00000000,&H80000000,"
                f"-1,0,0,0,100,100,1.5,0,1,5,2.5,2,60,60,{margin_v},1"
            )
            hi_tag = r"{\c&H000BD0FF&}"

        hud_style_line = (
            f"Style: HudTop,Consolas,{hud_size},&H0024BFFF,&H00FFFFFF,&H181210,&HD014100E,"
            f"-1,0,0,0,100,100,1,0,3,10,0,8,40,40,{hud_margin_top},1"
        )

        header = f"""[Script Info]
Title: {title}
ScriptType: v4.00+
Collisions: Normal
PlayDepth: 0
PlayResX: {width}
PlayResY: {height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
{sub_style_line}
{hud_style_line}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
        events = []

        # 1. Legendas do Roteiro (fatiadas em blocos dinâmicos de até 5 palavras)
        if os.path.exists(sub_path):
            content = Path(sub_path).read_text(encoding="utf-8", errors="replace")
            pattern = re.compile(
                r"(\d{2}:\d{2}:\d{2}[,\.]\d{2,3}|\d{2}:\d{2}[,\.]\d{2,3})\s*-->\s*"
                r"(\d{2}:\d{2}:\d{2}[,\.]\d{2,3}|\d{2}:\d{2}[,\.]\d{2,3})\s*\r?\n(.*?)(?=\r?\n\r?\n|\Z)",
                re.DOTALL,
            )
            for start_s, end_s, raw_txt in pattern.findall(content):
                lines = [ln.strip() for ln in raw_txt.splitlines() if ln.strip() and not ln.strip().isdigit()]
                clean_text = " ".join(lines).strip()
                if not clean_text:
                    continue
                t_start = self._parse_time_sec(start_s)
                t_end = max(t_start + 0.3, self._parse_time_sec(end_s))
                words = clean_text.split()
                chunk_size = 5
                chunks = [words[i : i + chunk_size] for i in range(0, len(words), chunk_size)]
                total_words = max(1, len(words))
                cur_t = t_start
                for ch in chunks:
                    frac = len(ch) / total_words
                    ch_dur = (t_end - t_start) * frac
                    ch_end = min(t_end, cur_t + max(0.25, ch_dur))
                    styled = []
                    for idx_w, w in enumerate(ch):
                        up = w.upper() if subtitle_style != "minimal_white" else w
                        if hi_tag and (len(w) >= 6 or idx_w == len(ch) - 1):
                            styled.append(f"{hi_tag}{up}{{\\c&H00FFFFFF&}}")
                        else:
                            styled.append(up)
                    events.append(
                        f"Dialogue: 0,{self._sec_to_ass(cur_t)},{self._sec_to_ass(ch_end)},SubMain,,0,0,0,,{' '.join(styled)}"
                    )
                    cur_t = ch_end

        # 2. HUD MotionMaxxing em Layer 1
        motion = (motion or "none").lower()
        total_secs = max(1, int(round(duration)))
        if motion == "timer":
            for sec in range(total_secs):
                rem = max(0, 60 - sec)
                t0 = self._sec_to_ass(float(sec))
                t1 = self._sec_to_ass(min(duration, float(sec + 1)))
                events.append(f"Dialogue: 1,{t0},{t1},HudTop,,0,0,0,,METCON TIMER  00:{rem:02d}s")
        elif motion == "rpe":
            events.append(
                f"Dialogue: 1,0:00:00.00,{self._sec_to_ass(duration)},HudTop,,0,0,0,,INTENSIDADE  •  RPE 9.0 (ALTA CARGA)"
            )
        elif motion == "reps":
            events.append(
                f"Dialogue: 1,0:00:00.00,{self._sec_to_ass(duration)},HudTop,,0,0,0,,SÉRIE 3 / 4  •  8 REPETIÇÕES CONTROLADAS"
            )
        elif motion == "kinetic":
            clean_t = re.sub(r"[{}]", "", (title or "COACH MONTANHA").upper())[:42]
            events.append(
                f"Dialogue: 1,0:00:00.00,{self._sec_to_ass(duration)},HudTop,,0,0,0,,{clean_t}"
            )

        Path(ass_path).write_text(header + "\n".join(events), encoding="utf-8")

    def render_motion_video(
        self,
        text: str,
        title: str = None,
        broll_path: str = None,
        format_type: str = "9:16",
        voice: str = None,
        subtitle_style: str = "hormozi_gold",
        bgm: str = "none",
        motion: str = "none",
        sfx: str = "none",
        bg_mode: str = "auto",
    ) -> dict:
        ts = int(time.time())
        slug = safe_slug(title)
        filename = f"{slug}_{ts}.mp4"
        output_file = os.path.join(self.output_dir, filename)

        width, height = FORMAT_DIMENSIONS.get(format_type, (1080, 1920))

        # 1. Locução Neural + Subtítulos
        voice_audio, sub_file = self.generate_speech(text, voice)
        duration = self.get_audio_duration(voice_audio) + 0.6

        # 2. Mixagem BGM + Earshot SFX
        final_audio = self.mix_audio_track(voice_audio, duration, bgm=bgm, sfx=sfx)

        # 3. Legendas ASS + MotionMaxxing HUD
        ass_file = os.path.join(self.temp_dir, f"sub_{ts}.ass")
        self.build_ass_overlays(
            sub_file,
            ass_file,
            width=width,
            height=height,
            duration=duration,
            subtitle_style=subtitle_style,
            motion=motion,
            title=title or "Coach Montanha",
        )
        escaped_ass = ass_file.replace("\\", "/").replace(":", "\\:")

        # 4. Resolver Fundo B-Roll (Prioridade: B-Roll enviado pelo usuário -> Acervo local -> IA FLUX.1)
        resolved_bg = broll_path if (broll_path and os.path.isfile(broll_path)) else None
        bg_source_label = "Dark Studio"

        if resolved_bg:
            bg_source_label = f"B-Roll Personalizado ({os.path.basename(resolved_bg)})"
        else:
            local_frame = self.find_exercise_asset(text)
            if local_frame and os.path.isfile(local_frame):
                resolved_bg = local_frame
                bg_source_label = f"Acervo Local ({os.path.basename(local_frame)})"
            elif bg_mode != "dark":
                ai_img = self.generate_ai_background(text, format_type=format_type)
                if ai_img and os.path.isfile(ai_img):
                    resolved_bg = ai_img
                    bg_source_label = "Cena Gerada por IA (FLUX.1)"

        # 5. Renderização FFmpeg
        if resolved_bg and os.path.isfile(resolved_bg):
            is_img = resolved_bg.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
            if is_img:
                # Ken Burns suave escurecido levemente para leitura perfeita da legenda
                total_frames = max(60, int(duration * 30) + 30)
                filter_complex = (
                    f"[0:v]scale={width}:{height}:force_original_aspect_ratio=increase,"
                    f"crop={width}:{height},"
                    f"zoompan=z='min(zoom+0.0007,1.16)':d={total_frames}:"
                    f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={width}x{height}:fps=30,"
                    f"eq=brightness=-0.08:contrast=1.08,format=yuv420p,"
                    f"subtitles='{escaped_ass}'[v]"
                )
                cmd = [
                    "ffmpeg", "-y",
                    "-i", resolved_bg,
                    "-i", final_audio,
                    "-filter_complex", filter_complex,
                    "-map", "[v]", "-map", "1:a",
                    "-t", f"{duration:.2f}",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
                    "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart",
                    output_file,
                ]
            else:
                filter_complex = (
                    f"[0:v]scale={width}:{height}:force_original_aspect_ratio=increase,"
                    f"crop={width}:{height},setsar=1,fps=30,"
                    f"eq=brightness=-0.08:contrast=1.06,format=yuv420p,"
                    f"subtitles='{escaped_ass}'[v]"
                )
                cmd = [
                    "ffmpeg", "-y",
                    "-stream_loop", "-1", "-i", resolved_bg,
                    "-i", final_audio,
                    "-filter_complex", filter_complex,
                    "-map", "[v]", "-map", "1:a",
                    "-t", f"{duration:.2f}",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
                    "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart",
                    output_file,
                ]
        else:
            color_src = f"color=c=0x0b0d14:s={width}x{height}:r=30:d={duration:.2f}"
            cmd = [
                "ffmpeg", "-y",
                "-f", "lavfi", "-i", color_src,
                "-i", final_audio,
                "-filter_complex", f"[0:v]format=yuv420p,subtitles='{escaped_ass}'[v]",
                "-map", "[v]", "-map", "1:a",
                "-t", f"{duration:.2f}",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
                "-c:a", "aac", "-b:a", "192k",
                "-movflags", "+faststart",
                output_file,
            ]

        res = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if res.returncode != 0 or not os.path.exists(output_file):
            raise RuntimeError(f"Erro na renderização do FFmpeg: {res.stderr[-400:]}")

        return {
            "success": True,
            "output_file": output_file,
            "filename": filename,
            "url": f"/download?file={filename}",
            "duration": round(duration, 2),
            "format": format_type,
            "resolution": f"{width}x{height}",
            "background": bg_source_label,
        }

    # Alias de compatibilidade
    def generate_quick_video(self, text, title=None, voice=None, aspect_ratio="9:16", **kwargs):
        return self.render_motion_video(
            text=text, title=title, format_type=aspect_ratio, voice=voice, **kwargs
        )
