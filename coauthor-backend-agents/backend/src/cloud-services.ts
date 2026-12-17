import { callCloudServicesApi, type CloudServicesApiConfig } from 'ckeditor5-ai-samples-shared/backend/cloud-services';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { PolicyDocument } from './types.js';

export type PolicyStoreConfig = CloudServicesApiConfig & {
  /** The editor bundle that Cloud Services loads the documents with. */
  bundleVersion: string;
};

/**
 * The documents of the job in Cloud Services, through its REST API, signed with the API secret.
 *
 * The job works on documents that nobody has open, so the backend creates them itself. In your application, the
 * documents are there already.
 */
export class PolicyStore {
  private readonly api: CloudServicesApiConfig;
  private readonly bundleVersion: string;

  constructor({ bundleVersion, ...api }: PolicyStoreConfig) {
    this.api = api;
    this.bundleVersion = bundleVersion;
  }

  /** Creates each document again from its first text, so every run of the job starts from the same policies. */
  async reset(documents: readonly PolicyDocument[]): Promise<void> {
    for (const document of documents) {
      await this.remove(document.id);
      await this.call('POST', '/collaborations', { document_id: document.id, bundle_version: this.bundleVersion, data: document.html });
    }

    logFlow('Policies created in Cloud Services', { Documents: documents.map(document => document.id).join(', ') });
  }

  // Removes the document with its suggestions and comments. A document that is not there (HTTP 404) is fine.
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
