import React from 'react';
import { ArrowLeft, Square, Mic } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

const WAVE_HEIGHTS = [14, 24, 38, 20, 32, 16, 10];
const TEAL_BARS = [14, 26, 18, 38, 22, 34, 16, 28, 36, 18];

export const VoiceChatPage: React.FC = () => {
  const {
    voiceMode,
    voiceExchange,
    setVoiceMode,
    askVoiceQuestion,
    toggleSpeakVoiceAnswer,
    openDocumentModal,
    navigateTo,
  } = useAppState();

  return (
    <div className="flex-1 flex flex-col justify-between px-6 sm:px-10 pt-5 pb-8 overflow-y-auto relative">
      {/* Top Back Button */}
      <div>
        <button
          type="button"
          onClick={() => navigateTo('/', 'Home', 'home')}
          className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
          title="Torna alla Home"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* LISTENING STATE (Figma 97:2) */}
      {voiceMode === 'listening' ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-7 py-6">
          {/* Concentric pulsing rings */}
          <div className="relative flex items-center justify-center w-[260px] h-[260px]">
            <div className="absolute inset-0 rounded-full bg-[#e6f6f0] animate-voice-pulse" />
            <div
              className="absolute inset-[28px] rounded-full bg-[#c9ebe0] animate-voice-pulse"
              style={{ animationDelay: '0.3s' }}
            />
            <div
              className="absolute inset-[56px] rounded-full bg-[#9ad9c5] animate-voice-pulse"
              style={{ animationDelay: '0.6s' }}
            />
            <button
              type="button"
              onClick={() => askVoiceQuestion(voiceExchange.question)}
              className="relative z-10 w-[104px] h-[104px] rounded-full bg-[#13a10e] hover:bg-[#0f8a0b] flex items-center justify-center gap-1.5 shadow-lg transition-transform hover:scale-105 cursor-pointer"
              title="Simula domanda vocale"
            >
              {WAVE_HEIGHTS.map((h, i) => (
                <span
                  key={i}
                  className="w-1.5 rounded-full bg-white animate-wave-bar"
                  style={{ height: `${h}px`, animationDelay: `${i * 0.1}s` }}
                />
              ))}
            </button>
          </div>

          {/* Teal equalizer bars */}
          <div className="flex items-center justify-center gap-2 h-11">
            {TEAL_BARS.map((h, i) => (
              <span
                key={i}
                className="w-1.5 rounded-full bg-[#28b28d] animate-wave-bar"
                style={{ height: `${h}px`, animationDelay: `${i * 0.08}s` }}
              />
            ))}
          </div>

          <div className="text-center space-y-2">
            <h1 className="text-[40px] sm:text-[46px] font-semibold text-black leading-tight">
              Parla, ti ascolto.
            </h1>
            <p className="text-[18px] text-[#616161]">
              Chiedi qualcosa sui tuoi documenti, a voce.
            </p>
          </div>

          {/* Quick simulated voice prompts for easy testing */}
          <div className="flex flex-wrap items-center justify-center gap-2 max-w-[680px]">
            <button
              type="button"
              onClick={() =>
                askVoiceQuestion(
                  "Nella polizza dell'assicurazione della casa in via Verdi, quali danni sono coperti e entro quanto devo fare la denuncia?"
                )
              }
              className="text-[13px] px-4 py-2 rounded-full bg-[#f7f7f7] hover:bg-[#def0e5] text-[#141414] transition-colors cursor-pointer"
            >
              “Quali danni copre la polizza di via Verdi?”
            </button>
            <button
              type="button"
              onClick={() =>
                askVoiceQuestion(
                  'Quando scade il contratto d’affitto della casa in via Verdi?'
                )
              }
              className="text-[13px] px-4 py-2 rounded-full bg-[#f7f7f7] hover:bg-[#def0e5] text-[#141414] transition-colors cursor-pointer"
            >
              “Quando scade il contratto in via Verdi?”
            </button>
          </div>
        </div>
      ) : (
        /* RESPONDING / SPEAKING STATE (Figma 97:39 & 130:171) */
        <div className="flex-1 max-w-[750px] w-full mx-auto py-8 space-y-8">
          {/* User transcribed bubble */}
          <div className="flex justify-end">
            <div className="bg-[#28b28d]/20 rounded-[19px] px-4 py-3 max-w-[560px]">
              <p className="text-[16px] leading-[1.45] text-[#333]">{voiceExchange.question}</p>
            </div>
          </div>

          {/* AI text answer */}
          <p className="text-[16px] leading-[1.55] text-[#333]">{voiceExchange.answer}</p>

          {/* "In breve" summary card */}
          <div className="bg-[#f7f7f7] rounded-[32px] p-6 sm:p-7 space-y-4">
            <h2 className="text-[22px] font-semibold text-[#141414]">In breve</h2>
            <div className="space-y-3">
              {voiceExchange.summary.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#28b28d] shrink-0" />
                    <span className="text-[17px] text-[#141414]">{item.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDocumentModal(item.docId)}
                    className="text-[15px] font-semibold text-[#13a10e] hover:underline cursor-pointer shrink-0"
                  >
                    Apri documento →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Voice Control Pill */}
      <div className="max-w-[750px] w-full mx-auto pt-4">
        {voiceMode === 'listening' ? (
          <div className="h-[64px] bg-white border border-[#e3e3e3] rounded-full px-6 flex items-center justify-between shadow-xs">
            <span className="text-[16px] text-[#616161]">In ascolto...</span>
            <button
              type="button"
              onClick={() => askVoiceQuestion(voiceExchange.question)}
              className="w-11 h-11 rounded-full bg-[#28b28d] hover:bg-[#219b7a] text-white flex items-center justify-center transition-colors cursor-pointer"
              title="Termina ascolto e mostra risposta"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          </div>
        ) : (
          <div className="h-[68px] bg-white border border-[#e3e3e3] rounded-full px-4 sm:px-6 flex items-center justify-between shadow-xs">
            <button
              type="button"
              onClick={() => setVoiceMode('listening')}
              className="inline-flex items-center gap-2 text-[15px] font-medium text-[#616161] hover:text-[#141414] cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Nuova domanda vocale
            </button>

            <button
              type="button"
              onClick={toggleSpeakVoiceAnswer}
              className="flex items-center gap-3.5 cursor-pointer group"
            >
              <span className="text-[17px] font-semibold text-[#141414] group-hover:text-[#0f6b52] transition-colors">
                {voiceMode === 'speaking' ? 'Riproduzione in corso...' : 'Ascolta la risposta'}
              </span>
              <span className="w-11 h-11 rounded-full bg-[#13a10e] flex items-center justify-center gap-0.5">
                {[8, 16, 22, 12, 18, 10].map((h, i) => (
                  <span
                    key={i}
                    className={`w-[2.5px] rounded-full bg-white ${
                      voiceMode === 'speaking' ? 'animate-wave-bar' : ''
                    }`}
                    style={{ height: `${h}px`, animationDelay: `${i * 0.1}s` }}
                  />
                ))}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
