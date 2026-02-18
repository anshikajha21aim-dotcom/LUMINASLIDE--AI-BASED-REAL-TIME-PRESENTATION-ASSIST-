export enum VisualType {
  TEXT_ONLY = 'TEXT_ONLY',
  BAR_CHART = 'BAR_CHART',
  PIE_CHART = 'PIE_CHART',
  IMAGE = 'IMAGE',
  BIG_STAT = 'BIG_STAT',
  QUOTE = 'QUOTE'
}

export enum SlideLayout {
  SPLIT = 'SPLIT',
  CENTERED = 'CENTERED',
  FULL_VISUAL = 'FULL_VISUAL'
}

export interface ChartDataPoint {
  name: string;
  value: number;
}

export interface SlideContent {
  title: string;
  bullets: string[];
  visualType: VisualType;
  layout: SlideLayout;
  chartData?: ChartDataPoint[];
  imagePrompt?: string; 
  bigStat?: string;
  bigStatLabel?: string;
  quote?: string;
  quoteAuthor?: string;
  summary: string; 
}

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string; // Only used for auth validation, handled securely in service
  avatar?: string;
  joinedAt: string;
}

export interface Theme {
  id: string;
  name: string;
  colors: {
    appBg: string;      
    panelBg: string;    
    textMain: string;   
    textMuted: string;  
    border: string;     
    accent: string;     
    accentBg: string;   
    highlight: string;  
  };
  chartPalette: string[]; 
}

export interface Collaborator {
  id: string;
  name: string;
  status: 'active' | 'idle' | 'editing';
  color: string;
}

export interface PresentationSession {
  id: string;
  date: string;
  title: string;
  slideCount: number;
  duration: string;
}

export type AppView = 'AUTH' | 'DASHBOARD' | 'SESSION';

export interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

export interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

export interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

export interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: any) => void;
  onend: () => void;
}

declare global {
  interface Window {
    SpeechRecognition: {
      new (): SpeechRecognition;
    };
    webkitSpeechRecognition: {
      new (): SpeechRecognition;
    };
  }
}