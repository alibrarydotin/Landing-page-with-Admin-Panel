import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { type ChatChannel, useTeamChat } from '../context/TeamChatContext';
import {
  blobToDataUrl,
  formatSecondsClock,
  pickSupportedAudioMime,
} from '../utils/mediaTools';

const CHANNELS: { id: ChatChannel; label: string; icon: string }[] = [
  { id: 'all-team', label: 'All Team', icon: 'groups' },
  { id: 'owner-directives', label: 'Owner Directives', icon: 'campaign' },
  { id: 'kitchen-ops', label: 'Kitchen Ops', icon: 'skillet' },
  { id: 'pos-counter', label: 'POS Counter', icon: 'point_of_sale' },
  { id: 'catering-events', label: 'Catering & Events', icon: 'celebration' },
];

const MAX_VOICE_SECONDS = 25;

interface TeamChatPanelProps {
  initialChannel?: ChatChannel;
  heightClass?: string;
  onClose?: () => void;
}

export function TeamChatPanel({
  initialChannel = 'all-team',
  heightClass = 'h-[700px]',
  onClose,
}: TeamChatPanelProps) {
  const { firebaseUser, userProfile, isStoreOwner } = useAuth();
  const { staff, showToast } = useOms();
  const { messages, sendMessage, acknowledgeMessage, deleteMessage } = useTeamChat();

  const [activeChannel, setActiveChannel] = useState<ChatChannel>(initialChannel);
  const [chatSearch, setChatSearch] = useState('');
  const [directivesOnly, setDirectivesOnly] = useState(false);
  const [targetRecipient, setTargetRecipient] = useState('All Team');
  const [markAsDirective, setMarkAsDirective] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Voice Mail Recorder State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordedAudioData, setRecordedAudioData] = useState<string | null>(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveChannel(initialChannel);
  }, [initialChannel]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChannel]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (activeChannel !== 'all-team' && m.channel !== activeChannel) return false;
      if (directivesOnly && !m.isDirective) return false;
      if (chatSearch.trim()) {
        const q = chatSearch.toLowerCase();
        return (
          m.text.toLowerCase().includes(q) ||
          m.senderName.toLowerCase().includes(q) ||
          m.targetRecipient.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [messages, activeChannel, directivesOnly, chatSearch]);

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      secondsRef.current = 0;
      setRecordingSec(0);
      setRecordedAudioData(null);

      const mimeType = pickSupportedAudioMime();
      const options: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 24_000 }
        : { audioBitsPerSecond: 24_000 };
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        try {
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.length > 255_000) {
            setVoiceError('Voice note was too large — please keep voice notes under 20 seconds.');
            return;
          }
          setRecordedAudioData(dataUrl);
          setRecordedDurationSec(Math.max(1, secondsRef.current));
        } catch {
          setVoiceError('Could not process recorded voice mail.');
        }
      };

      recorder.start();
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setRecordingSec(secondsRef.current);
        if (secondsRef.current >= MAX_VOICE_SECONDS) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setVoiceError('Microphone access was blocked. Allow microphone permission to send voice mails.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() && !recordedAudioData) return;
    setSendingMsg(true);
    try {
      await sendMessage({
        channel: activeChannel,
        targetRecipient,
        isDirective: markAsDirective || activeChannel === 'owner-directives',
        text: chatInput.trim() || `Voice Mail (${formatSecondsClock(recordedDurationSec)})`,
        audioData: recordedAudioData ?? undefined,
        audioDurationSec: recordedAudioData ? recordedDurationSec : undefined,
      });
      setChatInput('');
      setRecordedAudioData(null);
      setRecordedDurationSec(0);
      setMarkAsDirective(false);
    } finally {
      setSendingMsg(false);
    }
  };

  const myLabel = userProfile?.displayName ?? firebaseUser?.email ?? firebaseUser?.uid ?? '';

  return (
    <section
      className={`rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden flex flex-col ${heightClass}`}
    >
      {/* Header */}
      <div className="p-gutter-lg border-b border-light-outline-variant/60 bg-light-primary text-light-on-primary flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-md bg-light-secondary text-light-on-secondary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              forum
            </span>
          </div>
          <div className="min-w-0">
            <h2 className="font-title text-title-md text-light-on-primary truncate">
              Team Chat, Voice Mail &amp; Owner Instructions
            </h2>
            <p className="font-body text-body-sm text-light-on-primary-container truncate">
              Live across all screens · Tap mic to record kitchen voice notes
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Team Chat drawer"
            className="p-1.5 rounded-md hover:bg-light-on-primary/15 text-light-on-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        )}
      </div>

      {/* Channel Tabs */}
      <div className="px-3 py-2 border-b border-light-outline-variant/50 bg-light-surface-container-low flex items-center gap-1.5 overflow-x-auto">
        {CHANNELS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => setActiveChannel(ch.id)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeChannel === ch.id
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              {ch.icon}
            </span>
            <span>{ch.label}</span>
          </button>
        ))}
      </div>

      {/* Search & Directives Filter */}
      <div className="px-3 py-2 border-b border-light-outline-variant/40 flex items-center gap-2">
        <div className="relative flex-1">
          <span className="material-symbols-outlined text-base text-light-outline absolute left-2.5 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="text"
            value={chatSearch}
            onChange={(e) => setChatSearch(e.target.value)}
            placeholder="Search chat records or voice instructions..."
            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
          />
        </div>
        <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={directivesOnly}
            onChange={(e) => setDirectivesOnly(e.target.checked)}
            className="w-3.5 h-3.5 accent-light-secondary"
          />
          <span>Directives</span>
        </label>
      </div>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto p-gutter-md flex flex-col gap-3 bg-light-surface">
        {filteredMessages.length === 0 ? (
          <div className="my-auto text-center py-8 px-4">
            <span className="material-symbols-outlined text-4xl text-light-outline mb-2">
              record_voice_over
            </span>
            <p className="font-title text-title-md text-light-on-surface">
              No messages in this channel yet
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Type a message or tap the microphone icon to send a quick voice note to Kitchen, POS, or All Team.
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const isMine = msg.senderUid === firebaseUser?.uid;
            const hasAcked = msg.acknowledgedBy.includes(myLabel);
            return (
              <div
                key={msg.id}
                className={`rounded-xl p-3 border ${
                  msg.isDirective
                    ? 'bg-[#FFF5F7] border-light-secondary/50'
                    : isMine
                      ? 'bg-light-surface-container-lowest border-light-primary/30'
                      : 'bg-light-surface-container-lowest border-light-outline-variant/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {msg.senderPhoto ? (
                      <img
                        src={msg.senderPhoto}
                        alt={msg.senderName}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-full object-cover border border-light-outline-variant/60 shrink-0"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-label text-xs shrink-0">
                        {msg.senderName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-label text-label-sm text-light-on-surface truncate">
                        {msg.senderName}{' '}
                        <span className="text-light-secondary font-normal">· {msg.senderRole}</span>
                      </p>
                      <p className="font-mono text-[10px] text-light-on-surface-variant">
                        To: {msg.targetRecipient} · {msg.createdAtLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {msg.isDirective && (
                      <span className="px-2 py-0.5 rounded bg-light-secondary text-light-on-secondary font-label text-[10px] uppercase tracking-wider">
                        Instruction
                      </span>
                    )}
                    {isStoreOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          void deleteMessage(msg.id);
                          showToast('Chat record removed');
                        }}
                        aria-label="Delete message"
                        className="p-0.5 text-light-outline hover:text-light-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm">delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {msg.text && (
                  <p className="font-body text-body-md text-light-on-surface mt-2 whitespace-pre-wrap leading-relaxed">
                    {msg.text}
                  </p>
                )}

                {msg.audioData && (
                  <div className="mt-2 p-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-lg text-light-secondary shrink-0"
                      aria-hidden="true"
                    >
                      graphic_eq
                    </span>
                    <audio controls src={msg.audioData} className="w-full h-8" preload="metadata" />
                    {typeof msg.audioDurationSec === 'number' && msg.audioDurationSec > 0 && (
                      <span className="font-mono text-[11px] text-light-on-surface-variant shrink-0">
                        {formatSecondsClock(msg.audioDurationSec)}
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-2 pt-2 border-t border-light-outline-variant/30 flex items-center justify-between gap-2">
                  <span className="font-body text-[11px] text-light-on-surface-variant">
                    {msg.acknowledgedBy.length > 0
                      ? `Acknowledged by: ${msg.acknowledgedBy.join(', ')}`
                      : 'Waiting for team acknowledgment'}
                  </span>
                  {!isMine && (
                    <button
                      type="button"
                      disabled={hasAcked}
                      onClick={() => {
                        void acknowledgeMessage(msg);
                        showToast('Message acknowledged');
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-[11px] cursor-pointer ${
                        hasAcked
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container hover:bg-light-primary hover:text-light-on-primary text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-xs">done_all</span>
                      <span>{hasAcked ? 'Acknowledged' : 'Acknowledge'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Composer with Voice Mail Recorder */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-light-outline-variant/60 bg-light-surface-container-lowest flex flex-col gap-2"
      >
        {voiceError && (
          <div className="px-2.5 py-1.5 rounded bg-light-error-container text-light-on-error-container text-xs flex items-center justify-between gap-2">
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              className="font-label text-xs cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {isRecording && (
          <div className="px-3 py-2 rounded-lg bg-[#FFF5F7] border border-light-secondary/50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-light-secondary font-label text-label-sm">
              <span className="material-symbols-outlined text-base">mic</span>
              <span>
                Recording Voice Mail... {formatSecondsClock(recordingSec)} /{' '}
                {formatSecondsClock(MAX_VOICE_SECONDS)}
              </span>
            </div>
            <button
              type="button"
              onClick={stopRecording}
              className="px-3 py-1 rounded-full bg-light-secondary text-light-on-secondary font-label text-xs cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {recordedAudioData && !isRecording && (
          <div className="px-2.5 py-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 flex items-center gap-2">
            <audio controls src={recordedAudioData} className="flex-1 h-8" />
            <span className="font-mono text-[11px] text-light-primary shrink-0">
              {formatSecondsClock(recordedDurationSec)}
            </span>
            <button
              type="button"
              onClick={() => {
                setRecordedAudioData(null);
                setRecordedDurationSec(0);
              }}
              aria-label="Discard voice mail"
              className="p-1 rounded text-light-error hover:bg-light-error-container/40 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">delete</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-label text-[11px] text-light-on-surface-variant">To:</span>
            <select
              aria-label="Select chat recipient"
              value={targetRecipient}
              onChange={(e) => setTargetRecipient(e.target.value)}
              className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
            >
              <option value="All Team">All Team</option>
              <option value="Outlet Manager">Outlet Manager</option>
              <option value="Kitchen Lead">Kitchen Lead</option>
              <option value="POS Cashier">POS Cashier</option>
              {staff.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={markAsDirective}
              onChange={(e) => setMarkAsDirective(e.target.checked)}
              className="w-3.5 h-3.5 accent-light-secondary"
            />
            <span>Owner Instruction</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (isRecording) {
                stopRecording();
              } else {
                void startRecording();
              }
            }}
            title={isRecording ? 'Stop recording voice mail' : 'Record Voice Mail for Kitchen / Team'}
            aria-label={isRecording ? 'Stop voice recording' : 'Record voice mail'}
            className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer ${
              isRecording
                ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                : 'bg-light-surface-container-low border-light-outline-variant text-light-primary hover:bg-light-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              {isRecording ? 'stop_circle' : 'mic'}
            </span>
          </button>

          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={
              recordedAudioData
                ? 'Optional caption for voice mail...'
                : 'Type instruction or tap mic for voice mail...'
            }
            className="flex-1 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
          />

          <button
            type="submit"
            disabled={sendingMsg || isRecording || (!chatInput.trim() && !recordedAudioData)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-50 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              send
            </span>
            <span>Send</span>
          </button>
        </div>
      </form>
    </section>
  );
}
