/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Sparkles, Video, Loader2, Download, FileText, Clapperboard, Music, Hash, AlertCircle, Calendar, ChevronLeft, ChevronRight, Users, Table } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';
import MediaGenerator from './components/MediaGenerator';

const FRUITS = [
  "Banana", "Apple", "Orange", "Mango", "Pineapple", "Papaya", "Grapes", "Strawberry",
  "Blueberry", "Raspberry", "Blackberry", "Cherry", "Peach", "Plum", "Pear", "Kiwi",
  "Pomegranate", "Watermelon", "Muskmelon", "Dragon Fruit", "Guava", "Lychee", "Passion Fruit",
  "Apricot", "Coconut", "Fig", "Starfruit", "Tangerine", "Cranberry", "Mulberry", "Jackfruit",
  "Custard Apple", "Sapodilla", "Indian Gooseberry (Amla)", "Avocado", "Dates", "Persimmon",
  "Longan", "Mangosteen", "Quince"
];

const VEGETABLES = [
  "Carrot", "Spinach", "Tomato", "Broccoli", "Potato", "Sweet Potato", "Cabbage", "Cauliflower",
  "Onion", "Garlic", "Beetroot", "Radish", "Turnip", "Pumpkin", "Bottle Gourd", "Ridge Gourd",
  "Bitter Gourd", "Zucchini", "Eggplant", "Bell Pepper", "Green Beans", "Peas", "Corn", "Celery",
  "Asparagus", "Artichoke", "Okra", "Leek", "Spring Onion", "Kale", "Lettuce", "Swiss Chard",
  "Drumstick", "Cucumber", "Snake Gourd", "Pointed Gourd", "Yam", "Taro", "Fenugreek Leaves", "Mint Leaves"
];

const KNOWN_ROLES: Record<string, { role: string, emoji: string }> = {
  'Banana': { role: 'Sleep expert', emoji: '🍌' },
  'Apple': { role: 'Brain coach', emoji: '🍎' },
  'Carrot': { role: 'Eye doctor', emoji: '🥕' },
  'Spinach': { role: 'Strength coach', emoji: '🥬' },
  'Tomato': { role: 'Heart protector', emoji: '🍅' },
  'Broccoli': { role: 'Immunity defender', emoji: '🥦' },
  'Blueberry': { role: 'Memory master', emoji: '🫐' },
  'Watermelon': { role: 'Hydration hero', emoji: '🍉' },
  'Garlic': { role: 'Antibiotic avenger', emoji: '🧄' },
  'Sweet Potato': { role: 'Energy engineer', emoji: '🍠' },
  'Orange': { role: 'Vitamin C champion', emoji: '🍊' },
  'Strawberry': { role: 'Skin glow expert', emoji: '🍓' },
  'Grapes': { role: 'Anti-aging expert', emoji: '🍇' },
  'Pineapple': { role: 'Digestion guru', emoji: '🍍' },
  'Avocado': { role: 'Healthy fat advocate', emoji: '🥑' },
  'Onion': { role: 'Detox specialist', emoji: '🧅' },
  'Potato': { role: 'Comfort carb coach', emoji: '🥔' },
  'Corn': { role: 'Fiber fanatic', emoji: '🌽' },
  'Cucumber': { role: 'Cooling consultant', emoji: '🥒' },
  'Eggplant': { role: 'Antioxidant ace', emoji: '🍆' },
  'Peach': { role: 'Vision protector', emoji: '🍑' },
  'Cherry': { role: 'Muscle recovery expert', emoji: '🍒' },
  'Kiwi': { role: 'Respiratory relief guide', emoji: '🥝' },
  'Mango': { role: 'Immune booster', emoji: '🥭' },
  'Coconut': { role: 'Electrolyte expert', emoji: '🥥' },
};

const getCharacterInfo = (name: string, type: 'Fruit' | 'Vegetable') => {
  const info = KNOWN_ROLES[name];
  return {
    name,
    type,
    role: info?.role || `${name} Health Expert`,
    emoji: info?.emoji || (type === 'Fruit' ? '🍎' : '🥦')
  };
};

const getDailyCharacters = (dayNumber: number) => {
  const d = dayNumber - 1;
  
  // Fruits: offset changes every 40 days to create new pairings
  const f1Idx = d % FRUITS.length;
  const fOffset = (Math.floor(d / FRUITS.length) % (FRUITS.length - 1)) + 1;
  const f2Idx = (f1Idx + fOffset) % FRUITS.length;
  
  // Vegetables: use a prime multiplier (7) to offset from fruits, creating unique 4-character combinations
  const v1Idx = (d * 7) % VEGETABLES.length;
  const vOffset = (Math.floor(d / VEGETABLES.length) % (VEGETABLES.length - 1)) + 1;
  const v2Idx = (v1Idx + vOffset) % VEGETABLES.length;

  return [
    getCharacterInfo(FRUITS[f1Idx], 'Fruit'),
    getCharacterInfo(FRUITS[f2Idx], 'Fruit'),
    getCharacterInfo(VEGETABLES[v1Idx], 'Vegetable'),
    getCharacterInfo(VEGETABLES[v2Idx], 'Vegetable'),
  ];
};

interface GeneratedScript {
  character: string;
  title: string;
  voiceover: {
    hook: string;
    problem: string;
    interestingInfo: string;
    surprisingFact: string;
    callToAction: string;
  };
  scenes: { sceneNumber: number; description: string }[];
  backgroundMusic: string;
  seoDescription: string;
  seoTags: string;
}

export default function App() {
  const [day, setDay] = useState(1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedScripts, setGeneratedScripts] = useState<GeneratedScript[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Calculate today's characters based on the day number
  const todaysCharacters = getDailyCharacters(day);
  const [fruit1, fruit2, veg1, veg2] = todaysCharacters;

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    setGeneratedScripts(null);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const prompt = `You are a viral YouTube Shorts script writer and storyteller.
Generate 4 YouTube Shorts scripts for today's batch.

Channel Theme: Talking Fruits and Vegetables Health Tips.
Video Structure (STRICT TIMING):
1. HOOK (1-2 sec): Start with a curiosity or surprising question.
2. PROBLEM (5 sec): Describe a common health issue people experience.
3. INTERESTING INFO (10 sec): Explain how the character helps solve the problem.
4. SURPRISING FACT (5 sec): Give a surprising or little-known fact about the food.
5. CALL TO ACTION (3 sec): Encourage viewers to eat the food or follow the channel.

Characters for today:
1. ${fruit1.name} (${fruit1.role})
2. ${fruit2.name} (${fruit2.role})
3. ${veg1.name} (${veg1.role})
4. ${veg2.name} (${veg2.role})

For EACH of the 4 characters, generate a 90-second script following the exact structure.
Style: Pixar-style animated character, friendly, expressive, humorous, educational.
Audience: Kids, families, health-conscious adults.

Return an array of exactly 4 script objects.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                character: { type: Type.STRING, description: "The name of the fruit or vegetable" },
                title: { type: Type.STRING },
                voiceover: {
                  type: Type.OBJECT,
                  properties: {
                    hook: { type: Type.STRING },
                    problem: { type: Type.STRING },
                    interestingInfo: { type: Type.STRING },
                    surprisingFact: { type: Type.STRING },
                    callToAction: { type: Type.STRING }
                  },
                  required: ["hook", "problem", "interestingInfo", "surprisingFact", "callToAction"]
                },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      sceneNumber: { type: Type.INTEGER },
                      description: { type: Type.STRING }
                    },
                    required: ["sceneNumber", "description"]
                  }
                },
                backgroundMusic: { type: Type.STRING },
                seoDescription: { type: Type.STRING },
                seoTags: { type: Type.STRING }
              },
              required: ["character", "title", "voiceover", "scenes", "backgroundMusic", "seoDescription", "seoTags"]
            }
          }
        }
      });

      if (response.text) {
        const scripts = JSON.parse(response.text);
        if (Array.isArray(scripts) && scripts.length > 0) {
          setGeneratedScripts(scripts);
        } else {
          throw new Error("Invalid response format from AI.");
        }
      } else {
        throw new Error("No response text received from AI.");
      }
    } catch (err) {
      console.error("Generation error:", err);
      setError("Failed to generate scripts. Please check your API key and try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!generatedScripts) return;
    
    let txtContent = `DAILY AUTOMATION BATCH - DAY ${day}\n\n`;
    
    generatedScripts.forEach((script, idx) => {
      txtContent += `=========================================\n`;
      txtContent += `VIDEO ${idx + 1}: ${script.character.toUpperCase()}\n`;
      txtContent += `=========================================\n`;
      txtContent += `TITLE: ${script.title}\n\n`;
      txtContent += `VOICEOVER SCRIPT:\n`;
      txtContent += `Hook (1-2s): "${script.voiceover.hook}"\n`;
      txtContent += `Problem (5s): "${script.voiceover.problem}"\n`;
      txtContent += `Interesting Info (10s): "${script.voiceover.interestingInfo}"\n`;
      txtContent += `Surprising Fact (5s): "${script.voiceover.surprisingFact}"\n`;
      txtContent += `Call to Action (3s): "${script.voiceover.callToAction}"\n\n`;
      txtContent += `SCENES:\n`;
      txtContent += script.scenes.map(s => `Scene ${s.sceneNumber}: ${s.description}`).join('\n') + '\n\n';
      txtContent += `BACKGROUND MUSIC:\n${script.backgroundMusic}\n\n`;
      txtContent += `SEO DETAILS:\nDescription: ${script.seoDescription}\nTags: ${script.seoTags}\n\n\n`;
    });

    const blob = new Blob([txtContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `day_${day}_shorts_scripts.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    if (!generatedScripts) return;
    const dataStr = JSON.stringify({ day, scripts: generatedScripts }, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `day_${day}_shorts_scripts.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadCalendar = () => {
    let csvContent = "Day,Fruit 1,Fruit 2,Vegetable 1,Vegetable 2\n";
    
    for (let i = 1; i <= 365; i++) {
      const chars = getDailyCharacters(i);
      csvContent += `${i},${chars[0].name},${chars[1].name},${chars[2].name},${chars[3].name}\n`;
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = "365_Day_Content_Calendar.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="text-center space-y-4">
          <div className="inline-flex items-center justify-center p-4 bg-indigo-100 text-indigo-600 rounded-3xl mb-2">
            <Video className="w-8 h-8" />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900">
            Viral Shorts Automation
          </h1>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Fully automated daily content system. Generates 4 scripts per day using recurring expert characters to build audience familiarity.
          </p>
          <div className="pt-4">
            <button 
              onClick={handleDownloadCalendar}
              className="inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-6 py-3 rounded-xl font-medium hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm"
            >
              <Table className="w-5 h-5 text-indigo-500" />
              Download 365-Day Calendar (CSV)
            </button>
          </div>
        </header>

        <section className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-100 text-amber-600 rounded-xl">
                <Calendar className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Day {day} Schedule</h2>
                <p className="text-slate-500">2 Fruits + 2 Vegetables</p>
              </div>
            </div>
            
            <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl">
              <button 
                onClick={() => { setDay(Math.max(1, day - 1)); setGeneratedScripts(null); }}
                disabled={day === 1 || isGenerating}
                className="p-2 hover:bg-white rounded-xl disabled:opacity-50 transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="font-semibold px-4 min-w-[80px] text-center">Day {day}</span>
              <button 
                onClick={() => { setDay(day + 1); setGeneratedScripts(null); }}
                disabled={isGenerating}
                className="p-2 hover:bg-white rounded-xl disabled:opacity-50 transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {todaysCharacters.map((char, idx) => (
              <div key={idx} className="flex flex-col items-center p-6 rounded-2xl border border-slate-100 bg-slate-50 relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-full h-1 bg-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                <span className="text-5xl mb-4">{char.emoji}</span>
                <h3 className="font-bold text-lg text-slate-800">{char.name}</h3>
                <div className="flex items-center gap-1.5 mt-2 text-sm text-indigo-600 font-medium bg-indigo-50 px-3 py-1 rounded-full">
                  <Users className="w-3.5 h-3.5" />
                  {char.role}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-center border-t border-slate-100 pt-8">
            {error && (
              <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-xl flex items-center justify-center gap-2 w-full max-w-md">
                <AlertCircle className="w-5 h-5" />
                {error}
              </div>
            )}

            <button 
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full md:w-auto bg-indigo-600 text-white px-10 py-4 rounded-2xl font-medium hover:bg-indigo-700 transition-all shadow-sm hover:shadow-md disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-lg"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin" />
                  Generating 4 Scripts...
                </>
              ) : (
                <>
                  <Sparkles className="w-6 h-6" />
                  Generate Day {day} Batch
                </>
              )}
            </button>
          </div>
        </section>

        {generatedScripts && (
          <section className="space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-700">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 px-2">
                <Video className="w-5 h-5 text-indigo-500" />
                Generated Batch (Day {day})
              </h2>
              <div className="flex gap-2 w-full sm:w-auto">
                <button 
                  onClick={handleDownloadTxt}
                  className="flex-1 sm:flex-none bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 font-medium"
                >
                  <Download className="w-4 h-4" /> Download TXT
                </button>
                <button 
                  onClick={handleDownloadJson}
                  className="flex-1 sm:flex-none bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 font-medium"
                >
                  <Download className="w-4 h-4" /> Download JSON
                </button>
              </div>
            </div>

            <div className="grid gap-8">
              {generatedScripts.map((script, idx) => (
                <div key={idx} className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="bg-slate-800 text-white p-6 flex items-start justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 bg-white/20 text-white px-3 py-1 rounded-full text-sm font-medium mb-3">
                        Video {idx + 1} of 4 • {script.character}
                      </div>
                      <h3 className="text-xl md:text-2xl font-bold leading-tight">
                        {script.title}
                      </h3>
                    </div>
                  </div>

                  <div className="p-6 md:p-8 space-y-8">
                    {/* Voiceover Section */}
                    <div>
                      <h4 className="text-lg font-semibold flex items-center gap-2 mb-4 text-slate-800">
                        <FileText className="w-5 h-5 text-indigo-500" />
                        Voiceover Script
                      </h4>
                      <div className="space-y-3">
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Hook (1-2s)</span>
                          <p className="text-slate-800 font-medium">"{script.voiceover.hook}"</p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Problem (5s)</span>
                          <p className="text-slate-800">"{script.voiceover.problem}"</p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Interesting Info (10s)</span>
                          <p className="text-slate-800">"{script.voiceover.interestingInfo}"</p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Surprising Fact (5s)</span>
                          <p className="text-slate-800">"{script.voiceover.surprisingFact}"</p>
                        </div>
                        <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-100">
                          <span className="text-xs font-bold uppercase tracking-wider text-indigo-400 block mb-1">Call to Action (3s)</span>
                          <p className="text-indigo-900 font-medium">"{script.voiceover.callToAction}"</p>
                        </div>
                      </div>
                    </div>

                    <hr className="border-slate-100" />

                    {/* Scenes Section */}
                    <div>
                      <h4 className="text-lg font-semibold flex items-center gap-2 mb-4 text-slate-800">
                        <Clapperboard className="w-5 h-5 text-indigo-500" />
                        Visual Scenes
                      </h4>
                      <div className="grid gap-3">
                        {script.scenes.map((scene, sIdx) => (
                          <div key={sIdx} className="flex gap-4 p-4 rounded-xl border border-slate-200 bg-white">
                            <div className="shrink-0 w-8 h-8 bg-slate-100 text-slate-500 rounded-lg flex items-center justify-center font-bold text-sm">
                              {scene.sceneNumber}
                            </div>
                            <p className="text-slate-700 pt-1">{scene.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <hr className="border-slate-100" />

                    {/* Metadata Section */}
                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <h4 className="text-sm font-semibold flex items-center gap-2 mb-3 text-slate-800">
                          <Music className="w-4 h-4 text-slate-400" />
                          Background Music
                        </h4>
                        <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                          {script.backgroundMusic}
                        </p>
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold flex items-center gap-2 mb-3 text-slate-800">
                          <Hash className="w-4 h-4 text-slate-400" />
                          SEO Details
                        </h4>
                        <div className="space-y-2">
                          <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                            <strong className="block text-xs text-slate-400 mb-1 uppercase tracking-wider">Description</strong>
                            {script.seoDescription}
                          </p>
                          <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                            <strong className="block text-xs text-slate-400 mb-1 uppercase tracking-wider">Tags</strong>
                            {script.seoTags}
                          </p>
                        </div>
                      </div>
                    </div>
                    
                    <hr className="border-slate-100" />
                    
                    {/* Media Generation Section */}
                    <MediaGenerator script={script} apiKey={process.env.GEMINI_API_KEY || ''} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
