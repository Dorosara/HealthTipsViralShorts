import { GoogleGenAI } from "@google/genai";
import fs from "fs";

async function test() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  
  // Generate some audio first
  const audioResponse = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: "Hello there! Welcome to this amazing video about the universe." }] }],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });
  
  const base64Audio = audioResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  
  // Now ask Gemini to generate SRT
  const srtResponse = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [
      {
        parts: [
          {
            inlineData: {
              data: base64Audio,
              mimeType: "audio/mp3" // even if it's PCM, let's see if it works, or we can use wav
            }
          },
          { text: "Please transcribe this audio and output a valid SRT file with accurate timestamps." }
        ]
      }
    ]
  });
  
  console.log(srtResponse.text);
}
test();
