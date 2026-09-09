export interface GeminiCallOptions {
  model?: string;
  contents: any;
  systemInstruction?: string;
  useSearchGrounding?: boolean;
  thinkingLevel?: 'HIGH' | 'LOW' | 'MINIMAL';
  responseMimeType?: string;
  responseSchema?: any;
  config?: any;
}

export interface GroundingSource {
  title?: string;
  uri: string;
}

export interface GeminiCallResult {
  text: string;
  modelUsed: string;
  sources?: GroundingSource[];
}

export async function generateWithGemini(options: GeminiCallOptions): Promise<GeminiCallResult> {
  const response = await fetch('/api/gemini/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(options),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `HTTP ${response.status}: Erro ao chamar a API Gemini`);
  }

  return response.json();
}
