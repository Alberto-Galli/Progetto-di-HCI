import React from 'react';
import { ArrowLeft, Square, Mic, Loader2, Volume2, VolumeX } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';

const WAVE_MULTIPLIERS = [0.45, 0.72, 1, 0.62, 0.88, 0.55, 0.38];
const TEAL_MULTIPLIERS = [0.4, 0.75, 0.55, 1, 0.65, 0.9, 0.45, 0.8, 0.95, 0.5];

export const VoiceChatPage: React.FC = () => {
  const {
    voiceMode,
    voiceExchange,
    setVoiceMode,
    openDocumentModal,
    goBack,
  } = useAppState();

  const {
    agentStatus,
    isSpeaking,
    isTtsSpeaking,
    ttsSourceId,
    micVolume,
    liveTranscript,
    startVoiceSession,
    stopVoiceSession,
    toggleVoiceSession,
    interruptAgent,
    speakText,
    stopSpeaking,
    sendPromptToVoice,
  } = useVoiceAgentContext();

  const isListening = agentStatus === 'listening';
  const isBusy = agentStatus === 'thinking' || agentStatus === 'acting';
  const isReadingAnswer = isTtsSpeaking && ttsSourceId === 'voice-exchange-answer';

  const handleToggleReadAnswer = () => {
    if (isReadingAnswer) {
      stopSpeaking();
    } else {
      speakText(voiceExchange.answer, 'voice-exchange-answer');
    }
  };

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col justify-between px-6 sm:px-10 pt-5 pb-8 overflow-hidden relative">
      {/* Top Back Button */}
      <div>
        <button
          type="button"
          onClick={goBack}
          className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
          title="Indietro"
          aria-label="Torna indietro"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* LISTENING / INTERACTIVE VOICE STATE */}
      {voiceMode === 'listening' ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-7 py-6">
          {/* Concentric pulsing rings reacting to live micVolume & agentStatus */}
          <div className="relative flex items-center justify-center w-[260px] h-[260px]">
            <div
              className={`absolute inset-0 rounded-full transition-transform duration-100 ${
                isListening
                  ? 'bg-[#e6f6f0] animate-voice-pulse'
                  : isSpeaking
                    ? 'bg-[#def0e5] animate-voice-pulse'
                    : 'bg-[#f3f3f3]'
              }`}
              style={{
                transform: isListening ? `scale(${1 + micVolume * 0.14})` : undefined,
              }}
            />
            <div
              className={`absolute inset-[28px] rounded-full transition-transform duration-100 ${
                isListening
                  ? 'bg-[#c9ebe0] animate-voice-pulse'
                  : isSpeaking
                    ? 'bg-[#b9e4d3] animate-voice-pulse'
                    : 'bg-[#eaeaea]'
              }`}
              style={{
                animationDelay: '0.3s',
                transform: isListening ? `scale(${1 + micVolume * 0.1})` : undefined,
              }}
            />
            <div
              className={`absolute inset-[56px] rounded-full ${
                isListening
                  ? 'bg-[#9ad9c5] animate-voice-pulse'
                  : isSpeaking
                    ? 'bg-[#7ecbb0] animate-voice-pulse'
                    : 'bg-[#dcdcdc]'
              }`}
              style={{ animationDelay: '0.6s' }}
            />
            <button
              type="button"
              onClick={() => void toggleVoiceSession()}
              className={`relative z-10 w-[104px] h-[104px] rounded-full flex items-center justify-center gap-1.5 shadow-lg transition-all hover:scale-105 cursor-pointer ${
                isBusy
                  ? 'bg-[#e0a800]'
                  : isSpeaking
                    ? 'bg-[#0f6b52]'
                    : 'bg-[#13a10e] hover:bg-[#0f8a0b]'
              }`}
              title={
                isSpeaking
                  ? 'Dì «House» o clicca per fermare'
                  : isListening
                    ? 'In ascolto · clicca per fermare'
                    : 'Tocca per iniziare a parlare'
              }
            >
              {isBusy ? (
                <Loader2 className="w-9 h-9 text-white animate-spin" />
              ) : isListening ? (
                WAVE_MULTIPLIERS.map((mult, i) => (
                  <span
                    key={i}
                    className="w-1.5 rounded-full bg-white transition-all duration-75"
                    style={{
                      height: `${Math.max(10, Math.round((0.25 + micVolume * 0.75) * mult * 44))}px`,
                    }}
                  />
                ))
              ) : isSpeaking ? (
                WAVE_MULTIPLIERS.map((mult, i) => (
                  <span
                    key={i}
                    className="w-1.5 rounded-full bg-white animate-wave-bar"
                    style={{ height: `${Math.round(mult * 38)}px`, animationDelay: `${i * 0.09}s` }}
                  />
                ))
              ) : (
                <Mic className="w-10 h-10 text-white" />
              )}
            </button>
          </div>

          {/* Teal equalizer bars reacting to micVolume */}
          <div className="flex items-center justify-center gap-2 h-11">
            {TEAL_MULTIPLIERS.map((mult, i) => (
              <span
                key={i}
                className={`w-1.5 rounded-full bg-[#28b28d] transition-all duration-75 ${
                  isSpeaking ? 'animate-wave-bar' : ''
                }`}
                style={{
                  height: isListening
                    ? `${Math.max(8, Math.round((0.22 + micVolume * 0.78) * mult * 40))}px`
                    : `${Math.round(mult * 26)}px`,
                  animationDelay: `${i * 0.08}s`,
                }}
              />
            ))}
          </div>

          <div className="text-center space-y-2 max-w-[640px]">
            <h1 className="text-[36px] sm:text-[44px] font-semibold text-black leading-tight">
              {isListening
                ? 'Parla, ti ascolto.'
                : isBusy
                  ? liveTranscript.actionLabel || 'Sto elaborando...'
                  : isSpeaking
                    ? 'Ti sto rispondendo...'
                    : 'Tocca il microfono per parlare.'}
            </h1>
            <p className="text-[17px] text-[#616161]">
              {isSpeaking
                ? 'Dì «House» oppure clicca il pulsante per interrompere.'
                : 'Chiedi qualcosa sui tuoi documenti, cartelle o calendario, a voce.'}
            </p>
          </div>

          {/* Contextual voice prompts connected directly to AI voice */}
          <div className="flex flex-wrap items-center justify-center gap-2 max-w-[680px]">
            <button
              type="button"
              onClick={() =>
                void sendPromptToVoice(
                  "Nella polizza dell'assicurazione della casa in via Verdi, quali danni sono coperti e entro quanto devo fare la denuncia?"
                )
              }
              className="text-[13px] px-4 py-2 rounded-full bg-[#f7f7f7] hover:bg-[#def0e5] text-[#141414] transition-colors cursor-pointer"
            >
              “Quali danni copre la polizza di via Verdi?”
            </button>
            <button
              type="button"
              onClick={() => void sendPromptToVoice('Ordina l’archivio per data di scadenza')}
              className="text-[13px] px-4 py-2 rounded-full bg-[#f7f7f7] hover:bg-[#def0e5] text-[#141414] transition-colors cursor-pointer"
            >
              “Ordina l’archivio per scadenza”
            </button>
            <button
              type="button"
              onClick={() => void sendPromptToVoice('Quali impegni ho in calendario?')}
              className="text-[13px] px-4 py-2 rounded-full bg-[#f7f7f7] hover:bg-[#def0e5] text-[#141414] transition-colors cursor-pointer"
            >
              “Quali impegni ho in calendario?”
            </button>
          </div>
        </div>
      ) : (
        /* RESPONDING / SUMMARY VIEW */
        <div className="flex-1 max-w-[750px] w-full mx-auto py-8 space-y-8">
          <div className="flex justify-end">
            <div className="bg-[#28b28d]/20 rounded-[19px] px-4 py-3 max-w-[560px]">
              <p className="text-[16px] leading-[1.45] text-[#333]">{voiceExchange.question}</p>
            </div>
          </div>

          <p className="text-[16px] leading-[1.55] text-[#333]">{voiceExchange.answer}</p>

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
            <span className="text-[15.5px] text-[#616161]">
              {isListening
                ? 'In ascolto...'
                : isBusy
                  ? liveTranscript.actionLabel || 'Elaborazione...'
                  : isSpeaking
                    ? 'Dì «House» o clicca Stop per fermare'
                    : 'Pronto ad ascoltare'}
            </span>
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) {
                  interruptAgent();
                } else if (isListening || isBusy) {
                  void stopVoiceSession();
                } else {
                  void startVoiceSession();
                }
              }}
              className={`w-11 h-11 rounded-full text-white flex items-center justify-center transition-colors cursor-pointer ${
                isSpeaking || isListening
                  ? 'bg-red-500 hover:bg-red-600'
                  : 'bg-[#28b28d] hover:bg-[#219b7a]'
              }`}
              title={isSpeaking || isListening ? 'Ferma sessione vocale' : 'Avvia microfono'}
            >
              {isSpeaking || isListening ? (
                <Square className="w-4 h-4 fill-current" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
          </div>
        ) : (
          <div className="h-[68px] bg-white border border-[#e3e3e3] rounded-full px-4 sm:px-6 flex items-center justify-between shadow-xs">
            <button
              type="button"
              onClick={() => {
                setVoiceMode('listening');
                void startVoiceSession();
              }}
              className="inline-flex items-center gap-2 text-[15px] font-medium text-[#616161] hover:text-[#141414] cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Nuova domanda vocale
            </button>

            <button
              type="button"
              onClick={handleToggleReadAnswer}
              className="flex items-center gap-3.5 cursor-pointer group"
            >
              <span className="text-[16px] font-semibold text-[#141414] group-hover:text-[#0f6b52] transition-colors">
                {isReadingAnswer ? 'Ferma lettura' : 'Ascolta la risposta'}
              </span>
              <span
                className={`w-11 h-11 rounded-full flex items-center justify-center text-white ${
                  isReadingAnswer ? 'bg-[#0f6b52]' : 'bg-[#13a10e]'
                }`}
              >
                {isReadingAnswer ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
