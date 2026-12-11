import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, X, Minimize2, RotateCcw, Loader2, Check, Ban, Volume2, Square, Mic, MicOff } from 'lucide-react';

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

const getSpeechRecognitionCtor = (): SpeechRecognitionConstructor | null => {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
};
import type { UserRole } from '../../types/auth';
import { aiService, type PendingAiAction } from '../../services/aiService';
import { apiErrorMessage } from '../../services/platformService';

interface AssistantMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  timestamp: string;
  pendingAction?: PendingAiAction;
  actionState?: 'pending' | 'applying' | 'agreed' | 'cancelled';
}

interface RoleAssistantConfig {
  subtitle: string;
  welcome: string;
  prompts: string[];
}

const DEFAULT_CONFIG: RoleAssistantConfig = {
  subtitle: 'CRM Helper',
  welcome: 'Hi! I am your Delivery CRM AI Assistant. How can I help you today?',
  prompts: [
    'Summarize today’s activity',
    'How do I get started?',
    'Show pending tasks',
  ],
};

const ROLE_ASSISTANT_CONFIG: Record<UserRole, RoleAssistantConfig> = {
  SuperAdmin: {
    subtitle: 'Super Admin Helper',
    welcome:
      'Hi! I am your Platform AI Assistant. Ask me about businesses, onboarding admins, or platform status.',
    prompts: [
      'Summarize active businesses',
      'How do I onboard a new business?',
      'Check suspended accounts',
    ],
  },
  Admin: {
    subtitle: 'Admin Helper',
    welcome:
      'Hi! I am your AI Assistant. Ask me about deliveries, agents, collections, or team performance.',
    prompts: [
      'Summarize today’s deliveries',
      'Show active agents',
      'Check pending COD collections',
    ],
  },
  Manager: {
    subtitle: 'Manager Helper',
    welcome:
      'Hi! I am your AI Assistant. Ask me about team deliveries, assignments, or daily progress.',
    prompts: [
      'Summarize team deliveries',
      'Show unassigned orders',
      'Check delayed shipments',
    ],
  },
  Agent: {
    subtitle: 'Rider Helper',
    welcome:
      'Hi! I am your AI Assistant. Ask me about your assigned deliveries, routes, or status updates.',
    prompts: [
      'Show my pending deliveries',
      'How do I mark proof of delivery?',
      'Check COD total for today',
    ],
  },
};

export interface AiAssistantProps {
  role?: UserRole | null;
}

const formatTime = () =>
  new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Common floating bottom-right AI Assistant widget (UI only).
 * Adapts copy and suggested prompts to the active user role.
 */
export const AiAssistant: React.FC<AiAssistantProps> = ({ role }) => {
  const config = (role && ROLE_ASSISTANT_CONFIG[role]) || DEFAULT_CONFIG;

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: config.welcome,
      timestamp: 'Just now',
    },
  ]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const nextIdRef = useRef(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechPrefixRef = useRef('');
  const manualStopRef = useRef(false);
  const latestInputRef = useRef('');
  const supportsSpeechInput = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    latestInputRef.current = input;
  }, [input]);

  const stopListening = () => {
    manualStopRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const stopSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
    setLoadingAudioId(null);
  };

  useEffect(() => {
    return () => {
      stopSpeech();
      stopListening();
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const userId = `user-${nextIdRef.current++}`;
    const userMsg: AssistantMessage = {
      id: userId,
      sender: 'user',
      text: trimmed,
      timestamp: formatTime(),
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome-1' && !m.id.startsWith('welcome-'))
      .map((m) => ({ sender: m.sender, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const result = await aiService.chat(trimmed, historyPayload);
      const replyMsg: AssistantMessage = {
        id: `assistant-${nextIdRef.current++}`,
        sender: 'assistant',
        text: result.reply,
        timestamp: formatTime(),
        pendingAction: result.pendingAction,
        actionState: result.pendingAction ? 'pending' : undefined,
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch (err) {
      const errorMsg: AssistantMessage = {
        id: `assistant-${nextIdRef.current++}`,
        sender: 'assistant',
        text: apiErrorMessage(err, 'Could not reach AI Assistant. Please try again.'),
        timestamp: formatTime(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionDecision = async (
    messageId: string,
    decision: 'agree' | 'cancel',
    action: PendingAiAction
  ) => {
    if (decision === 'cancel') {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, actionState: 'cancelled' } : m))
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${nextIdRef.current++}`,
          sender: 'assistant',
          text: `Cancelled: ${action.title}.`,
          timestamp: formatTime(),
        },
      ]);
      return;
    }

    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, actionState: 'applying' } : m))
    );

    try {
      const res = await aiService.confirmAction(action.tool, action.args);
      setMessages((prev) =>
        prev
          .map((m) => (m.id === messageId ? { ...m, actionState: 'agreed' as const } : m))
          .concat({
            id: `assistant-${nextIdRef.current++}`,
            sender: 'assistant',
            text: res.reply,
            timestamp: formatTime(),
          })
      );
    } catch (err) {
      setMessages((prev) =>
        prev
          .map((m) => (m.id === messageId ? { ...m, actionState: 'pending' as const } : m))
          .concat({
            id: `assistant-${nextIdRef.current++}`,
            sender: 'assistant',
            text: apiErrorMessage(err, 'Could not complete action. Please try again.'),
            timestamp: formatTime(),
          })
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    stopListening();
    sendMessage(input);
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) return;

    stopSpeech();
    manualStopRef.current = false;
    const recognition = new RecognitionCtor();
    recognition.lang = navigator.language || 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = true;

    const trimmedExisting = input.trim();
    speechPrefixRef.current = trimmedExisting ? `${trimmedExisting} ` : '';

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0]?.transcript || '';
      }
      const nextValue = `${speechPrefixRef.current}${transcript}`.trimStart();
      latestInputRef.current = nextValue;
      setInput(nextValue);
    };

    recognition.onerror = (event) => {
      const errCode = event?.error;
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed' || errCode === 'audio-capture') {
        manualStopRef.current = true;
        recognitionRef.current = null;
        setIsListening(false);
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${nextIdRef.current++}`,
            sender: 'assistant',
            text: 'Microphone access was blocked or unavailable. Please allow mic permission in your browser.',
            timestamp: formatTime(),
          },
        ]);
      }
    };

    recognition.onend = () => {
      if (!manualStopRef.current && recognitionRef.current === recognition) {
        const currentTrimmed = latestInputRef.current.trim();
        speechPrefixRef.current = currentTrimmed ? `${currentTrimmed} ` : '';
        try {
          recognition.start();
          return;
        } catch {
          // Fall through to clean stop if browser prevents restart
        }
      }
      recognitionRef.current = null;
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      manualStopRef.current = true;
      recognitionRef.current = null;
      setIsListening(false);
    }
  };

  const handleReset = () => {
    stopSpeech();
    stopListening();
    setMessages([
      {
        id: `welcome-${nextIdRef.current++}`,
        sender: 'assistant',
        text: config.welcome,
        timestamp: 'Just now',
      },
    ]);
    setInput('');
  };

  const speakMessage = async (msg: AssistantMessage) => {
    if (speakingId === msg.id || loadingAudioId === msg.id) {
      stopSpeech();
      return;
    }

    stopSpeech();
    setLoadingAudioId(msg.id);

    try {
      const blob = await aiService.synthesizeSpeech(msg.text);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audioUrlRef.current = url;

      audio.onended = () => stopSpeech();
      audio.onerror = () => stopSpeech();

      setLoadingAudioId(null);
      setSpeakingId(msg.id);
      await audio.play();
    } catch {
      // Fallback to browser Web Speech API when ElevenLabs is unconfigured or quota-limited
      setLoadingAudioId(null);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(msg.text);
        utterance.onend = () => setSpeakingId(null);
        utterance.onerror = () => setSpeakingId(null);
        setSpeakingId(msg.id);
        window.speechSynthesis.speak(utterance);
      }
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {/* Assistant Panel */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="AI Assistant"
          className="flex h-[480px] max-h-[calc(100vh-7rem)] w-[350px] sm:w-[380px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-[#DDE5E3] bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#0F2A2E] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F2B705] text-[#2A2000] shadow-xs">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-semibold text-white leading-tight">
                    AI Assistant
                  </h3>
                  <span className="rounded-full bg-[#18424A] px-1.5 py-0.5 text-[10px] font-medium text-[#F2B705]">
                    Beta
                  </span>
                </div>
                <p className="text-[11px] text-[#C9DAD8]">{config.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Reset conversation"
                aria-label="Reset conversation"
                className="rounded-lg p-1.5 text-[#C9DAD8] transition-colors hover:bg-[#18424A] hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Minimize"
                aria-label="Minimize AI Assistant"
                className="rounded-lg p-1.5 text-[#C9DAD8] transition-colors hover:bg-[#18424A] hover:text-white"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close"
                aria-label="Close AI Assistant"
                className="rounded-lg p-1.5 text-[#C9DAD8] transition-colors hover:bg-[#18424A] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F2F5F4] p-4">
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F2A2E] text-[#F2B705]">
                      <Bot className="h-3.5 w-3.5" />
                    </div>
                  )}
                  <div
                    className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                      isUser
                        ? 'rounded-br-sm bg-[#0F2A2E] text-white'
                        : 'rounded-bl-sm border border-[#DDE5E3] bg-white text-[#10201F]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    {msg.pendingAction && (
                      <div className="mt-2.5 rounded-xl border border-[#DDE5E3] bg-[#F2F5F4] p-2.5 text-[#10201F]">
                        <p className="text-[11px] font-semibold text-[#0F2A2E]">
                          {msg.pendingAction.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5E716F]">
                          {msg.pendingAction.summary}
                        </p>

                        {msg.actionState === 'pending' && (
                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleActionDecision(msg.id, 'agree', msg.pendingAction!)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0F2A2E] px-2.5 py-1 text-[11px] font-semibold text-[#F2B705] transition-colors hover:bg-[#18424A]"
                            >
                              <Check className="h-3 w-3" />
                              Agree
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleActionDecision(msg.id, 'cancel', msg.pendingAction!)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DDE5E3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#5E716F] transition-colors hover:bg-[#DDE5E3]/40"
                            >
                              <Ban className="h-3 w-3" />
                              Cancel
                            </button>
                          </div>
                        )}

                        {msg.actionState === 'applying' && (
                          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#0F2A2E]">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Applying...</span>
                          </div>
                        )}

                        {msg.actionState === 'agreed' && (
                          <p className="mt-2 text-[11px] font-medium text-[#1E8E5A]">
                            Confirmed
                          </p>
                        )}

                        {msg.actionState === 'cancelled' && (
                          <p className="mt-2 text-[11px] font-medium text-[#5E716F]">
                            Cancelled
                          </p>
                        )}
                      </div>
                    )}
                    <div
                      className={`mt-1 flex items-center justify-between gap-2 text-[10px] ${
                        isUser ? 'text-[#C9DAD8]' : 'text-[#5E716F]'
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => speakMessage(msg)}
                          title={speakingId === msg.id ? 'Stop audio' : 'Listen'}
                          aria-label={speakingId === msg.id ? 'Stop audio' : 'Listen to reply'}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[#0F2A2E] transition-colors hover:bg-[#F2F5F4]"
                        >
                          {loadingAudioId === msg.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : speakingId === msg.id ? (
                            <Square className="h-2.5 w-2.5 fill-current" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                          <span>
                            {loadingAudioId === msg.id
                              ? 'Loading'
                              : speakingId === msg.id
                                ? 'Stop'
                                : 'Listen'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-end gap-2 justify-start">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F2A2E] text-[#F2B705]">
                  <Bot className="h-3.5 w-3.5" />
                </div>
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#DDE5E3] bg-white px-3.5 py-2.5 text-xs text-[#5E716F] shadow-2xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F2A2E]" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}

            {/* Quick Prompts */}
            {messages.length === 1 && (
              <div className="pt-1">
                <p className="mb-2 text-[11px] font-medium text-[#5E716F]">
                  Suggested prompts
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {config.prompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="rounded-full border border-[#DDE5E3] bg-white px-3 py-1.5 text-left text-[11px] font-medium text-[#10201F] transition-colors hover:border-[#0F2A2E] hover:bg-[#0F2A2E]/5"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-[#DDE5E3] bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
              placeholder={isListening ? 'Listening... speak now' : 'Ask AI Assistant...'}
              aria-label="Ask AI Assistant"
              className={`flex-1 rounded-xl border bg-[#F2F5F4] px-3 py-2 text-xs text-[#10201F] placeholder-[#5E716F] outline-none transition-colors focus:bg-white disabled:opacity-60 ${
                isListening
                  ? 'border-[#D9383A] focus:border-[#D9383A]'
                  : 'border-[#DDE5E3] focus:border-[#0F2A2E]'
              }`}
            />
            {supportsSpeechInput && (
              <button
                type="button"
                onClick={toggleListening}
                disabled={isLoading}
                title={isListening ? 'Stop recording' : 'Speak to type'}
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                  isListening
                    ? 'animate-pulse border-[#D9383A] bg-[#D9383A] text-white'
                    : 'border-[#DDE5E3] bg-[#F2F5F4] text-[#0F2A2E] hover:border-[#0F2A2E] hover:bg-white'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F2A2E] text-[#F2B705] transition-all hover:bg-[#18424A] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close AI Assistant' : 'Open AI Assistant'}
        aria-expanded={isOpen}
        className="group flex items-center gap-2.5 rounded-full bg-[#0F2A2E] px-4 py-3 text-white shadow-lg ring-1 ring-white/10 transition-all hover:-translate-y-0.5 hover:bg-[#18424A] hover:shadow-xl active:translate-y-0"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F2B705] text-[#2A2000] transition-transform group-hover:scale-105">
          {isOpen ? <X className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
        </span>
        <span className="text-sm font-semibold tracking-tight">
          {isOpen ? 'Close' : 'AI Assistant'}
        </span>
      </button>
    </div>
  );
};

export default AiAssistant;
