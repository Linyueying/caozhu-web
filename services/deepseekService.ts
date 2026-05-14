import { AIMode } from "../types";

declare const __DEEPSEEK_API_KEY__: string;
declare const __DEEPSEEK_API_BASE_URL__: string;
declare const __DEEPSEEK_MODEL__: string;

const apiKey = __DEEPSEEK_API_KEY__ || '';
const baseUrl = __DEEPSEEK_API_BASE_URL__ || 'https://api.deepseek.com';
const modelName = __DEEPSEEK_MODEL__ || 'deepseek-v4-flash';

console.log(`[DeepSeek Service] Initializing... API key present: ${!!apiKey}, BaseURL: ${baseUrl}, Model: ${modelName}`);

const buildPrompt = (input: string, mode: AIMode) => {
  let systemInstruction = "";
  let promptPrefix = "请分析以下文本：\n\n";

  switch (mode) {
    case AIMode.SUMMARY:
      systemInstruction = `你是一位专业的文学编辑。
      请对用户提供的文章或活动内容进行【内容概述】。
      要求：语言简练、客观，概括核心事件或情感脉络，字数控制在 100 字以内。`;
      break;

    case AIMode.KEYPOINTS:
      systemInstruction = `你是一位逻辑清晰的分析师。
      请对用户提供的文本进行【要点总结】。
      要求：
      1. 使用列表形式（Markdown）列出 3-5 个关键信息点或核心思想。
      2. 提炼精准，直击重点。`;
      break;

    case AIMode.ANALYSIS:
      systemInstruction = `你是一位深沉的文学评论家。
      请对用户提供的文本进行【文学赏析】。
      要求：
      1. 分析修辞手法、情感基调、语言风格。
      2. 挖掘文字背后的深层含义。
      3. 语言优美，具有感染力，字数 200 字左右。`;
      break;

    case AIMode.RECOMMENDATION:
      systemInstruction = `你是一位博学的文学荐书人。
      请根据用户的心情或描述，推荐 1-2 部合适的文学作品（书籍、诗歌或散文），并简要说明推荐理由。
      要求：
      1. 语气温柔治愈，如同老友交谈。
      2. 推荐理由要能触动人心，与用户的心情产生共鸣。
      3. 字数控制在 200 字以内。`;
      promptPrefix = "用户的心情或描述：\n\n";
      break;
  }

  return {
    systemInstruction,
    userContent: `${promptPrefix}${input}`,
  };
};

const parseStreamLine = (line: string): string | null => {
  if (!line.startsWith('data:')) return null;

  const data = line.slice(5).trim();
  if (!data || data === '[DONE]') return null;

  try {
    const parsed = JSON.parse(data);
    return parsed.choices?.[0]?.delta?.content ?? null;
  } catch (error) {
    console.warn('[DeepSeek Service] Failed to parse stream chunk:', data, error);
    return null;
  }
};

const getFriendlyErrorMessage = (error: unknown) => {
  if (!apiKey) {
    return 'DeepSeek API Key 未配置。请在 GitHub Actions Secrets 中添加 DEEPSEEK_API_KEY，或保留旧的 API_KEY Secret 作为兼容回退。';
  }

  if (error instanceof TypeError) {
    return 'DeepSeek 请求失败。请检查浏览器控制台是否存在 CORS/网络错误；如果 DeepSeek 禁止浏览器直连，需要改用后端或代理转发。';
  }

  return error instanceof Error ? error.message : 'DeepSeek 服务暂时不可用，请稍后再试。';
};

export const generateLiteraryContent = async (
  input: string,
  mode: AIMode,
  onStream: (text: string, isComplete: boolean) => void
): Promise<string> => {
  if (!apiKey) {
    const message = getFriendlyErrorMessage(new Error('Missing API key'));
    console.error("[DeepSeek Service] ❌ Error:", message);
    throw new Error(message);
  }

  const { systemInstruction, userContent } = buildPrompt(input, mode);

  console.log(`[DeepSeek Service] 🚀 Starting generation. Mode: ${mode}, Model: ${modelName}`);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userContent },
        ],
        thinking: { type: 'disabled' },
        stream: true,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DeepSeek API request failed (${response.status}): ${errorText}`);
    }

    if (!response.body) {
      throw new Error('DeepSeek API response did not include a stream body.');
    }

    console.log("[DeepSeek Service] 🟢 Connection established. Stream started.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const text = parseStreamLine(line.trim());
        if (text) {
          fullText += text;
          onStream(fullText, false);
        }
      }
    }

    const remainingText = parseStreamLine(buffer.trim());
    if (remainingText) {
      fullText += remainingText;
      onStream(fullText, false);
    }

    console.log("[DeepSeek Service] ✅ Stream complete. Total length:", fullText.length);
    onStream(fullText, true);
    return fullText;
  } catch (error) {
    const message = getFriendlyErrorMessage(error);
    console.error("[DeepSeek Service] 🔴 API Error Details:", error);
    throw new Error(message);
  }
};
