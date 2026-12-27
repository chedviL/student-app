import { supabase } from "../lib/supabaseClient";

export type AIChatRole = "user" | "assistant";

export interface AIChatMessage {
  role: AIChatRole;
  content: string;
}

export interface AIChatResponse {
  answer: string;
}

export async function askInstitutionAI(
  messages: AIChatMessage[],
): Promise<AIChatResponse> {
  const trimmed = messages
    .filter((message) => message.content.trim())
    .slice(-12)
    .map((message) => ({
      role: message.role,
      content: message.content.trim(),
    }));

  if (trimmed.length === 0) {
    throw new Error("יש לכתוב שאלה לעוזר.");
  }

  const { data, error } = await supabase.functions.invoke("ai-assistant", {
    body: { messages: trimmed },
  });

  if (error) {
    // the server explains the problem in the response body; error.message is a generic English line
    const response = (error as { context?: unknown }).context;
    const body = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(typeof body?.error === "string" ? body.error : "לא ניתן היה לפנות לעוזר ה-AI. בדקו את החיבור ונסו שוב.");
  }

  if (!data || typeof data.answer !== "string") {
    throw new Error("התקבלה תשובה לא תקינה משירות ה-AI.");
  }

  return { answer: data.answer };
}
