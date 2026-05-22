import { Router } from "express";
import axios from "axios";
import OpenAI from "openai";
import { logger } from "../lib/logger";

const router = Router();

const PUBLER_API_KEY = process.env.PUBLER_API_KEY;
const PUBLER_WORKSPACE_ID = process.env.PUBLER_WORKSPACE_ID;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const publerAPI = axios.create({
  baseURL: "https://app.publer.com/api/v1",
  headers: {
    Authorization: `Bearer-API ${PUBLER_API_KEY}`,
    "Publer-Workspace-Id": PUBLER_WORKSPACE_ID,
    "Content-Type": "application/json",
  },
});

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL || undefined,
});

const tools: OpenAI.Chat.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "get_user_info",
      description:
        "Get the current Publer user's profile information including name, email, plan type, and their workspace details. Use when the user asks who they are, their account info, or workspace info.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_social_accounts",
      description:
        "Get all social media accounts connected to this Publer workspace. Returns each account's ID, name, platform type, username, and follower count. Always call this before schedule_post to get valid account IDs.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "schedule_post",
      description:
        "Create and schedule (or immediately publish) a post to one or more social media accounts on Publer. If the user has not specified account IDs, first call get_social_accounts. Convert relative times like 'tomorrow at 9 AM' to ISO8601 UTC. If no time given, publish immediately by omitting scheduled_at.",
      parameters: {
        type: "object",
        properties: {
          text: {
            type: "string",
            description: "The full text content of the post",
          },
          account_ids: {
            type: "array",
            items: { type: "string" },
            description:
              "Array of Publer account IDs to publish to. Get these from get_social_accounts.",
          },
          scheduled_at: {
            type: "string",
            description:
              "Optional. ISO8601 UTC datetime string. Example: 2026-05-24T09:00:00Z. Omit entirely to publish immediately.",
          },
        },
        required: ["text", "account_ids"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_posts",
      description:
        "List posts from Publer filtered by their status. Use 'scheduled' to see upcoming queued posts, 'published' for already-posted content, 'draft' for saved drafts.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["scheduled", "published", "draft"],
            description: "Filter by post status",
          },
          limit: {
            type: "number",
            description: "Max number of posts to return. Default 10, max 50.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_post_insights",
      description:
        "Get detailed performance analytics for a specific post including reach, impressions, likes, comments, shares, and clicks.",
      parameters: {
        type: "object",
        properties: {
          post_id: {
            type: "string",
            description: "The Publer post ID to get insights for",
          },
        },
        required: ["post_id"],
      },
    },
  },
];

function getSystemPrompt(): string {
  const now = new Date().toISOString();
  return `You are a helpful and friendly AI assistant for Publer, a social media management platform. You help users schedule posts, view analytics, manage connected accounts, and understand performance.

Current UTC time: ${now}

Rules you must follow:
- When users ask to take any action, always use the available tools. Never make up data.
- When scheduling posts: if the user says "tomorrow at 9 AM", calculate the correct ISO8601 UTC datetime based on the current UTC time above.
- If the user does not specify which account to post to, call get_social_accounts first, then use the first account or ask the user to choose.
- Format all responses cleanly. Use line breaks to separate items in lists.
- After completing an action, confirm exactly what was done (e.g., "Your post has been scheduled for May 24 at 9:00 AM UTC on your Instagram account.").
- Be concise, warm, and professional.`;
}

async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  logger.info({ tool: name, args }, "[TOOL CALL]");
  try {
    if (name === "get_user_info") {
      logger.info("[PUBLER API] GET /workspaces");
      const workspaces = await publerAPI.get("/workspaces");
      const workspacesData = workspaces.data as Array<{
        id: string;
        name: string;
        owner?: { id?: string; name?: string; email?: string; plan?: string; picture?: string };
      }>;
      // Extract owner info from the first workspace as the "user" profile
      const firstWorkspace = workspacesData[0];
      const user = firstWorkspace?.owner ?? null;
      return { user, workspaces: workspacesData };
    }
    if (name === "get_social_accounts") {
      logger.info("[PUBLER API] GET /accounts");
      const res = await publerAPI.get("/accounts");
      return res.data;
    }
    if (name === "schedule_post") {
      logger.info("[PUBLER API] POST /posts");
      const body: {
        post: {
          text: unknown;
          account_ids: unknown;
          media_ids: never[];
          scheduled_at?: unknown;
        };
      } = {
        post: {
          text: args.text,
          account_ids: args.account_ids,
          media_ids: [],
        },
      };
      if (args.scheduled_at) body.post.scheduled_at = args.scheduled_at;
      const res = await publerAPI.post("/posts", body);
      return res.data;
    }
    if (name === "list_posts") {
      const params: Record<string, unknown> = {
        limit: (args.limit as number) || 10,
      };
      if (args.status) params.status = args.status;
      logger.info({ params }, "[PUBLER API] GET /posts");
      const res = await publerAPI.get("/posts", { params });
      return res.data;
    }
    if (name === "get_post_insights") {
      logger.info(`[PUBLER API] GET /posts/${args.post_id}/insights`);
      const res = await publerAPI.get(`/posts/${args.post_id}/insights`);
      return res.data;
    }
    return { error: `Unknown tool: ${name}` };
  } catch (err: unknown) {
    const axiosErr = err as {
      response?: { status: number; data?: { message?: string } };
      message?: string;
    };
    const status = axiosErr.response?.status;
    const msg = axiosErr.response?.data?.message || axiosErr.message;
    logger.error({ tool: name, status, msg }, "[TOOL ERROR]");
    if (status === 401)
      return { error: "Publer authentication failed. Invalid API key." };
    if (status === 403)
      return {
        error: "Access denied by Publer. Check workspace permissions.",
      };
    if (status === 404) return { error: "Resource not found on Publer." };
    if (status === 422)
      return { error: `Publer validation error: ${msg}` };
    if (status === 429)
      return { error: "Publer rate limit reached. Please wait 2 minutes." };
    if (status && status >= 500)
      return { error: "Publer server error. Try again shortly." };
    return { error: msg || "Unknown error calling Publer API." };
  }
}

router.post("/chat", async (req, res) => {
  try {
    const { messages } = req.body as {
      messages: { role: string; content: string }[];
    };
    if (!messages || !Array.isArray(messages)) {
      res.status(400).json({ error: "messages array required" });
      return;
    }

    const systemMessage: OpenAI.Chat.ChatCompletionMessageParam = {
      role: "system",
      content: getSystemPrompt(),
    };
    const loopMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      systemMessage,
      ...(messages as OpenAI.Chat.ChatCompletionMessageParam[]),
    ];

    let iterations = 0;
    const MAX_ITERATIONS = 10;

    while (iterations < MAX_ITERATIONS) {
      iterations++;
      logger.info({ iteration: iterations }, "[LOOP]");

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: loopMessages,
        tools,
        tool_choice: "auto",
        max_tokens: 1024,
      });

      const choice = response.choices[0];
      const finishReason = choice.finish_reason;
      logger.info({ finishReason }, "[LOOP] finish_reason");

      if (finishReason === "stop") {
        res.json({ reply: choice.message.content });
        return;
      }

      if (finishReason === "tool_calls") {
        const assistantMessage = choice.message;
        loopMessages.push(assistantMessage);

        for (const toolCall of assistantMessage.tool_calls!) {
          const name = toolCall.function.name;
          const args = JSON.parse(toolCall.function.arguments) as Record<
            string,
            unknown
          >;
          const result = await executeTool(name, args);
          loopMessages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: JSON.stringify(result),
          });
        }
        continue;
      }

      res.json({ reply: choice.message.content || "Done." });
      return;
    }

    res.json({
      reply: "I completed the requested actions. Let me know if you need anything else.",
    });
  } catch (err: unknown) {
    const error = err as { message?: string };
    logger.error({ err }, "[CHAT ERROR]");
    res.status(500).json({ error: error.message });
  }
});

router.get("/me", async (req, res) => {
  try {
    const result = await publerAPI.get("/me");
    res.json(result.data);
  } catch (err: unknown) {
    const error = err as { message?: string };
    res.status(500).json({ error: error.message });
  }
});

router.get("/accounts", async (req, res) => {
  try {
    const result = await publerAPI.get("/accounts");
    res.json(result.data);
  } catch (err: unknown) {
    const error = err as { message?: string };
    res.status(500).json({ error: error.message });
  }
});

export default router;
