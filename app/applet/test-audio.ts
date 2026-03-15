import { GoogleGenAI, Modality } from "@google/genai";

async function test() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: 'Hello' }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });
  const part = response.candidates[0].content.parts[0];
  console.log("mimeType:", part.inlineData.mimeType);
  console.log("data length:", part.inlineData.data.length);
}
test();
