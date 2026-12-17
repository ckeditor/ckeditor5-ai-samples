import { signToolkitToken, toolkitUrl, type CoauthorEnvironment } from 'ckeditor5-ai-samples-shared/backend/coauthor-rest';

const ADMIN_CLAIMS = { auth: { toolkit: { permissions: ['toolkit:admin'], documents: { '*': {} } } } };

export class CustomSkills {
  private readonly environment: CoauthorEnvironment;

  constructor(environment: CoauthorEnvironment) {
    this.environment = environment;
  }

  async upload(name: string, file: string): Promise<void> {
    const form = new FormData();
    form.append('files', new File([file], 'SKILL.md', { type: 'text/markdown' }));

    const response = await fetch(`${toolkitUrl(this.environment)}/skills/${name}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${await signToolkitToken(this.environment, ADMIN_CLAIMS, 'skill-uploader')}` },
      body: form,
    });

    if (!response.ok) {
      throw new Error(`The upload of the skill ${name} answered ${response.status}: ${await response.text()}`);
    }
  }
}
