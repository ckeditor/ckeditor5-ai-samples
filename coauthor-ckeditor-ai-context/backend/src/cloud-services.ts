import { callCloudServicesApi, type CloudServicesApiConfig } from 'ckeditor5-ai-samples-shared/backend/cloud-services';
import {
  createCoauthorRequest,
  signToolkitToken,
  type CoauthorActor,
  type CoauthorEnvironment,
  type CoauthorRequest,
} from 'ckeditor5-ai-samples-shared/backend/coauthor-rest';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { WorkspaceDocument } from './types.js';

export type DocumentStoreConfig = CloudServicesApiConfig & {
  accessKey: string;
  bundleVersion: string;
  reviewer: CoauthorActor;
};

type CommentsResult = { threads: Array<{ accepted: boolean; threadId?: string }> };

const REVIEWER_PERMISSIONS = ['sessions:open', 'sessions:tools', 'sessions:apply', 'sessions:close'];

export class DocumentStore {
  private readonly api: CloudServicesApiConfig;
  private readonly bundleVersion: string;
  private readonly reviewer: CoauthorActor;
  private readonly coauthor: CoauthorEnvironment;

  constructor({ accessKey, bundleVersion, reviewer, ...api }: DocumentStoreConfig) {
    this.api = api;
    this.bundleVersion = bundleVersion;
    this.reviewer = reviewer;
    this.coauthor = { url: api.url, environmentId: api.environmentId, accessKey };
  }

  async create(documents: readonly WorkspaceDocument[]): Promise<void> {
    const claims = {
      auth: { toolkit: { permissions: REVIEWER_PERMISSIONS, documents: Object.fromEntries(documents.map(document => [document.id, {}])) } },
    };
    const send = createCoauthorRequest(this.coauthor, () => signToolkitToken(this.coauthor, claims, 'document-store'));

    for (const document of documents) {
      await this.remove(document.id);
      await this.call('POST', '/collaborations', { document_id: document.id, bundle_version: this.bundleVersion, data: document.html });

      if (document.comments.length) {
        await this.addComments(send, document);
      }
    }

    logFlow('Documents created in Cloud Services', { Documents: documents.map(document => document.id).join(', ') });
  }

  private async addComments(send: CoauthorRequest, document: WorkspaceDocument): Promise<void> {
    const session = await send<{ id: string }>('POST', '/sessions', {
      target: { type: 'live', documentId: document.id, bundleVersion: this.bundleVersion },
      actor: this.reviewer,
      mode: 'suggest',
      applyOn: 'everyWrite',
    });
    const tool = `/sessions/${session.id}/tools/editComments`;

    try {
      const added = await send<CommentsResult>('POST', tool, {
        newThreads: document.comments.map(({ text, comment }) => ({ text, comment })),
      });
      const resolve = document.comments.flatMap((comment, index) => {
        const threadId = added.threads[index]?.threadId;

        return comment.resolved && threadId ? [threadId] : [];
      });

      if (added.threads.some(thread => !thread.accepted)) {
        throw new Error(`Coauthor did not add every comment to ${document.id}: ${JSON.stringify(added.threads)}`);
      }

      await send<CommentsResult>('POST', tool, { resolve });
    } finally {
      await send<void>('POST', `/sessions/${session.id}/close`);
    }
  }

  private async remove(documentId: string): Promise<void> {
    const id = encodeURIComponent(documentId);

    await this.call('DELETE', `/collaborations/${id}?force=true&wait=true`);
    await this.call('DELETE', `/storage/${id}`);
  }

  private async call(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<void> {
    const response = await callCloudServicesApi(this.api, method, path, body);

    if (method === 'DELETE' && response.status === 404) {
      return;
    }

    if (!response.ok) {
      throw new Error(`Cloud Services ${method} ${path} failed (HTTP ${response.status}): ${await response.text()}`);
    }
  }
}
