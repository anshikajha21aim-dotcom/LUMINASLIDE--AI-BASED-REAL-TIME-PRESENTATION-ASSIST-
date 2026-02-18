import React, { useState, useEffect, useRef, useCallback } from 'react';
import SlideRenderer from './components/SlideRenderer';
import AuthScreen from './components/AuthScreen';
import Dashboard from './components/Dashboard';
import { generateSlideFromTranscript } from './services/geminiService';
import { userService } from './services/userService';
import { SlideContent, SpeechRecognition, SpeechRecognitionEvent, User, Theme, Collaborator, AppView } from './types';
import { THEMES } from './utils/themes';

function App() {
  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<AppView>('AUTH');

  // App State
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState<string>('');
  const [slideData, setSlideData] = useState<SlideContent | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Stats tracking for session save
  const sessionStartTimeRef = useRef<number>(0);
  const slideCountRef = useRef<number>(0);
  
  // Customization & Collaboration
  const [currentTheme, setCurrentTheme] = useState<Theme>(THEMES[0]);
  const [showCollab, setShowCollab] = useState(false);
  const [collaborators, setCollaborators] = useState<Collaborator[]>([
    { id: '1', name: 'Alice Chen', status: 'active', color: 'bg-green-400' },
    { id: '2', name: 'Marcus Jo', status: 'idle', color: 'bg-yellow-400' },
  ]);
  
  // Refs
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProcessedLengthRef = useRef<number>(0);
  const contextRef = useRef<string>('');

  useEffect(() => {
    // Check for saved user session
    const savedUserJson = localStorage.getItem('lumina_user');
    if (savedUserJson) {
      setUser(JSON.parse(savedUserJson));
      setCurrentView('DASHBOARD');
    }
  }, []);

  const handleLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
    localStorage.setItem('lumina_user', JSON.stringify(loggedInUser));
    setCurrentView('DASHBOARD');
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('lumina_user');
    setCurrentView('AUTH');
    setIsListening(false);
  };

  const handleStartSession = () => {
    if (!process.env.API_KEY) {
      alert("Please provide a valid Gemini API Key in the environment variables.");
      return;
    }
    
    // Reset session state
    setTranscript('');
    setSlideData(null);
    contextRef.current = '';
    slideCountRef.current = 0;
    sessionStartTimeRef.current = Date.now();
    
    setCurrentView('SESSION');
    initSpeechRecognition();
  };

  const handleEndSession = () => {
    if (isListening) stopListening();
    
    // Save session to history
    if (user && transcript.length > 0) {
      const durationMs = Date.now() - sessionStartTimeRef.current;
      const minutes = Math.ceil(durationMs / 60000);
      
      userService.saveSession(user.id, {
        date: new Date().toISOString(),
        title: slideData?.title || "Untitled Presentation",
        slideCount: slideCountRef.current || 1,
        duration: `${minutes} min`
      });
    }

    setCurrentView('DASHBOARD');
  };

  const handleInvite = () => {
    const newId = (collaborators.length + 1).toString();
    const names = ['Sarah Wilson', 'David Lee', 'Elena Gomez'];
    const randomName = names[Math.floor(Math.random() * names.length)];
    
    alert("Invitation link copied to clipboard! (Simulating join...)");
    setTimeout(() => {
        setCollaborators(prev => [...prev, {
            id: newId, 
            name: randomName, 
            status: 'active', 
            color: 'bg-purple-400'
        }]);
    }, 2000);
  };

  const initSpeechRecognition = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Web Speech API is not supported in this browser. Please use Chrome.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript + ' ';
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      setTranscript((prev) => {
          const newFull = prev + finalTranscript;
          processWithAI(newFull + interimTranscript);
          return newFull;
      });
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      setIsListening(false);
    };

    recognition.onend = () => {
      if (currentView === 'SESSION') {
        try {
            recognition.start();
        } catch (e) {
            setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    startListening();
  };

  const startListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (e) {
        console.error("Could not start recognition", e);
      }
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
  };

  const toggleMic = () => {
    if (isListening) stopListening();
    else startListening();
  };

  const processWithAI = useCallback((currentFullTranscript: string) => {
    if (currentFullTranscript.length - lastProcessedLengthRef.current < 50) return;

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(async () => {
      setIsProcessing(true);
      const segment = currentFullTranscript.slice(-400); 
      const newSlide = await generateSlideFromTranscript(segment, contextRef.current);
      
      if (newSlide) {
        setSlideData(newSlide);
        contextRef.current = newSlide.summary || newSlide.title;
        lastProcessedLengthRef.current = currentFullTranscript.length;
        slideCountRef.current += 1;
      }
      setIsProcessing(false);
    }, 1500);
  }, []);

  // --- RENDER VIEWS ---

  if (currentView === 'AUTH' || !user) {
    return <AuthScreen onLogin={handleLogin} />;
  }

  if (currentView === 'DASHBOARD') {
    return <Dashboard user={user} onStartSession={handleStartSession} onLogout={handleLogout} />;
  }

  // Session View
  const { colors } = currentTheme;
  return (
    <div className={`h-screen w-screen flex flex-col ${colors.appBg} overflow-hidden font-sans transition-colors duration-500`}>
      {/* Header */}
      <header className={`${colors.panelBg}/80 backdrop-blur-md border-b ${colors.border} px-6 py-4 flex justify-between items-center shadow-sm z-20 transition-colors`}>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-gradient-to-tr from-indigo-500 to-teal-400"></div>
          <span className={`text-lg font-bold font-display ${colors.textMain}`}>
            LuminaSlide <span className={`${colors.accent} text-xs uppercase ml-1 align-top ${colors.highlight} px-1 py-0.5 rounded`}>Live</span>
          </span>
        </div>
        
        {/* Controls */}
        <div className="flex items-center gap-4">
           <div className="flex items-center gap-2 mr-4 bg-slate-100/50 p-1 rounded-lg">
             {THEMES.map(t => (
               <button 
                key={t.id}
                onClick={() => setCurrentTheme(t)}
                className={`w-6 h-6 rounded-md transition-all ${currentTheme.id === t.id ? 'ring-2 ring-indigo-500 scale-110 shadow-sm' : 'opacity-70 hover:opacity-100'}`}
                style={{ background: t.chartPalette[0] }}
                title={t.name}
               />
             ))}
           </div>

           <button 
             onClick={() => setShowCollab(!showCollab)}
             className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${showCollab ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
           >
             <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
             <span>{collaborators.length}</span>
           </button>

           <button 
            onClick={toggleMic}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-all shadow-sm ${isListening ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-slate-800 text-white hover:bg-slate-700'}`}
          >
            {isListening ? (
              <>
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                Recording
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                Resume
              </>
            )}
           </button>
           <button onClick={handleEndSession} className={`px-4 py-2 rounded-lg bg-red-50 text-red-600 text-sm font-bold hover:bg-red-100 transition-colors`}>
              End Session
           </button>
        </div>
      </header>

      {/* Main Split View */}
      <main className="flex-1 flex overflow-hidden p-6 gap-6 relative">
         <div className="w-1/3 flex flex-col gap-4">
            <div className={`flex-1 ${colors.panelBg}/60 backdrop-blur-md rounded-2xl border ${colors.border} shadow-sm p-6 overflow-hidden flex flex-col transition-colors`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-sm font-bold ${colors.textMuted} uppercase tracking-wider`}>Live Transcript</h3>
                <span className={`text-xs ${colors.accent} ${colors.highlight} px-2 py-1 rounded-md`}>English (US)</span>
              </div>
              <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-2">
                {transcript ? (
                   <p className={`${colors.textMain} leading-loose text-lg whitespace-pre-wrap font-light`}>
                    {transcript}
                   </p>
                ) : (
                  <p className={`${colors.textMuted} italic text-center mt-20`}>Waiting for speech input...</p>
                )}
                <div id="transcript-end"></div>
              </div>
            </div>

            <div className={`${currentTheme.id === 'midnight' ? 'bg-black/40' : 'bg-slate-900'} rounded-xl p-4 text-xs font-mono text-emerald-400 overflow-hidden relative border ${colors.border}`}>
              <div className="absolute top-2 right-2 flex gap-1">
                 <div className="w-2 h-2 rounded-full bg-red-500"></div>
                 <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                 <div className="w-2 h-2 rounded-full bg-green-500"></div>
              </div>
              <p className="opacity-50 border-b border-slate-700 pb-2 mb-2">System Diagnostics</p>
              <div className="space-y-1">
                 <p>&gt User: {user.name} [ID: {user.id.substr(0,4)}]</p>
                 <p>&gt STT Stream: {isListening ? 'Active (44.1kHz)' : 'Idle'}</p>
                 <p>&gt Template: {currentTheme.name}</p>
                 <p>&gt Latency: {isProcessing ? 'Calculating...' : '45ms'}</p>
              </div>
            </div>
         </div>

         <div className="flex-1 flex flex-col relative">
            <div className="flex-1">
               <SlideRenderer data={slideData} isProcessing={isProcessing} theme={currentTheme} />
            </div>
            
            <div className="mt-6 flex justify-center gap-4">
              {['Previous', 'Next'].map((btn) => (
                <button key={btn} className={`px-6 py-2 ${colors.panelBg} rounded-lg border ${colors.border} ${colors.textMuted} text-sm font-medium hover:${colors.highlight} hover:${colors.accent} transition-colors shadow-sm`}>
                  {btn} Slide
                </button>
              ))}
            </div>

            <div className={`absolute top-0 right-0 h-full w-64 ${colors.panelBg} border-l ${colors.border} shadow-2xl transform transition-transform duration-300 z-10 flex flex-col ${showCollab ? 'translate-x-0' : 'translate-x-full'}`}>
               <div className={`p-4 border-b ${colors.border} flex justify-between items-center`}>
                  <h3 className={`font-bold ${colors.textMain}`}>Collaborators</h3>
                  <button onClick={handleInvite} className={`text-xs ${colors.accent} hover:underline`}>+ Invite</button>
               </div>
               <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {collaborators.map(c => (
                    <div key={c.id} className="flex items-center gap-3">
                       <div className={`w-8 h-8 rounded-full ${c.color} flex items-center justify-center text-white text-xs font-bold`}>
                          {c.name.charAt(0)}
                       </div>
                       <div>
                          <p className={`text-sm font-medium ${colors.textMain}`}>{c.name}</p>
                          <p className={`text-xs ${colors.textMuted} capitalize`}>{c.status}</p>
                       </div>
                    </div>
                  ))}
               </div>
               <div className={`p-4 border-t ${colors.border}`}>
                  <p className={`text-xs ${colors.textMuted} mb-2`}>Quick Suggestion</p>
                  <div className="flex gap-2">
                     <input type="text" placeholder="Type here..." className={`w-full text-xs p-2 rounded border ${colors.border} bg-transparent ${colors.textMain}`} />
                     <button className={`p-2 rounded bg-indigo-500 text-white`}>
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                     </button>
                  </div>
               </div>
            </div>
         </div>
      </main>
    </div>
  );
}

export default App;