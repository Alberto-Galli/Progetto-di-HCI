import React from 'react';
import { useAppState } from '../context/AppStateContext';
import { ChatInputBar } from '../components/ChatInputBar';

function formatShortItalianDate(isoDate: string): string {
  const months = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const day = parseInt(parts[2], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  return `${day} ${months[monthIdx] ?? ''}`;
}

export const HomePage: React.FC = () => {
  const { navigateTo, events, sendChatMessage, resetUploadFlow } = useAppState();

  const today = new Date();
  const todayWeekday = new Intl.DateTimeFormat('it-IT', { weekday: 'long' })
    .format(today)
    .toUpperCase();
  const todayDayNum = today.getDate();
  const todayMonthName = new Intl.DateTimeFormat('it-IT', { month: 'long' })
    .format(today)
    .toUpperCase();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const upcomingTwo = events.filter((e) => e.date >= todayIso).slice(0, 2);

  const handleHomeChatSubmit = (text: string) => {
    navigateTo('/chat/trovare-informazione', 'Trovare un’informazione', 'chat');
    sendChatMessage('trovare-informazione', text);
  };

  return (
    <div className="flex-1 flex flex-col justify-between px-6 sm:px-10 lg:px-16 pt-10 pb-6 overflow-y-auto">
      <div className="w-full max-w-[1440px] mx-auto my-auto space-y-6">
        {/* Introduzione */}
        <div className="space-y-1.5">
          <h1 className="text-[42px] sm:text-[52px] xl:text-[60px] font-medium tracking-[-0.02em] text-black leading-[1.15]">
            Come posso aiutarti?
          </h1>
          <p className="text-[19px] sm:text-[22px] text-[#616161] font-normal">
            Un unico spazio per capire, trovare e verificare i tuoi documenti.
          </p>
        </div>

        {/* Quattro percorsi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => navigateTo('/chat/capire-contratto', 'Capire il contratto', 'chat')}
            className="group bg-[#f7f7f7] hover:bg-[#f0f4f2] rounded-[32px] p-6 h-[270px] xl:h-[300px] flex flex-col justify-between text-left transition-colors cursor-pointer"
          >
            <h2 className="text-[24px] xl:text-[26px] font-semibold text-black leading-[1.22]">
              Capire il contratto
            </h2>
            <p className="text-[17px] xl:text-[18px] text-[#616161] leading-[1.4]">
              Esplora le clausole, la durata, il rinnovo e la ripartizione delle spese.
            </p>
            <span className="text-[17px] xl:text-[18px] font-semibold text-[#13a10e] group-hover:translate-x-1 transition-transform inline-block">
              Apri la libreria →
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              navigateTo('/chat/trovare-informazione', 'Trovare un’informazione', 'chat')
            }
            className="group bg-[#f7f7f7] hover:bg-[#f0f4f2] rounded-[32px] p-6 h-[270px] xl:h-[300px] flex flex-col justify-between text-left transition-colors cursor-pointer"
          >
            <h2 className="text-[24px] xl:text-[26px] font-semibold text-black leading-[1.22]">
              Trovare un’informazione
            </h2>
            <p className="text-[17px] xl:text-[18px] text-[#616161] leading-[1.4]">
              Fai una domanda e trova la risposta nei documenti già presenti.
            </p>
            <span className="text-[17px] xl:text-[18px] font-semibold text-[#13a10e] group-hover:translate-x-1 transition-transform inline-block">
              Fai una domanda →
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              navigateTo('/chat/verificare-documenti', 'Verificare i documenti', 'chat')
            }
            className="group bg-[#f7f7f7] hover:bg-[#f0f4f2] rounded-[32px] p-6 h-[270px] xl:h-[300px] flex flex-col justify-between text-left transition-colors cursor-pointer"
          >
            <h2 className="text-[24px] xl:text-[26px] font-semibold text-black leading-[1.22]">
              Verificare i documenti
            </h2>
            <p className="text-[17px] xl:text-[18px] text-[#616161] leading-[1.4]">
              Confronta più documenti e individua dati mancanti o incongruenze.
            </p>
            <span className="text-[17px] xl:text-[18px] font-semibold text-[#13a10e] group-hover:translate-x-1 transition-transform inline-block">
              Seleziona i documenti →
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              resetUploadFlow();
              navigateTo('/carica', 'Caricare documenti', 'upload');
            }}
            className="group bg-[#f7f7f7] hover:bg-[#f0f4f2] rounded-[32px] p-6 h-[270px] xl:h-[300px] flex flex-col justify-between text-left transition-colors cursor-pointer"
          >
            <h2 className="text-[24px] xl:text-[26px] font-semibold text-black leading-[1.22]">
              Caricare nuovi documenti
            </h2>
            <p className="text-[17px] xl:text-[18px] text-[#616161] leading-[1.4]">
              Aggiungi dal tuo PC un documento JPEG o PDF, con scansione OCR facoltativa.
            </p>
            <span className="text-[17px] xl:text-[18px] font-semibold text-[#13a10e] group-hover:translate-x-1 transition-transform inline-block">
              Carica un documento →
            </span>
          </button>
        </div>

        {/* Agenda e libreria header */}
        <div className="flex items-center justify-between pt-2">
          <h2 className="text-[26px] sm:text-[30px] font-semibold text-black">
            Il tuo calendario
          </h2>
          <button
            type="button"
            onClick={() => navigateTo('/library', 'Library', 'library')}
            className="text-[20px] sm:text-[22px] font-medium text-[#13a10e] hover:underline cursor-pointer"
          >
            La tua libreria →
          </button>
        </div>

        {/* Calendario preview card */}
        <div
          onClick={() => navigateTo('/calendario', 'Calendario', 'calendar')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              navigateTo('/calendario', 'Calendario', 'calendar');
            }
          }}
          className="group bg-[#f7f7f7] hover:bg-[#f1f3f2] rounded-[32px] px-7 py-6 grid grid-cols-1 lg:grid-cols-[120px_1fr_360px] gap-6 items-center cursor-pointer transition-colors"
        >
          {/* Data di oggi */}
          <div className="flex lg:flex-col items-baseline lg:items-start gap-3 lg:gap-0.5">
            <span className="text-[14px] font-medium tracking-wide text-[#616161]">
              {todayWeekday}
            </span>
            <span className="text-[54px] font-medium text-[#141414] leading-none">
              {todayDayNum}
            </span>
            <span className="text-[14px] font-medium tracking-wide text-[#616161]">
              {todayMonthName}
            </span>
          </div>

          {/* Prossimi impegni */}
          <div className="space-y-3 min-w-0">
            {upcomingTwo.map((ev) => (
              <div
                key={ev.id}
                className={`rounded-[10px] px-4 py-2.5 flex items-center gap-5 ${
                  ev.type === 'scadenza' ? 'bg-[#fff2c9]' : 'bg-[#def0e5]'
                }`}
              >
                <span className="text-[15px] font-semibold text-[#404040] w-[72px] shrink-0">
                  {formatShortItalianDate(ev.date)}
                </span>
                <div className="min-w-0">
                  <p className="text-[18px] font-medium text-[#141414] truncate">{ev.title}</p>
                  <p className="text-[14px] text-[#616161] truncate">{ev.subtitle}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Accesso calendario */}
          <div className="space-y-2 lg:pl-4">
            <h3 className="text-[24px] font-semibold text-[#141414] leading-tight">
              Tutti i tuoi impegni, qui.
            </h3>
            <p className="text-[17px] text-[#616161]">Aggiungi appuntamenti e scadenze.</p>
            <span className="inline-block text-[19px] font-semibold text-[#0f6b52] group-hover:translate-x-1 transition-transform pt-1">
              Apri calendario →
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Floating Chat Input */}
      <div className="pt-6 shrink-0">
        <ChatInputBar onSubmit={handleHomeChatSubmit} />
      </div>
    </div>
  );
};
