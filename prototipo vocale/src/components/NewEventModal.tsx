import React, { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export const NewEventModal: React.FC = () => {
  const {
    isEventModalOpen,
    eventModalType,
    selectedCalendarDay,
    closeEventModal,
    setEventModalType,
    addCalendarEvent,
  } = useAppState();

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('2026-11-20');
  const [time, setTime] = useState('10:00 – 11:00');
  const [location, setLocation] = useState('Casa in via Verdi');
  const [linkedPractice, setLinkedPractice] = useState('Pratica di subentro');
  const [reminder, setReminder] = useState('1 giorno prima');
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    if (!isEventModalOpen) {
      setSavedFlash(false);
      return;
    }
    setDate(selectedCalendarDay || '2026-11-20');
    if (eventModalType === 'appuntamento') {
      setTitle('Incontro con l’inquilino');
      setTime('10:00 – 11:00');
      setLocation('Casa in via Verdi');
    } else {
      setTitle('Inviare documenti aggiornati');
      setLinkedPractice('Pratica di subentro');
    }
    setReminder('1 giorno prima');
  }, [isEventModalOpen, eventModalType, selectedCalendarDay]);

  if (!isEventModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date || savedFlash) return;
    setSavedFlash(true);
    window.setTimeout(() => {
      addCalendarEvent({
        title: title.trim(),
        date,
        type: eventModalType,
        time: eventModalType === 'appuntamento' ? time : undefined,
        location: eventModalType === 'appuntamento' ? location : undefined,
        linkedPractice: eventModalType === 'scadenza' ? linkedPractice : undefined,
        reminder,
      });
    }, 350);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={closeEventModal}
    >
      <div
        className="w-full max-w-[640px] bg-white border border-[#e6e6e6] rounded-[32px] px-8 py-7 shadow-[0_20px_72px_rgba(0,0,0,0.18)] animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-[28px] font-semibold text-[#141414] leading-tight">
              Nuovo evento
            </h2>
            <p className="text-[16px] text-[#616161] mt-1">
              Aggiungi un impegno al tuo calendario.
            </p>
          </div>
          <button
            type="button"
            onClick={closeEventModal}
            className="w-10 h-10 rounded-full hover:bg-[#f5f5f5] flex items-center justify-center text-[#1a1a1a] cursor-pointer transition-colors"
            aria-label="Chiudi modale"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Type Switcher */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <button
            type="button"
            onClick={() => setEventModalType('appuntamento')}
            className={`h-12 rounded-full text-[16px] font-semibold transition-colors cursor-pointer ${
              eventModalType === 'appuntamento'
                ? 'bg-[#0f6b52] text-white'
                : 'bg-white border border-[#e0e0e0] text-[#1a1a1a] hover:bg-[#f7f7f7]'
            }`}
          >
            Appuntamento
          </button>
          <button
            type="button"
            onClick={() => setEventModalType('scadenza')}
            className={`h-12 rounded-full text-[16px] font-semibold transition-colors cursor-pointer ${
              eventModalType === 'scadenza'
                ? 'bg-[#0f6b52] text-white'
                : 'bg-white border border-[#e0e0e0] text-[#1a1a1a] hover:bg-[#f7f7f7]'
            }`}
          >
            Scadenza
          </button>
        </div>

        {/* Form Fields */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[15px] font-medium text-[#141414] mb-1.5">
              Titolo
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[16px] text-[#1f1f1f] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[15px] font-medium text-[#141414] mb-1.5">
                Data
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[16px] text-[#1f1f1f] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
              />
            </div>

            {eventModalType === 'appuntamento' ? (
              <div>
                <label className="block text-[15px] font-medium text-[#141414] mb-1.5">
                  Orario
                </label>
                <input
                  type="text"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[16px] text-[#1f1f1f] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[15px] font-medium text-[#141414] mb-1.5">
                  Durata
                </label>
                <input
                  type="text"
                  value="Tutto il giorno"
                  readOnly
                  className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[16px] text-[#616161] outline-none"
                />
              </div>
            )}
          </div>

          {eventModalType === 'appuntamento' ? (
            <div>
              <label className="block text-[15px] font-medium text-[#141414] mb-1.5">
                Luogo
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[16px] text-[#1f1f1f] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[15px] font-medium text-[#141414] mb-1.5">
                Pratica collegata
              </label>
              <input
                type="text"
                value={linkedPractice}
                onChange={(e) => setLinkedPractice(e.target.value)}
                className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[16px] text-[#1f1f1f] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
              />
            </div>
          )}

          <div>
            <label className="block text-[15px] font-medium text-[#141414] mb-1.5">
              Promemoria
            </label>
            <select
              value={reminder}
              onChange={(e) => setReminder(e.target.value)}
              className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[16px] text-[#1f1f1f] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
            >
              <option value="1 giorno prima">1 giorno prima</option>
              <option value="2 giorni prima">2 giorni prima</option>
              <option value="1 settimana prima">1 settimana prima</option>
              <option value="Il giorno stesso">Il giorno stesso</option>
            </select>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={closeEventModal}
              className="h-12 px-7 rounded-full border border-[#e0e0e0] bg-white text-[16px] font-semibold text-[#1a1a1a] hover:bg-[#f7f7f7] transition-colors cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={savedFlash}
              className="inline-flex items-center justify-center gap-2 h-12 px-8 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-[16px] font-semibold text-white transition-colors cursor-pointer"
            >
              {savedFlash ? (
                <>
                  <Check className="w-4 h-4" />
                  Salvato!
                </>
              ) : eventModalType === 'appuntamento' ? (
                'Salva appuntamento'
              ) : (
                'Salva scadenza'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
