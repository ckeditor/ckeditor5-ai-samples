import { listenToSteps as listenToStepStream, type Step } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

export type User = { id: string; name: string; team: string; role: string };

export type Section = { id: string; title: string; owner: string; readOnly: boolean };

export type Access = { user: User; editableSectionIds: string[]; sections: Section[] };

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  users: User[];
};

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  edited: boolean;
  rejectedSections?: string[];
  processingError?: string;
};

export function getPageConfig(): Promise<PageConfig> {
  return requestJson('/config');
}

export function getAccess(userId: string): Promise<Access> {
  return requestJson(`/me?user=${encodeURIComponent(userId)}`);
}

export function sendMessage(request: { conversationId?: string; userId: string; userMsg: string }): Promise<ChatResponse> {
  return requestJson('/chat', { method: 'POST', body: request });
}

export function listenToSteps(userId: string, onStep: (step: Step) => void): void {
  listenToStepStream(`/steps?user=${encodeURIComponent(userId)}`, onStep);
}
