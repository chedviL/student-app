import { createClient } from "npm:@supabase/supabase-js@2";
import { systemPrompt } from "./prompt.ts";
import { runTool, ToolInputError, tools, type Db } from "./tools.ts";

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type Message = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
};

const MODEL = "gpt-4.1";
const MAX_STEPS = 8;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

async function askModel(messages: Message[], toolChoice: "required" | "auto" | "none"): Promise<Message> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL, temperature: 0, store: false, messages, tools, tool_choice: toolChoice,
    }),
    signal: AbortSignal.timeout(40_000),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error?.message ?? `OpenAI request failed (${response.status})`);
  const message = payload?.choices?.[0]?.message;
  if (!message) throw new Error("OpenAI returned no message");
  return message;
}

async function callTool(db: Db, call: ToolCall): Promise<Message> {
  let result: unknown;
  try {
    result = await runTool(db, call.function.name, JSON.parse(call.function.arguments || "{}"));
  } catch (error) {
    console.error("ai-assistant tool:", call.function.name, error);
    result = { error: error instanceof ToolInputError || error instanceof SyntaxError ? error.message : "קריאת הנתון נכשלה" };
  }
  return { role: "tool", tool_call_id: call.id, content: JSON.stringify(result) };
}

/** The conversation as sent by the page: only user/assistant text, the last 12 messages. */
function readConversation(body: unknown): Message[] {
  const list = (body as { messages?: unknown })?.messages;
  return (Array.isArray(list) ? list : [])
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 2000) }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    // the caller's own login: the assistant sees only what this person may see
    const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(authorization.replace(/^Bearer /, ""));
    if (error || !data.user) return json(401, { error: "החיבור פג. יש להתחבר מחדש." });

    const conversation = readConversation(await req.json().catch(() => null));
    if (!conversation.length) return json(400, { error: "לא התקבלה שאלה." });

    const today = new Date().toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem" });
    const messages: Message[] = [{ role: "system", content: systemPrompt(today) }, ...conversation];

    for (let step = 1; step <= MAX_STEPS; step += 1) {
      // First step: the AI must look something up, or state that no data is needed. Left to
      // itself it sometimes answered a follow-up question with an invented detail.
      // Last step: it must answer, so a long search never ends with nothing.
      const reply = await askModel(messages, step === 1 ? "required" : step < MAX_STEPS ? "auto" : "none");
      messages.push(reply);
      if (!reply.tool_calls?.length) {
        const answer = (reply.content ?? "").trim();
        if (!answer) throw new Error("empty answer");
        return json(200, { answer });
      }
      messages.push(...await Promise.all(reply.tool_calls.map((c) => callTool(supabase as unknown as Db, c))));
    }
    throw new Error("no answer");
  } catch (error) {
    console.error("ai-assistant:", error);
    return json(500, { error: "העוזר לא הצליח לענות כרגע. נסו שוב בעוד רגע." });
  }
});
