/**
 * Farm Assistant API — /api/v1/assistant (Backend_Node_legacy/routes/assistant.js).
 */
import { nodeApi } from './api';

export interface MachineItem {
    id: string;
    name: string;
    category: string;
    dailyRate: number;
    place: string;
    image: string | null;
    rating: number | null;
}

export interface BookingItem {
    id: string;
    machine: string;
    startDate: string;
    endDate: string;
    status: string;
    total: number | null;
    renter?: string | null;
}

export type ConfirmKind = 'book' | 'cancel' | 'accept' | 'decline';

export type AssistantCard =
    | { type: 'equipment'; items: MachineItem[] }
    | {
          type: 'quote';
          equipmentId: string;
          machine: string;
          startDate: string;
          endDate: string;
          days: number;
          total: number;
          deposit: number;
          available: boolean;
      }
    | { type: 'bookings'; role: 'renter' | 'owner'; items: BookingItem[] }
    | {
          type: 'weather';
          place: string;
          temp: number | null;
          sky: string;
          humidity: number | null;
          wind: number | null;
          days: { date: string; sky: string; max: number; min: number; rain: number }[];
      }
    | {
          type: 'confirm';
          kind: ConfirmKind;
          confirmId: string;
          machine: string;
          place?: string;
          startDate: string;
          endDate: string;
          days?: number;
          total: number | null;
          deposit?: number;
          paymentMethod?: 'cod' | 'razorpay';
          deliveryMode?: 'pickup' | 'delivery';
          status?: string;
          renter?: string | null;
      };

/** The conversation as the server last returned it; sent back unchanged with the next request. */
export interface AssistantState {
    v: string;
    messages: unknown[];
    // The change waiting for a tap: the card id, and the tool and input the server runs on Confirm.
    pending: { id: string; tool: string; input?: Record<string, unknown> } | null;
}

export interface AssistantReply {
    reply: string;
    cards: AssistantCard[];
    action: { type: 'navigate'; href: string } | null;
    state: AssistantState | null;
    refused?: boolean;
    /** After a tap on a confirmation card: whether the change was made. */
    outcome?: 'done' | 'failed' | 'dismissed' | null;
}

/** What a confirmation card shows once it is no longer waiting for a tap. */
export type CardStatus = 'confirming' | 'done' | 'failed' | 'dismissed' | 'closed';

export interface AssistantContext {
    page?: string;
    speechLang?: string;
    appLang?: string;
    typed?: boolean;
    coords?: { lat: number; lng: number };
}

export interface AssistantRequest {
    input?: string;
    confirm?: { id: string; approve: boolean };
    state: AssistantState | null;
    context: AssistantContext;
}

export const assistantApi = {
    status: () => nodeApi.get<{ enabled: boolean }>('/assistant/status'),
    chat: (body: AssistantRequest) => nodeApi.post<AssistantReply>('/assistant/chat', body),
};

/** The language the person last chose to speak in (localStorage); falls back to the app language. */
export const SPEECH_LANG_KEY = 'farmrent.assistant.speechLang';

let enabledCheck: Promise<boolean> | null = null;

/** Whether the server has the assistant switched on. Asked once per page load; a failed check is retried next time. */
export function assistantEnabled(): Promise<boolean> {
    enabledCheck ??= assistantApi
        .status()
        .then((s) => Boolean(s?.enabled))
        .catch(() => {
            enabledCheck = null;
            return false;
        });
    return enabledCheck;
}

// ── Opening the assistant from elsewhere on the page (the home page search bar) ──

/** `listen`: open and start listening at once. `input`: open and ask this typed question. */
export interface AskAssistant {
    listen?: boolean;
    input?: string;
}

const ASK_EVENT = 'farmrent:assistant-ask';

export function askAssistant(ask: AskAssistant = {}) {
    window.dispatchEvent(new CustomEvent<AskAssistant>(ASK_EVENT, { detail: ask }));
}

export function onAskAssistant(handler: (ask: AskAssistant) => void): () => void {
    const listener = (e: Event) => handler((e as CustomEvent<AskAssistant>).detail ?? {});
    window.addEventListener(ASK_EVENT, listener);
    return () => window.removeEventListener(ASK_EVENT, listener);
}
