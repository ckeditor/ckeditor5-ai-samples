import { createAssistant, type AssistantFeed } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { listenToSteps, sendMessage, type Access, type ChatResponse } from './api.js';

/**
 * Assistant panel scoped to the current user's team sections, streaming live steps over SSE.
 */
export class ReportAssistant {
  private readonly access: Access;
  private conversationId?: string;

  constructor(access: Access) {
    this.access = access;
  }

  mount(container: HTMLElement): void {
    const { user, sections, editableSectionIds } = this.access;
    const mine = sections.filter(section => editableSectionIds.includes(section.id));

    createAssistant(container, {
      title: `${user.name.split(' ')[0]}'s assistant`,
      scope: `Edits only ${mine.map(section => section.title.split('.')[0]).join(', ')} · as suggestions`,
      placeholder: 'Ask the assistant to change your sections',
      send: userMsg => this.send(userMsg),
      showReply: (reply, feed) => this.showReply(reply, feed),
      listenToSteps: onStep => listenToSteps(user.id, onStep),
    });
  }

  private async send(userMsg: string): Promise<ChatResponse> {
    const reply = await sendMessage({
      conversationId: this.conversationId,
      userId: this.access.user.id,
      userMsg,
    });

    this.conversationId = reply.conversationId;

    return reply;
  }

  private showReply(reply: ChatResponse, feed: AssistantFeed): 'done' | 'rejected' {
    const rejected = Boolean(reply.rejectedSections?.length);

    feed.addReply(reply.assistantMsg);

    if (rejected) {
      feed.addError(`Nothing reached the report: the edits touched ${reply.rejectedSections!.join(', ')}.`);
    } else if (reply.edited) {
      feed.addNotice('The changes are in the report as suggestions. Accept or reject them in the text.');
    }

    if (reply.processingError) {
      feed.addError(reply.processingError);
    }

    return rejected ? 'rejected' : 'done';
  }
}
