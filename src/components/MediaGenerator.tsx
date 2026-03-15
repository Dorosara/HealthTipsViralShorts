import { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import { Loader2, Play, Pause, Video, Music, AlertCircle } from 'lucide-react';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

// Helper to convert raw PCM to WAV
const encodeWAV = (samples: Int16Array, sampleRate: number = 24000) => {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (view: DataView, offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    view.setInt16(offset, samples[i], true);
  }

  return buffer;
};

interface MediaGeneratorProps {
  script: any;
  apiKey: string;
}

export default function MediaGenerator({ script, apiKey }: MediaGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string>('');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const [isCombining, setIsCombining] = useState(false);
  const [combinedUrl, setCombinedUrl] = useState<string | null>(null);

  const handleCombine = async () => {
    if (!videoUrl || !audioUrl) return;
    setIsCombining(true);
    setError(null);
    try {
      // Fetch both blobs
      const [videoRes, audioRes] = await Promise.all([
        fetch(videoUrl),
        fetch(audioUrl)
      ]);
      const videoBlob = await videoRes.blob();
      const audioBlob = await audioRes.blob();

      const formData = new FormData();
      formData.append('video', videoBlob, 'video.mp4');
      formData.append('audio', audioBlob, 'audio.wav');
      
      const fullScriptText = `
        ${script.hook || ''}
        ${script.body || ''}
        ${script.callToAction || ''}
      `.trim().replace(/\n+/g, ' ');
      formData.append('scriptText', fullScriptText);

      const response = await fetch('/api/combine', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Failed to combine media');
      }

      const combinedBlob = await response.blob();
      const url = URL.createObjectURL(combinedBlob);
      setCombinedUrl(url);

      // Auto download
      const a = document.createElement('a');
      a.href = url;
      a.download = 'youtube-shorts-package.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

    } catch (err: any) {
      console.error("Combine error:", err);
      setError(err.message || "Failed to combine media.");
    } finally {
      setIsCombining(false);
    }
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    setVideoUrl(null);
    setAudioUrl(null);
    
    try {
      // Check for paid API key required by Veo
      if (window.aistudio && typeof window.aistudio.hasSelectedApiKey === 'function') {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        if (!hasKey) {
          setIsGenerating(false);
          await window.aistudio.openSelectKey();
          // We assume they selected it, but we should let them click generate again to be safe
          // or we can proceed. The instructions say: "you MUST assume the key selection was successful after triggering openSelectKey() and proceed to the app."
        }
      }

      // Re-initialize AI client to pick up the newly selected key from process.env.API_KEY
      // The instructions say: "Create a new GoogleGenAI instance right before making an API call to ensure it always uses the most up-to-date API key from the dialog."
      let currentApiKey = apiKey;
      try {
        // @ts-ignore
        if (process.env.API_KEY) {
          // @ts-ignore
          currentApiKey = process.env.API_KEY;
        }
      } catch (e) {
        // Ignore ReferenceError if process is not defined
      }
      const ai = new GoogleGenAI({ apiKey: currentApiKey });
      
      // 1. Generate Audio
      setProgress('Generating voiceover...');
      let fullScriptText = `
        ${script.voiceover?.hook || ''}
        ${script.voiceover?.problem || ''}
        ${script.voiceover?.interestingInfo || ''}
        ${script.voiceover?.surprisingFact || ''}
        ${script.voiceover?.callToAction || ''}
      `.trim().replace(/\n+/g, ' ');
      
      if (!fullScriptText) {
        fullScriptText = "This is a placeholder script because the generated script was empty.";
      }

      try {
        const audioResponse = await ai.models.generateContent({
          model: "gemini-2.5-flash-preview-tts",
          contents: [{ parts: [{ text: fullScriptText }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        });

        const base64Audio = audioResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          const binaryString = atob(base64Audio);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          const pcmData = new Int16Array(bytes.buffer);
          const wavBuffer = encodeWAV(pcmData, 24000);
          const audioBlob = new Blob([wavBuffer], { type: 'audio/wav' });
          setAudioUrl(URL.createObjectURL(audioBlob));
        } else {
          throw new Error("Failed to generate audio.");
        }
      } catch (err) {
        console.error("Audio generation failed:", err);
        throw err;
      }

      // 2. Generate Video
      setProgress('Generating video (this may take a few minutes)...');
      
      let videoPrompt = `A Pixar-style animated character of a ${script.character || 'character'}. ${script.scenes?.[0]?.description || ''}`.replace(/\n+/g, ' ').trim();
      if (!videoPrompt) {
        videoPrompt = "A Pixar-style animated character.";
      }
      if (videoPrompt.length > 500) {
        videoPrompt = videoPrompt.substring(0, 500);
      }
      
      try {
        let operation = await ai.models.generateVideos({
          model: 'veo-3.1-fast-generate-preview',
          prompt: videoPrompt,
          config: {
            numberOfVideos: 1,
            resolution: '720p',
            aspectRatio: '9:16'
          }
        });

        while (!operation.done) {
          await new Promise(resolve => setTimeout(resolve, 10000));
          operation = await ai.operations.getVideosOperation({operation: operation});
        }

        const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
        if (downloadLink) {
          const videoResponse = await fetch(downloadLink, {
            method: 'GET',
            headers: {
              'x-goog-api-key': currentApiKey,
            },
          });
          
          if (!videoResponse.ok) {
             throw new Error("Failed to fetch generated video.");
          }
          
          const videoArrayBuffer = await videoResponse.arrayBuffer();
          const videoBlob = new Blob([videoArrayBuffer], { type: 'video/mp4' });
          setVideoUrl(URL.createObjectURL(videoBlob));
        } else {
          throw new Error("Failed to generate video.");
        }
      } catch (err) {
        console.error("Video generation failed:", err);
        throw err;
      }

      setProgress('');
    } catch (err: any) {
      console.error("Media generation error:", err);
      setError(err.message || "Failed to generate media. Please try again.");
      setProgress('');
    } finally {
      setIsGenerating(false);
    }
  };

  const togglePlay = () => {
    if (videoRef.current && audioRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        audioRef.current.pause();
      } else {
        videoRef.current.play();
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    const audio = audioRef.current;
    
    if (video && audio) {
      const handleEnded = () => setIsPlaying(false);
      audio.addEventListener('ended', handleEnded);
      return () => audio.removeEventListener('ended', handleEnded);
    }
  }, [videoUrl, audioUrl]);

  return (
    <div className="mt-6 p-6 bg-slate-50 rounded-2xl border border-slate-200">
      <h4 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
        <Video className="w-5 h-5 text-indigo-500" />
        Media Generation
      </h4>
      
      {!videoUrl && !audioUrl && !isGenerating && (
        <button
          onClick={handleGenerate}
          className="w-full bg-indigo-600 text-white px-6 py-3 rounded-xl font-medium hover:bg-indigo-700 transition-all shadow-sm flex items-center justify-center gap-2"
        >
          <Play className="w-5 h-5" />
          Generate Video & Voiceover
        </button>
      )}

      {isGenerating && (
        <div className="flex flex-col items-center justify-center p-8 bg-white rounded-xl border border-slate-200">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mb-4" />
          <p className="text-slate-700 font-medium">{progress}</p>
          <p className="text-sm text-slate-500 mt-2 text-center">
            Video generation usually takes 1-3 minutes.<br/>Please don't close this page.
          </p>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-xl flex items-start gap-3 mt-4">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {(videoUrl || audioUrl) && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-6">
            {videoUrl && (
              <div className="flex-1 max-w-sm mx-auto relative rounded-2xl overflow-hidden bg-black aspect-[9/16] shadow-md">
                <video 
                  ref={videoRef}
                  src={videoUrl} 
                  className="w-full h-full object-cover"
                  loop
                  muted
                  playsInline
                />
                
                {audioUrl && (
                  <button 
                    onClick={togglePlay}
                    className="absolute inset-0 w-full h-full flex items-center justify-center bg-black/20 hover:bg-black/40 transition-colors group"
                  >
                    <div className="w-16 h-16 bg-white/90 rounded-full flex items-center justify-center shadow-lg transform group-hover:scale-110 transition-transform">
                      {isPlaying ? (
                        <Pause className="w-8 h-8 text-slate-900" />
                      ) : (
                        <Play className="w-8 h-8 text-slate-900 ml-1" />
                      )}
                    </div>
                  </button>
                )}
              </div>
            )}
            
            <div className="flex-1 flex flex-col justify-center space-y-4">
              {audioUrl && (
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <h5 className="font-semibold text-slate-700 mb-2 flex items-center gap-2">
                    <Music className="w-4 h-4 text-indigo-500" />
                    Generated Voiceover
                  </h5>
                  <audio 
                    ref={audioRef}
                    src={audioUrl} 
                    controls 
                    className="w-full"
                    onPlay={() => {
                      if (videoRef.current && videoRef.current.paused) {
                        videoRef.current.play();
                        setIsPlaying(true);
                      }
                    }}
                    onPause={() => {
                      if (videoRef.current && !videoRef.current.paused) {
                        videoRef.current.pause();
                        setIsPlaying(false);
                      }
                    }}
                  />
                </div>
              )}
              
              <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100">
                <h5 className="font-semibold text-indigo-900 mb-3">Ready for YouTube Shorts:</h5>
                <button
                  onClick={handleCombine}
                  disabled={isCombining}
                  className="w-full bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 mb-3"
                >
                  {isCombining ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Combining & Generating Captions...
                    </>
                  ) : (
                    <>
                      <Video className="w-4 h-4" />
                      Download Video & Captions (ZIP)
                    </>
                  )}
                </button>
                
                <button
                  onClick={() => {
                    if (combinedUrl) {
                      window.open('https://studio.youtube.com/', '_blank');
                    } else {
                      setError("Please download the video & captions first before uploading to YouTube Shorts.");
                    }
                  }}
                  className="w-full bg-red-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-red-700 transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  Upload to YouTube Shorts
                </button>

                {combinedUrl && (
                  <p className="text-sm text-emerald-600 mt-3 text-center font-medium">
                    ✓ Downloaded ZIP package! Extract it to get your video and captions.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
