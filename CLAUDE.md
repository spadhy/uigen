# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run setup        # First-time: install deps + Prisma generate + migrate
npm run dev          # Dev server with Turbopack
npm run build        # Production build
npm run lint         # ESLint
npm run test         # Vitest (all tests)
npx vitest run path/to/file.test.ts  # Single test file
npm run db:reset     # Force reset Prisma database
```

## Architecture

**UIGen** is a Next.js 15 app where users describe React components in a chat interface, and Claude generates them with live preview.

### Core Data Flow

1. User sends message → `ChatContext` calls `/api/chat` with current file system state
2. `/api/chat/route.ts` streams Claude responses with tool use (Vercel AI SDK)
3. Claude calls `str_replace_editor` or `file_manager` tools to create/edit files
4. `FileSystemContext` handles incoming tool calls, updating the in-memory `VirtualFileSystem`
5. `PreviewFrame` re-renders with updated files using Babel Standalone to compile JSX

### Virtual File System

`VirtualFileSystem` (`src/lib/file-system.ts`) manages all component files in memory — nothing is written to disk. It serializes to JSON for storage in the Prisma `Project.data` column.

### State Management

Two React contexts wrap the app:
- **`FileSystemContext`** — owns the `VirtualFileSystem` instance, processes AI tool calls (file create/edit/delete/rename), triggers preview refreshes
- **`ChatContext`** — wraps Vercel AI SDK's `useChat`, passes file system state to the chat endpoint, forwards tool call events

### UI Layout

`src/app/main-content.tsx` uses `react-resizable-panels`:
- Left 35%: `ChatInterface`
- Right 65%: toggle between `PreviewFrame` (iframe) or code view (`FileTree` 30% + `CodeEditor` 70%)

### AI Integration

- Provider configured in `src/lib/provider.ts` (reads `ANTHROPIC_API_KEY` from env)
- System prompt in `src/lib/prompts/generation.tsx`
- Tools: `str_replace_editor` (`src/lib/tools/str-replace.ts`) and `file_manager` (`src/lib/tools/file-manager.ts`)
- Max 10,000 tokens, 40 steps per request; system prompt cached with Anthropic's ephemeral cache

### Database

Prisma with SQLite. Two models: `User` (email/password auth) and `Project` (stores serialized messages + file system as JSON strings). Anonymous users can work without saving; authenticated users get persistent projects via server actions in `src/actions/`.

The database schema is defined in the @prisma/schema.prisma file. Reference it anytime you need to understand the structure of data stored in the database.

### Path Alias

`@/*` maps to `./src/*`.

# Use comments sparingly. Only comment complex code.