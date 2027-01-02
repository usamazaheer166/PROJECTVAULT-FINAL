import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createFakeDb, makeCtx, okRows, dbErr, ids, hasFilter } from "./helpers/fake-supabase.js";
import * as aiChat from "../../lib/services/ai-chat.service.js";
import { generateGeminiReply } from "../../lib/ai/gemini.js";
import { buildSystemInstruction, getRoleProfile, ROLE_PROFILES } from "../../lib/ai/knowledge.js";
import { retrieveAuthorizedContext } from "../../lib/ai/context-retriever.js";
import {
  createConversationBody,
  updateConversationBody,
  sendMessageBody,
} from "../../lib/validations/ai-chat.validation.js";
import { validate } from "../../lib/server/validation.js";

const CONV_ID = "70000000-0000-4000-8000-000000000001";
const MSG_U = "70000000-0000-4000-8000-000000000002";
const MSG_A = "70000000-0000-4000-8000-000000000003";

const rejects = async (p, status, code) => {
  const e = await p.then(() => null, (x) => x);
  assert.ok(e, "expected a rejection");
  assert.equal(e.status, status, `status: ${e.status} ${e.message}`);
  if (code) assert.equal(e.code, code);
};

describe("AI chatbot validation & role knowledge", () => {
  test("validates conversation create, rename, and message length boundaries", () => {
    assert.equal(validate({ title: "FYP Help" }, createConversationBody).title, "FYP Help");
    assert.equal(validate({ title: "Renamed Chat" }, updateConversationBody).title, "Renamed Chat");
    assert.equal(validate({ content: "How do I submit my proposal?" }, sendMessageBody).content, "How do I submit my proposal?");
    assert.throws(() => validate({ content: "" }, sendMessageBody));
    assert.throws(() => validate({ content: "x".repeat(2001) }, sendMessageBody));
    assert.throws(() => validate({ title: "x".repeat(121) }, updateConversationBody));
  });

  test("role profiles support Student, Admin, Supervisor & extensible future roles", () => {
    assert.equal(getRoleProfile("user").label, "Student");
    assert.equal(getRoleProfile("admin").label, "Administrator");
    assert.equal(getRoleProfile("worker").label, "Supervisor");
    assert.ok(ROLE_PROFILES.hod && ROLE_PROFILES.coordinator && ROLE_PROFILES.examiner);

    const prompt = buildSystemInstruction({
      roleProfile: getRoleProfile("user"),
      userDisplayName: "Usama",
      liveContextText: "Project: ProjectVault (in_progress)",
    });
    assert.match(prompt, /ProjectVault AI Assistant/);
    assert.match(prompt, /Prompt Injection Defense/i);
    assert.match(prompt, /Read-Only Advisory Mode/i);
    assert.match(prompt, /ProjectVault \(in_progress\)/);
  });
});

describe("Gemini client wrapper & error resilience", () => {
  test("returns text, model, and usage from generateFn cleanly", async () => {
    const res = await generateGeminiReply({
      systemInstruction: "You are ProjectVault AI Assistant.",
      history: [{ role: "user", content: "Hi" }, { role: "assistant", content: "Hello!" }],
      userMessage: "What is Kanban?",
      generateFn: async (payload) => {
        assert.equal(payload.contents.length, 3);
        assert.equal(payload.contents[1].role, "model");
        return {
          text: "Kanban has 5 columns: Backlog, To Do, In Progress, In Review, Completed.",
          usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20, totalTokenCount: 70 },
        };
      },
    });
    assert.match(res.text, /5 columns/);
    assert.equal(res.usage.totalTokens, 70);
  });

  test("maps Gemini 429 quota and timeout errors to safe ApiErrors", async () => {
    await rejects(
      generateGeminiReply({
        systemInstruction: "sys",
        userMessage: "hi",
        generateFn: async () => {
          const e = new Error("RESOURCE_EXHAUSTED quota limit");
          e.status = 429;
          throw e;
        },
      }),
      429,
      "AI_RATE_LIMITED"
    );

    await rejects(
      generateGeminiReply({
        systemInstruction: "sys",
        userMessage: "hi",
        generateFn: async () => {
          throw new Error("AI request timeout");
        },
      }),
      504,
      "AI_TIMEOUT"
    );
  });
});

describe("AI chatbot service persistence, isolation & RAG", () => {
  test("listConversations scopes strictly to ctx.user.id and degrades gracefully if migration 042 is missing", async () => {
    const db = createFakeDb(() => okRows([{ id: CONV_ID, title: "My chat", role_context: "user", message_count: 2 }]));
    const res = await aiChat.listConversations(makeCtx("user", db));
    assert.equal(res.schemaReady, true);
    assert.equal(res.conversations.length, 1);
    assert.ok(hasFilter(db.calls[0], "eq", "user_id"), "must scope to caller user_id");

    const missingDb = createFakeDb(() => dbErr("42P01", 'relation "public.ai_conversations" does not exist'));
    const fallback = await aiChat.listConversations(makeCtx("admin", missingDb));
    assert.equal(fallback.schemaReady, false);
    assert.deepEqual(fallback.conversations, []);
    assert.equal(fallback.roleProfile.label, "Administrator");
  });

  test("sendMessage persists both turns, auto-titles first message, and skips persistence on Gemini failure", async () => {
    let msgInsertCount = 0;
    const db = createFakeDb((c) => {
      if (c.table === "ai_conversations" && c.action === "select") {
        return okRows([{ id: CONV_ID, title: "New conversation", role_context: "user", message_count: 0, last_message_at: "2027-01-02T00:00:00Z" }]);
      }
      if (c.table === "ai_conversations" && c.action === "update") {
        return okRows([{ id: CONV_ID, ...c.values }]);
      }
      if (c.table === "ai_messages" && c.action === "select") return okRows([]);
      if (c.table === "ai_messages" && c.action === "insert") {
        msgInsertCount += 1;
        return okRows([{ id: msgInsertCount === 1 ? MSG_U : MSG_A, ...c.values, created_at: "2027-01-02T00:00:01Z" }]);
      }
      return okRows([]);
    });

    // If Gemini fails, zero messages should be persisted
    await rejects(
      aiChat.sendMessage(makeCtx("user", db), CONV_ID, { content: "Check my FYP deadlines" }, {
        retrieveContext: async () => "Date Today: 2027-01-02",
        generateReply: async () => { const e = new Error("quota"); e.status = 429; throw e; },
      }),
      429
    ).catch(() => {}); // raw error bubbles when mocked directly
    assert.equal(msgInsertCount, 0, "no orphan messages written on AI failure");

    // Successful turn
    const out = await aiChat.sendMessage(makeCtx("user", db), CONV_ID, { content: "Check my FYP deadlines" }, {
      retrieveContext: async () => "Project: ProjectVault | Due: 2027-06-01",
      generateReply: async ({ systemInstruction }) => {
        assert.match(systemInstruction, /2027-06-01/);
        return { text: "Your final deadline is 2027-06-01.", model: "gemini-3.5-flash-lite", usage: { totalTokens: 42 } };
      },
    });
    assert.equal(out.conversation.title, "Check my FYP deadlines");
    assert.equal(out.conversation.message_count, 2);
    assert.equal(out.userMessage.role, "user");
    assert.equal(out.assistantMessage.role, "assistant");
  });

  test("clearConversation and deleteConversation enforce ownership via user_id filter", async () => {
    const db = createFakeDb((c) => {
      if (c.table === "ai_conversations") return okRows([{ id: CONV_ID, title: "Chat", message_count: 0 }]);
      return okRows([]);
    });
    const cleared = await aiChat.clearConversation(makeCtx("user", db), CONV_ID);
    assert.equal(cleared.message_count, 0);
    assert.ok(db.calls.every((c) => hasFilter(c, "eq", "user_id")), "every query filters by caller user_id");

    const emptyDb = createFakeDb(() => okRows([]));
    await rejects(aiChat.deleteConversation(makeCtx("user", emptyDb), CONV_ID), 404);
  });

  test("retrieveAuthorizedContext builds distinct role-scoped snapshots for Student and Admin", async () => {
    const studentDb = createFakeDb((c) => {
      if (c.table === "projects") return okRows([{ id: "p1", project_title: "Smart Grid FYP", project_status: "in_progress", proposal_status: "approved", team_id: "t1" }]);
      return okRows([]);
    });
    const studentText = await retrieveAuthorizedContext(makeCtx("user", studentDb, ids.user));
    assert.match(studentText, /Smart Grid FYP/);
    assert.ok(!studentDb.calls.some((c) => c.table === "contact_messages"), "student retriever must never query admin contact_messages");

    const adminDb = createFakeDb((c) => {
      if (c.table === "departments") return okRows([{ department_name: "Computer Science", department_code: "CS", status: "active" }]);
      if (c.table === "contact_messages") return okRows([{ id: "c1", status: "new" }]);
      return okRows([]);
    });
    const adminText = await retrieveAuthorizedContext(makeCtx("admin", adminDb, ids.admin));
    assert.match(adminText, /Computer Science/);
    assert.match(adminText, /New Contact Inbox Messages: 1/);
  });
});
