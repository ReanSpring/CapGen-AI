import React, { useState, useRef, useEffect } from 'react';
import { 
  Upload, 
  Video, 
  Music, 
  Trash2, 
  Download, 
  Play, 
  Pause, 
  Plus, 
  Globe, 
  Settings, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle,
  Clock
} from 'lucide-react';

// Common languages for Whisper transcription
const LANGUAGES = [
  { code: 'auto', name: 'Auto-Detect' },
  { code: 'en', name: 'English' },
  { code: 'zh', name: 'Chinese' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'it', name: 'Italian' },
  { code: 'ru', name: 'Russian' },
  { code: 'vi', name: 'Vietnamese' }
];

const MODELS = [
  { id: 'tiny', name: 'Tiny (Fastest, ~75MB)', description: 'Best for quick transcripts, lowest RAM usage' },
  { id: 'base', name: 'Base (Balanced, ~140MB)', description: 'Recommended default for M1' },
  { id: 'small', name: 'Small (Accurate, ~460MB)', description: 'Good accuracy, moderate speed' },
  { id: 'medium', name: 'Medium (High Accuracy, ~1.5GB)', description: 'High precision, requires more RAM' }
];

export default function App() {
  // File & Config State
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState('');
  const [modelName, setModelName] = useState('base');
  const [language, setLanguage] = useState('auto');
  
  // Status State: idle | transcribing | editing
  const [status, setStatus] = useState('idle');
  const [loadingStep, setLoadingStep] = useState(0); // 0: Idle, 1: Extracting audio, 2: Loading model, 3: Transcribing
  const [errorMessage, setErrorMessage] = useState('');

  // Caption State
  const [subtitles, setSubtitles] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSubId, setActiveSubId] = useState(null);
  
  // UI Dropdowns
  const [exportOpen, setExportOpen] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);

  // Refs
  const mediaRef = useRef(null);
  const fileInputRef = useRef(null);
  const activeSubRef = useRef(null);

  // Clean up Object URL to prevent memory leaks
  useEffect(() => {
    return () => {
      if (fileUrl) URL.revokeObjectURL(fileUrl);
    };
  }, [fileUrl]);

  // Sync active subtitle highlight with player current time
  useEffect(() => {
    const activeSub = subtitles.find(sub => currentTime >= sub.start && currentTime <= sub.end);
    if (activeSub) {
      setActiveSubId(activeSub.id);
      
      // Auto-scroll to active subtitle in editor
      if (activeSubRef.current) {
        activeSubRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest'
        });
      }
    } else {
      setActiveSubId(null);
    }
  }, [currentTime, subtitles]);

  // File Handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      validateAndSetFile(droppedFile);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (selectedFile) => {
    const fileType = selectedFile.type;
    const isVideo = fileType.startsWith('video/');
    const isAudio = fileType.startsWith('audio/');
    
    if (isVideo || isAudio) {
      setFile(selectedFile);
      setFileUrl(URL.createObjectURL(selectedFile));
      setErrorMessage('');
    } else {
      setErrorMessage('Please upload a valid audio or video file (e.g. mp4, mp3, wav, mov).');
    }
  };

  const handleRemoveFile = (e) => {
    e.stopPropagation();
    setFile(null);
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFileUrl('');
  };

  // Run Transcription on Backend
  const handleStartTranscribing = async () => {
    if (!file) return;

    setStatus('transcribing');
    setLoadingStep(1); // Step 1: Extracting audio
    setErrorMessage('');

    // Simulate progress updates for step transition
    const stepInterval = setInterval(() => {
      setLoadingStep(prev => {
        if (prev === 1) return 2; // Extracting -> Loading Model
        if (prev === 2) return 3; // Loading Model -> Transcribing
        return prev;
      });
    }, 4000);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('model_name', modelName);
      formData.append('language', language);

      // Call FastAPI backend
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      clearInterval(stepInterval);

      if (!response.ok) {
        const errDetail = await response.json();
        throw new Error(errDetail.detail || 'Failed to transcribe file');
      }

      const result = await response.json();
      
      // Load resulting segments into state
      setSubtitles(result.segments || []);
      setStatus('editing');
    } catch (err) {
      clearInterval(stepInterval);
      setStatus('idle');
      setErrorMessage(err.message || 'An error occurred during transcription. Please try again.');
    }
  };

  // Editor Actions
  const handleUpdateSubText = (id, newText) => {
    setSubtitles(prev => prev.map(sub => 
      sub.id === id ? { ...sub, text: newText } : sub
    ));
  };

  const handleUpdateSubTime = (id, field, value) => {
    const numValue = parseFloat(value) || 0;
    setSubtitles(prev => prev.map(sub => {
      if (sub.id === id) {
        const updated = { ...sub, [field]: numValue };
        // Simple safety check: prevent start time exceeding end time
        if (field === 'start' && updated.start > updated.end) {
          updated.end = updated.start + 1.0;
        } else if (field === 'end' && updated.end < updated.start) {
          updated.start = Math.max(0, updated.end - 1.0);
        }
        return updated;
      }
      return sub;
    }));
  };

  const handleDeleteSub = (id) => {
    setSubtitles(prev => prev.filter(sub => sub.id !== id));
  };

  const handleAddSub = () => {
    const newId = subtitles.length > 0 ? Math.max(...subtitles.map(s => s.id)) + 1 : 0;
    
    // Position the new subtitle either at the current playback time or after the last subtitle
    let start = currentTime;
    let end = currentTime + 2.5;

    if (subtitles.length > 0) {
      const sortedSubtitles = [...subtitles].sort((a, b) => b.end - a.end);
      const lastSub = sortedSubtitles[0];
      if (lastSub.end > start) {
        start = lastSub.end + 0.1;
        end = start + 2.5;
      }
    }

    const newSub = {
      id: newId,
      start: parseFloat(start.toFixed(3)),
      end: parseFloat(end.toFixed(3)),
      text: 'New subtitle text...'
    };

    setSubtitles(prev => [...prev, newSub].sort((a, b) => a.start - b.start));
  };

  const handleSeekToSub = (startTime) => {
    if (mediaRef.current) {
      mediaRef.current.currentTime = startTime;
      mediaRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  // Subtitle Export Utility
  const formatTime = (seconds, isSRT = true) => {
    const pad = (num, size) => ('000' + num).slice(-size);
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    const separator = isSRT ? ',' : '.';
    return `${pad(hrs, 2)}:${pad(mins, 2)}:${pad(secs, 2)}${separator}${pad(ms, 3)}`;
  };

  const handleExport = (format) => {
    setExportOpen(false);
    let content = '';
    let mimeType = 'text/plain';
    let fileExtension = 'txt';

    const sortedSubs = [...subtitles].sort((a, b) => a.start - b.start);

    if (format === 'srt') {
      fileExtension = 'srt';
      mimeType = 'text/srt';
      content = sortedSubs.map((sub, index) => {
        return `${index + 1}\n${formatTime(sub.start, true)} --> ${formatTime(sub.end, true)}\n${sub.text}\n\n`;
      }).join('');
    } else if (format === 'vtt') {
      fileExtension = 'vtt';
      mimeType = 'text/vtt';
      content = 'WEBVTT\n\n' + sortedSubs.map((sub, index) => {
        return `${index + 1}\n${formatTime(sub.start, false)} --> ${formatTime(sub.end, false)}\n${sub.text}\n\n`;
      }).join('');
    } else {
      // Plain text export
      fileExtension = 'txt';
      content = sortedSubs.map(sub => sub.text).join(' ');
    }

    // Trigger download
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    
    const baseName = file ? file.name.substring(0, file.name.lastIndexOf('.')) : 'captions';
    a.download = `${baseName}.${fileExtension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Detect Media Play/Pause
  const handleMediaPlayPause = () => {
    if (mediaRef.current) {
      if (mediaRef.current.paused) {
        mediaRef.current.play().catch(() => {});
        setIsPlaying(true);
      } else {
        mediaRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  // Render Helpers
  const isVideoFile = file && file.type.startsWith('video/');

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="logo-section">
          <div className="logo-icon">
            <Sparkles size={24} />
          </div>
          <div>
            <h1 className="logo-text">CapGen AI</h1>
          </div>
          <span className="badge">Local Engine</span>
        </div>
        <div className="system-status">
          <div className="status-dot"></div>
          <span>M1 Accelerated</span>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="app-main">
        
        {/* State: Idle (Upload File) */}
        {status === 'idle' && (
          <div className="upload-container glass-panel">
            <div className="upload-header">
              <h1>Generate Captions Automatically</h1>
              <p>Upload your video or audio file to transcribe with local AI.</p>
            </div>

            {errorMessage && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid var(--accent-danger)',
                color: '#fca5a5',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                fontSize: '0.9rem'
              }}>
                <AlertCircle size={18} />
                <span>{errorMessage}</span>
              </div>
            )}

            <div 
              className={`dropzone ${isDragActive ? 'active' : ''}`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current.click()}
            >
              <input 
                type="file" 
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={handleFileChange}
                accept="video/*,audio/*"
              />
              
              {!file ? (
                <>
                  <div className="dropzone-icon">
                    <Upload size={48} />
                  </div>
                  <div>
                    <p style={{ fontWeight: 600, fontSize: '1.05rem', marginBottom: '0.25rem' }}>
                      Drag & Drop your media file
                    </p>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      Supports MP4, MOV, MP3, WAV, M4A up to 500MB
                    </p>
                  </div>
                  <button className="btn-secondary" style={{ pointerEvents: 'none', marginTop: '0.5rem' }}>
                    Browse Files
                  </button>
                </>
              ) : (
                <div className="selected-file-info" onClick={(e) => e.stopPropagation()}>
                  {isVideoFile ? <Video size={24} style={{ color: 'var(--accent-color)' }} /> : <Music size={24} style={{ color: 'var(--accent-color)' }} />}
                  <div className="file-details">
                    <p className="file-name">{file.name}</p>
                    <p className="file-size">{(file.size / (1024 * 1024)).toFixed(1)} MB</p>
                  </div>
                  <button className="remove-file" onClick={handleRemoveFile}>
                    <Trash2 size={18} />
                  </button>
                </div>
              )}
            </div>

            <div className="settings-grid">
              <div className="form-group">
                <label>Whisper AI Model</label>
                <select 
                  className="select-control"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                >
                  {MODELS.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Audio Language</label>
                <select 
                  className="select-control"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  {LANGUAGES.map(lang => (
                    <option key={lang.code} value={lang.code}>{lang.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <button 
              className="btn-primary" 
              onClick={handleStartTranscribing}
              disabled={!file}
              style={{ marginTop: '0.5rem' }}
            >
              <Sparkles size={18} />
              Generate Subtitles
            </button>
          </div>
        )}

        {/* State: Transcribing (Loading) */}
        {status === 'transcribing' && (
          <div className="glass-panel" style={{ maxWidth: '500px', width: '100%', margin: '4rem auto' }}>
            <div className="loading-container">
              <div className="spinner-outer">
                <div className="spinner-ring"></div>
                <div className="spinner-ring-inner"></div>
              </div>
              <div className="loading-text">Generating Captions...</div>
              <div className="loading-subtext">
                Your file is being processed entirely locally on your machine. This may take 1-3 minutes depending on your file size.
              </div>

              <div className="loading-steps">
                <div className={`step-item ${loadingStep >= 1 ? 'active' : ''} ${loadingStep > 1 ? 'completed' : ''}`}>
                  <div className="step-dot"></div>
                  <span>Extracting audio track from media</span>
                  {loadingStep > 1 && <CheckCircle2 size={14} style={{ color: 'var(--accent-success)', marginLeft: 'auto' }} />}
                </div>
                <div className={`step-item ${loadingStep >= 2 ? 'active' : ''} ${loadingStep > 2 ? 'completed' : ''}`}>
                  <div className="step-dot"></div>
                  <span>Loading Whisper AI weights into M1 GPU</span>
                  {loadingStep > 2 && <CheckCircle2 size={14} style={{ color: 'var(--accent-success)', marginLeft: 'auto' }} />}
                </div>
                <div className={`step-item ${loadingStep >= 3 ? 'active' : ''}`}>
                  <div className="step-dot"></div>
                  <span>Running local neural network transcription</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* State: Editing Workspace */}
        {status === 'editing' && (
          <div className="workspace-container">
            
            {/* Left Column: Media Player */}
            <div className="player-column">
              <div className="media-card">
                {isVideoFile ? (
                  <video 
                    ref={mediaRef}
                    className="video-element"
                    src={fileUrl}
                    controls
                    onTimeUpdate={() => setCurrentTime(mediaRef.current.currentTime)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                  />
                ) : (
                  <div className="audio-element-wrapper">
                    <div className={`audio-visualizer-fallback ${isPlaying ? 'playing' : ''}`}>
                      <Music size={48} />
                    </div>
                    <audio 
                      ref={mediaRef}
                      className="audio-control-element"
                      src={fileUrl}
                      controls
                      onTimeUpdate={() => setCurrentTime(mediaRef.current.currentTime)}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                    />
                  </div>
                )}

                {/* Subtitle overlay on top of player */}
                {activeSubId !== null && (
                  <div className="active-subtitle-overlay">
                    <span className="active-subtitle-text">
                      {subtitles.find(s => s.id === activeSubId)?.text}
                    </span>
                  </div>
                )}
              </div>

              {/* Metadata Details */}
              <div className="glass-panel meta-info-card">
                <div className="meta-grid">
                  <div className="meta-item">
                    <span className="meta-label">Source File</span>
                    <span className="meta-val" style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {file?.name}
                    </span>
                  </div>
                  <div className="meta-item">
                    <span className="meta-label">Engine Model</span>
                    <span className="meta-val" style={{ textTransform: 'capitalize' }}>
                      Whisper {modelName}
                    </span>
                  </div>
                  <div className="meta-item">
                    <span className="meta-label">Total Captions</span>
                    <span className="meta-val">{subtitles.length} blocks</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Subtitle timeline & editor */}
            <div className="timeline-column glass-panel">
              <div className="timeline-header">
                <div className="timeline-title">
                  <Clock size={18} style={{ color: 'var(--accent-color)' }} />
                  <span>Timeline Editor</span>
                </div>
                
                <div className="timeline-actions">
                  <button className="btn-secondary" onClick={handleAddSub}>
                    <Plus size={16} />
                    Add Caption
                  </button>

                  <div className="export-dropdown-wrapper">
                    <button className="btn-accent" onClick={() => setExportOpen(!exportOpen)}>
                      <Download size={16} />
                      Export Subtitles
                    </button>
                    {exportOpen && (
                      <div className="export-menu">
                        <button className="export-item" onClick={() => handleExport('srt')}>
                          SubRip (.srt)
                        </button>
                        <button className="export-item" onClick={() => handleExport('vtt')}>
                          WebVTT (.vtt)
                        </button>
                        <button className="export-item" onClick={() => handleExport('txt')}>
                          Plain Text (.txt)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Subtitle blocks */}
              <div className="subtitle-list">
                {subtitles.length === 0 ? (
                  <div className="empty-subtitles">
                    <AlertCircle size={32} />
                    <p>No subtitle segments in timeline. Click "Add Caption" to start.</p>
                  </div>
                ) : (
                  subtitles.map((sub, index) => (
                    <div 
                      key={sub.id} 
                      ref={sub.id === activeSubId ? activeSubRef : null}
                      className={`subtitle-block ${sub.id === activeSubId ? 'active' : ''}`}
                      onClick={() => handleSeekToSub(sub.start)}
                    >
                      <div className="block-header">
                        <span className="block-index">#{index + 1}</span>
                        
                        <div className="block-time" onClick={(e) => e.stopPropagation()}>
                          <div className="time-input-group">
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Start:</span>
                            <input 
                              type="number" 
                              className="time-field"
                              step="0.05"
                              min="0"
                              value={sub.start} 
                              onChange={(e) => handleUpdateSubTime(sub.id, 'start', e.target.value)}
                            />
                          </div>
                          <span style={{ color: 'var(--text-muted)' }}>→</span>
                          <div className="time-input-group">
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>End:</span>
                            <input 
                              type="number" 
                              className="time-field"
                              step="0.05"
                              min="0"
                              value={sub.end} 
                              onChange={(e) => handleUpdateSubTime(sub.id, 'end', e.target.value)}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="block-body" onClick={(e) => e.stopPropagation()}>
                        <textarea 
                          className="text-editor"
                          value={sub.text}
                          onChange={(e) => handleUpdateSubText(sub.id, e.target.value)}
                          placeholder="Type caption text here..."
                        />
                        <div className="subtitle-actions">
                          <button 
                            className="btn-delete-block" 
                            title="Delete Segment"
                            onClick={() => handleDeleteSub(sub.id)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        )}

      </main>
    </div>
  );
}
