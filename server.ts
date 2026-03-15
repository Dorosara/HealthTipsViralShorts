import express from "express";
import { createServer as createViteServer } from "vite";
import * as path from "path";
import multer from "multer";
import * as fs from "fs";
import { execSync } from "child_process";
import ffmpeg from "fluent-ffmpeg";
import ffmpegStatic from "ffmpeg-static";
import { GoogleGenAI } from "@google/genai";
import archiver from "archiver";

ffmpeg.setFfmpegPath(ffmpegStatic as string);

const uploadDir = path.resolve('uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
const upload = multer({ dest: uploadDir });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '500mb' }));

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/combine", upload.fields([{ name: 'video' }, { name: 'audio' }]), async (req, res) => {
    try {
      const files = req.files as { [fieldname: string]: Express.Multer.File[] };
      const videoFile = files['video']?.[0];
      const audioFile = files['audio']?.[0];
      const scriptText = req.body.scriptText;

      if (!videoFile || !audioFile) {
        return res.status(400).json({ error: "Missing video or audio file" });
      }

      const videoPath = path.resolve(videoFile.path + '.mp4');
      const audioPath = path.resolve(audioFile.path + '.wav');
      fs.renameSync(videoFile.path, videoPath);
      fs.renameSync(audioFile.path, audioPath);

      const outputPath = path.resolve(path.join('uploads', `combined-${Date.now()}.mp4`));
      const srtPath = path.resolve(path.join('uploads', `captions-${Date.now()}.srt`));

      // Generate SRT using Gemini
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      // Read audio file as base64
      const audioBuffer = fs.readFileSync(audioPath);
      const base64Audio = audioBuffer.toString('base64');

      let srtContent = "";
      try {
        const srtResponse = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: [
            {
              parts: [
                {
                  inlineData: {
                    data: base64Audio,
                    mimeType: "audio/wav"
                  }
                },
                { text: `Please transcribe this audio and output a valid SRT file with accurate timestamps. The text is roughly: "${scriptText}". Only output the raw SRT format, no markdown formatting.` }
              ]
            }
          ]
        });
        srtContent = srtResponse.text || "";
        // Clean up markdown if any
        srtContent = srtContent.replace(/```srt\n/g, '').replace(/```\n?/g, '').trim();
      } catch (e) {
        console.error("Failed to generate SRT", e);
        // Fallback to a simple SRT
        srtContent = `1\n00:00:00,000 --> 00:00:10,000\n${scriptText}`;
      }

      fs.writeFileSync(srtPath, srtContent);

      // Combine using ffmpeg
      await new Promise((resolve, reject) => {
        const ffmpegCommand = ffmpeg()
          .setFfmpegPath(ffmpegStatic as string)
          .input(videoPath)
          .inputOptions(['-stream_loop -1']) // Loop the video
          .input(audioPath)
          .outputOptions([
            '-c:v libx264', // Re-encode video for subtitles
            '-c:a aac',  // Encode audio to AAC
            '-map 0:v:0',
            '-map 1:a:0',
            '-shortest', // End when the audio ends
            // Add subtitles
            `-vf subtitles=${srtPath}`
          ])
          .save(outputPath)
          .on('end', resolve)
          .on('error', (err) => {
            console.error('FFmpeg error with subtitles:', err);
            // Try without subtitles if it fails
            ffmpeg()
              .setFfmpegPath(ffmpegStatic as string)
              .input(videoPath)
              .inputOptions(['-stream_loop -1'])
              .input(audioPath)
              .outputOptions([
                '-c:v copy',
                '-c:a aac',
                '-map 0:v:0',
                '-map 1:a:0',
                '-shortest'
              ])
              .save(outputPath)
              .on('end', resolve)
              .on('error', reject);
          });
      });

      // Create a zip file containing the video and the SRT
      const zipPath = path.resolve(path.join('uploads', `package-${Date.now()}.zip`));
      const output = fs.createWriteStream(zipPath);
      const archive = archiver('zip', { zlib: { level: 9 } });

      output.on('close', () => {
        res.download(zipPath, 'youtube-shorts-package.zip', () => {
          // Cleanup
          [videoPath, audioPath, outputPath, srtPath, zipPath].forEach(p => {
            if (fs.existsSync(p)) fs.unlinkSync(p);
          });
        });
      });

      archive.on('error', (err) => {
        throw err;
      });

      archive.pipe(output);
      archive.file(outputPath, { name: 'youtube-shorts.mp4' });
      archive.file(srtPath, { name: 'captions.srt' });
      archive.finalize();

    } catch (error: any) {
      console.error("Combine error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
