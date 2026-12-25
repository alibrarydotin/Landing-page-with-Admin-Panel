import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  arrayUnion,
  collection,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import {
  deleteDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import { useAuth } from './AuthContext';
import { db, handleFirestoreError, isQuotaExceededError, OperationType } from '../firebase';

export type ChatChannel =
  | 'all-team'
  | 'owner-directives'
  | 'kitchen-ops'
  | 'pos-counter'
  | 'catering-events';

export interface TeamChatMessage {
  id: string;
  channel: ChatChannel;
  senderUid: string;
  senderName: string;
  senderRole: string;
  senderPhoto?: string;
  targetRecipient: string;
  isDirective: boolean;
  text: string;
  audioData?: string;
  audioDurationSec?: number;
  acknowledgedBy: string[];
  createdAtLabel: string;
}

interface SendMessageInput {
  channel: ChatChannel;
  targetRecipient: string;
  isDirective: boolean;
  text: string;
  audioData?: string;
  audioDurationSec?: number;
}

interface TeamChatContextValue {
  messages: TeamChatMessage[];
  pendingDirectivesForMe: TeamChatMessage[];
  quickChatOpen: boolean;
  setQuickChatOpen: (open: boolean) => void;
  quickChatChannel: ChatChannel;
  setQuickChatChannel: (ch: ChatChannel) => void;
  sendMessage: (input: SendMessageInput) => Promise<void>;
  acknowledgeMessage: (msg: TeamChatMessage) => Promise<void>;
  deleteMessage: (msgId: string) => Promise<void>;
}

const TeamChatContext = createContext<TeamChatContextValue | null>(null);

export function TeamChatProvider({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, userProfile, isAuthorizedAdmin } = useAuth();
  const [messages, setMessages] = useState<TeamChatMessage[]>([]);
  const [quickChatOpen, setQuickChatOpen] = useState(false);
  const [quickChatChannel, setQuickChatChannel] = useState<ChatChannel>('all-team');

  const firebaseUid = firebaseUser?.uid ?? '';

  useEffect(() => {
    if (!authReady || !firebaseUid || !isAuthorizedAdmin) {
      setMessages([]);
      return;
    }

    const q = query(collection(db, 'teamMessages'), orderBy('createdAt', 'desc'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: TeamChatMessage[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt as { toDate?: () => Date } | undefined;
            return {
              id: d.id,
              channel: (data.channel as ChatChannel) ?? 'all-team',
              senderUid: String(data.senderUid ?? ''),
              senderName: String(data.senderName ?? 'Team Member'),
              senderRole: String(data.senderRole ?? 'Staff'),
              senderPhoto: data.senderPhoto ? String(data.senderPhoto) : undefined,
              targetRecipient: String(data.targetRecipient ?? 'All Team'),
              isDirective: Boolean(data.isDirective),
              text: String(data.text ?? ''),
              audioData: data.audioData ? String(data.audioData) : undefined,
              audioDurationSec:
                typeof data.audioDurationSec === 'number' ? data.audioDurationSec : undefined,
              acknowledgedBy: Array.isArray(data.acknowledgedBy)
                ? (data.acknowledgedBy as string[])
                : [],
              createdAtLabel: ts?.toDate
                ? ts.toDate().toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Just now',
            };
          })
          .reverse();
        setMessages(list);
      },
      (err) => {
        if (isQuotaExceededError(err)) {
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'teamMessages');
      }
    );
    return unsub;
  }, [authReady, firebaseUid, isAuthorizedAdmin]);

  const myLabel = userProfile?.displayName ?? firebaseUser?.email ?? firebaseUser?.uid ?? '';
  const myRole = userProfile?.role ?? '';

  // Directives relevant to the current signed-in admin/staff that are not yet acknowledged
  const pendingDirectivesForMe = useMemo(() => {
    if (!firebaseUser) return [];
    return messages
      .filter((m) => {
        if (!m.isDirective) return false;
        if (m.acknowledgedBy.includes(myLabel)) return false;
        const target = m.targetRecipient.toLowerCase();
        const matchesMe =
          target === 'all team' ||
          target === myRole.toLowerCase() ||
          target === myLabel.toLowerCase() ||
          m.senderUid === firebaseUser.uid;
        // Don't nag the sender with their own unacknowledged banner unless they want to view it in chat
        if (m.senderUid === firebaseUser.uid) return false;
        return matchesMe;
      })
      .reverse();
  }, [messages, firebaseUser, myLabel, myRole]);

  const sendMessage = useCallback(
    async (input: SendMessageInput) => {
      if (!firebaseUser) return;
      const trimmed = input.text.trim();
      const safeText = trimmed || (input.audioData ? 'Voice Mail Message' : '');
      if (!safeText) return;

      const msgId = `msg_${Date.now()}_${firebaseUser.uid.slice(0, 6)}`;
      const path = `teamMessages/${msgId}`;
      const payload: Record<string, unknown> = {
        channel: input.channel,
        senderUid: firebaseUser.uid,
        senderName: (userProfile?.displayName ?? firebaseUser.email ?? 'Admin').slice(0, 120),
        senderRole: (userProfile?.role ?? 'Staff').slice(0, 60),
        targetRecipient: input.targetRecipient.slice(0, 120),
        isDirective: input.isDirective || input.channel === 'owner-directives',
        text: safeText.slice(0, 2000),
        acknowledgedBy: [],
        createdAt: serverTimestamp(),
      };
      if (userProfile?.photoURL && userProfile.photoURL.length <= 120_000) {
        payload.senderPhoto = userProfile.photoURL;
      }
      if (input.audioData && input.audioData.length <= 260_000) {
        payload.audioData = input.audioData;
        payload.audioDurationSec = Math.min(60, Math.max(0, Math.round(input.audioDurationSec ?? 0)));
      }

      try {
        await setDoc(doc(db, 'teamMessages', msgId), payload);
      } catch (err) {
        if (!isQuotaExceededError(err)) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [firebaseUser, userProfile]
  );

  const acknowledgeMessage = useCallback(
    async (msg: TeamChatMessage) => {
      if (!firebaseUser || !myLabel) return;
      if (msg.acknowledgedBy.includes(myLabel)) return;
      const path = `teamMessages/${msg.id}`;
      try {
        await updateDoc(doc(db, 'teamMessages', msg.id), {
          acknowledgedBy: arrayUnion(myLabel),
        });
      } catch (err) {
        if (!isQuotaExceededError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [firebaseUser, myLabel]
  );

  const deleteMessage = useCallback(async (msgId: string) => {
    const path = `teamMessages/${msgId}`;
    try {
      await deleteDoc(doc(db, 'teamMessages', msgId));
    } catch (err) {
      if (!isQuotaExceededError(err)) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    }
  }, []);

  return (
    <TeamChatContext.Provider
      value={{
        messages,
        pendingDirectivesForMe,
        quickChatOpen,
        setQuickChatOpen,
        quickChatChannel,
        setQuickChatChannel,
        sendMessage,
        acknowledgeMessage,
        deleteMessage,
      }}
    >
      {children}
    </TeamChatContext.Provider>
  );
}

export function useTeamChat() {
  const ctx = useContext(TeamChatContext);
  if (!ctx) throw new Error('useTeamChat must be used inside TeamChatProvider');
  return ctx;
}
