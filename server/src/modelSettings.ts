import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface ModelSettings {
  provider: string;
  modelName: string;
  baseURL: string;
  apiKey: string;
  adapt: string;
  maxTokens: number;
  contextLength: number;
}

export function getModelSettingsPath(): string {
  return path.resolve(__dirname, '../model-config.json');
}

export function loadModelSettings(): ModelSettings | null {
  try {
    const data = JSON.parse(fs.readFileSync(getModelSettingsPath(), 'utf8')) as ModelSettings;
    return data.modelName ? data : null;
  } catch {
    return null;
  }
}

export function saveModelSettings(settings: ModelSettings): void {
  const file = getModelSettingsPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2), { mode: 0o600 });
}

export function toModelId(settings: ModelSettings): string {
  return `${settings.modelName}[${settings.provider}]`;
}

export function toPublicModelSettings(settings: ModelSettings) {
  return {
    provider: settings.provider,
    modelName: settings.modelName,
    baseURL: settings.baseURL,
    adapt: settings.adapt,
    maxTokens: settings.maxTokens,
    contextLength: settings.contextLength,
    hasApiKey: Boolean(settings.apiKey),
  };
}
