# Publer AI Assistant

A conversational AI web app that lets users manage their Publer social media accounts through natural language chat, powered by OpenAI GPT-4o with function calling.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/publer-chat run dev` — run the chat frontend (port 23825)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Required env: `OPENAI_API_KEY`, `PUBLER_API_KEY`, `PUBLER_WORKSPACE_ID`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 (artifacts/api-server)
- Frontend: React + Vite + Tailwind (artifacts/publer-chat)
- AI: OpenAI GPT-4o with function calling (5 tools)
- Publer REST API: axios with Bearer-API auth
- DB: PostgreSQL + Drizzle ORM (provisioned, not heavily used)
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth)
- `artifacts/api-server/src/routes/publer.ts` — chat + Publer API route handlers
- `artifacts/api-server/src/routes/index.ts` — route registration
- `artifacts/publer-chat/src/pages/Chat.tsx` — main chat UI component
- `artifacts/publer-chat/src/index.css` — dark purple glassmorphism theme

## Architecture decisions

- OpenAI agentic loop: up to 10 iterations, handles `tool_calls` and `stop` finish reasons
- All Publer API calls use a shared axios instance with the correct `Bearer-API` auth header format
- `schedule_post` only adds `scheduled_at` to the body when explicitly provided (omitting it triggers immediate publish)
- Conversation history is maintained client-side and sent with each request
- The welcome message is shown in UI only — not added to conversation history sent to OpenAI

## Product

- Users chat with an AI assistant to schedule posts, view analytics, list accounts, and get profile info
- Quick action buttons for common operations (My Accounts, Scheduled Posts, Published Posts, My Profile, Schedule Post)
- Dark purple glassmorphism UI with animated typing indicator

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Publer API uses `Authorization: Bearer-API <key>` (not `Bearer`) — this is intentional
- Never import React in TSX files (Vite JSX transformer handles it automatically)
- Run codegen after every spec change: `pnpm --filter @workspace/api-spec run codegen`

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
