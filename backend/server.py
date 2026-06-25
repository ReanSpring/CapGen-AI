import os
import shutil
import ssl
import subprocess
import tempfile
import torch
import whisper
from fastapi import FastAPI, UploadFile, File, Form, HTTPException

# Bypass SSL verification when downloading Whisper models locally
ssl._create_default_https_context = ssl._create_unverified_context
os.environ["PYTHONHTTPSVERIFY"] = "0"
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

app = FastAPI(title="Local Caption Generator API")

# Enable CORS for frontend development server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global Whisper model cache to avoid reloading models unnecessarily
MODEL_CACHE = {}

def get_whisper_model(model_name: str):
    """Loads and caches the Whisper model, using Apple Silicon (MPS) if available."""
    if model_name not in MODEL_CACHE:
        # Determine best device: MPS for Apple Silicon GPU, fallback to CPU
        device = "cpu"
        try:
            if torch.backends.mps.is_available():
                device = "mps"
                print(f"Apple Silicon GPU (MPS) detected. Loading model '{model_name}' on MPS.")
            else:
                print(f"MPS not available. Loading model '{model_name}' on CPU.")
        except Exception as e:
            print(f"Error checking for MPS: {e}. Falling back to CPU.")
        
        # Load the model
        MODEL_CACHE[model_name] = whisper.load_model(model_name, device=device)
    return MODEL_CACHE[model_name]

def extract_audio_ffmpeg(input_path: str, output_path: str):
    """Extracts audio from a video/audio file and converts it to 16kHz WAV mono."""
    # FFmpeg command: convert to 16kHz, mono, WAV format
    command = [
        "ffmpeg", "-y",
        "-i", input_path,
        "-vn",                   # Disable video
        "-acodec", "pcm_s16le",  # PCM 16-bit little-endian
        "-ar", "16000",          # 16000 Hz sample rate
        "-ac", "1",              # Mono audio channel
        output_path
    ]
    try:
        result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        return True
    except subprocess.CalledProcessError as e:
        stderr_msg = e.stderr.decode("utf-8", errors="ignore")
        print(f"FFmpeg error: {stderr_msg}")
        raise HTTPException(
            status_code=500, 
            detail=f"FFmpeg failed to process the media file. Error: {stderr_msg[:200]}"
        )

@app.post("/api/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    model_name: str = Form("base"),
    language: str = Form("auto")
):
    """
    Receives an audio/video file, extracts the audio,
    runs Whisper transcription, and returns timestamped segments.
    """
    # Verify file is provided
    if not file:
        raise HTTPException(status_code=400, detail="No file uploaded")
    
    print(f"Received transcription request for {file.filename}")
    print(f"Settings: Model={model_name}, Language={language}")
    
    # Save the uploaded file to a temporary file
    suffix = os.path.splitext(file.filename)[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temp_input:
        shutil.copyfileobj(file.file, temp_input)
        temp_input_path = temp_input.name

    temp_audio_path = temp_input_path + ".wav"
    
    try:
        # Extract audio using FFmpeg
        print("Extracting audio with FFmpeg...")
        extract_audio_ffmpeg(temp_input_path, temp_audio_path)
        
        # Load whisper model
        print(f"Loading Whisper model '{model_name}'...")
        model = get_whisper_model(model_name)
        
        # Transcribe options
        options = {}
        if language and language != "auto":
            options["language"] = language
            
        print("Running transcription...")
        # Run Whisper on the audio file
        result = model.transcribe(temp_audio_path, **options)
        
        # Structure the response
        formatted_segments = []
        for segment in result.get("segments", []):
            formatted_segments.append({
                "id": segment.get("id"),
                "start": segment.get("start"),
                "end": segment.get("end"),
                "text": segment.get("text", "").strip()
            })
            
        response_data = {
            "text": result.get("text", ""),
            "language": result.get("language", ""),
            "segments": formatted_segments
        }
        
        print("Transcription complete!")
        return response_data

    except Exception as e:
        print(f"Transcription failed: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")
        
    finally:
        # Cleanup temporary files
        if os.path.exists(temp_input_path):
            os.remove(temp_input_path)
        if os.path.exists(temp_audio_path):
            os.remove(temp_audio_path)

# Serve the static files from the React frontend build
frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "../frontend/dist"))

@app.get("/")
async def serve_index():
    index_path = os.path.join(frontend_dist, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"message": "Local Caption Generator API is running. Build the frontend to see the UI."}

# Mount static files if frontend build exists
if os.path.exists(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    # Start on localhost:8000
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=True)
