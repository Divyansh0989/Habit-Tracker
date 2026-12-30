# The Burden

## Optional audio analysis

Add your audio files to `public/music/`. The player expects `track-1.mp3`
through `track-5.mp3`. In a Python virtual environment, run

```sh
python -m pip install -r scripts/requirements-audio.txt
python scripts/analyze_audio.py
```

This writes `public/music/audio-analysis.json` with tempo, beat times and
normalized energy. Rebuild the site after generating or updating it for
production. Without analysis, playback and the existing ambient effects
continue normally. Some audio formats may require an audio decoder such as
FFmpeg on your system.

## Optional Blender connection

To register the Blender MCP server with Codex, install `uv` and run

```sh
codex mcp add blender -- uvx mcp-for-blender
```

Connect the matching Blender add-on in Blender before using the server.
