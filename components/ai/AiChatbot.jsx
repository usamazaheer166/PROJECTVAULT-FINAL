"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle, Bot, Check, Copy, Eraser, Maximize2, MessageSquare,
  Minimize2, Minus, PanelLeft, Pencil, Plus, RefreshCw, Search, Send,
  Sparkles, Trash2, User, X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api-client/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { MarkdownMessage } from "@/components/ai/MarkdownMessage";

const MAX_CHARS = 2000;

function formatTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function TypingIndicator() {
  return (
    <div className="flex items-start gap-2.5" role="status" aria-label="ProjectVault AI Assistant is typing">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-electric/20 text-aqua ring-1 ring-glow/30">
        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <div className="rounded-2xl rounded-tl-sm border border-line bg-panel/90 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 animate-bounce rounded-full bg-aqua [animation-delay:-0.25s]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-glow [animation-delay:-0.12s]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-electric" />
          <span className="ml-1.5 text-xs text-mist">Thinking…</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Floating + Expandable Full-Screen ProjectVault AI Assistant powered by Google Gemini.
 * Preserves the Deep Ocean design system across dark and light modes.
 */
export function AiChatbot({ role, user }) {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [bootLoading, setBootLoading] = useState(false);
  const [schemaReady, setSchemaReady] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [modelName, setModelName] = useState("");
  const [suggestedQuestions, setSuggestedQuestions] = useState([]);

  const [conversations, setConversations] = useState([]);
  const [convSearch, setConvSearch] = useState("");
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [msgLoading, setMsgLoading] = useState(false);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState(null);

  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const scrollEndRef = useRef(null);
  const textareaRef = useRef(null);
  const tempSeqRef = useRef(0);
  const bootedRef = useRef(false);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId]
  );

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => String(c.title || "").toLowerCase().includes(q));
  }, [conversations, convSearch]);

  const roleBadgeLabel =
    role === "admin" ? "Admin Assistant" : role === "supervisor" ? "Supervisor Assistant" : "Student Assistant";

  const scrollToBottom = useCallback(() => {
    window.setTimeout(() => {
      if (typeof scrollEndRef.current?.scrollIntoView === "function") {
        scrollEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
      }
    }, 40);
  }, []);

  const loadConversationMessages = useCallback(async (id) => {
    if (!id) {
      setMessages([]);
      return;
    }
    setMsgLoading(true);
    setSendError(null);
    try {
      const { data } = await api.get(`/ai/conversations/${id}`);
      setMessages(data.messages || []);
      scrollToBottom();
    } catch (err) {
      toast.error(err?.message || "Could not load conversation history.");
    } finally {
      setMsgLoading(false);
    }
  }, [scrollToBottom]);

  const bootstrap = useCallback(async (selectFirst = true) => {
    setBootLoading(true);
    try {
      const { data } = await api.get("/ai/conversations");
      setSchemaReady(data.schemaReady !== false);
      setConfigured(data.configured !== false);
      setModelName(data.model || "");
      setSuggestedQuestions(data.suggestedQuestions || []);
      const list = data.conversations || [];
      setConversations(list);
      if (selectFirst && list.length > 0 && !activeId) {
        setActiveId(list[0].id);
        await loadConversationMessages(list[0].id);
      }
    } catch (err) {
      toast.error(err?.message || "Could not initialize ProjectVault AI Assistant.");
    } finally {
      setBootLoading(false);
    }
  }, [activeId, loadConversationMessages]);

  const handleOpenChat = () => {
    setOpen(true);
    setMinimized(false);
    if (!bootedRef.current) {
      bootedRef.current = true;
      bootstrap(true);
    }
  };

  useEffect(() => {
    if (open && !minimized) {
      scrollToBottom();
    }
  }, [messages.length, sending, open, minimized, scrollToBottom]);

  const handleNewConversation = async () => {
    if (!schemaReady) {
      toast.error("Run supabase/ADD_AI_CHATBOT.sql in Supabase SQL Editor first.");
      return null;
    }
    try {
      const { data } = await api.post("/ai/conversations", { title: "New conversation" });
      setConversations((prev) => [data, ...prev]);
      setActiveId(data.id);
      setMessages([]);
      setSendError(null);
      setLastFailedPrompt(null);
      setHistoryOpen(false);
      textareaRef.current?.focus();
      return data;
    } catch (err) {
      toast.error(err?.message || "Could not create a new conversation.");
      return null;
    }
  };

  const handleSelectConversation = async (id) => {
    setActiveId(id);
    setSendError(null);
    setLastFailedPrompt(null);
    setHistoryOpen(false);
    await loadConversationMessages(id);
  };

  const handleSend = async (overrideText = null) => {
    const text = String(overrideText ?? input).trim();
    if (!text || sending) return;
    if (text.length > MAX_CHARS) {
      toast.error(`Message is too long (maximum ${MAX_CHARS} characters).`);
      return;
    }
    if (!schemaReady) {
      toast.error("Run supabase/ADD_AI_CHATBOT.sql in Supabase SQL Editor first.");
      return;
    }

    setSending(true);
    setSendError(null);
    setLastFailedPrompt(null);
    if (overrideText === null) setInput("");

    let targetId = activeId;
    if (!targetId) {
      const created = await handleNewConversation();
      if (!created) {
        setSending(false);
        return;
      }
      targetId = created.id;
    }

    tempSeqRef.current += 1;
    const tempId = `temp-${tempSeqRef.current}`;
    const optimisticUser = { id: tempId, role: "user", content: text, created_at: new Date().toISOString() };
    setMessages((prev) => [...prev, optimisticUser]);
    scrollToBottom();

    try {
      const { data } = await api.post(`/ai/conversations/${targetId}/messages`, { content: text });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        data.userMessage,
        data.assistantMessage,
      ]);
      setConversations((prev) => {
        const rest = prev.filter((c) => c.id !== data.conversation.id);
        return [data.conversation, ...rest];
      });
      scrollToBottom();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      const msg = err?.message || "ProjectVault AI Assistant could not reply right now.";
      setSendError(msg);
      setLastFailedPrompt(text);
    } finally {
      setSending(false);
    }
  };

  const handleRenameSubmit = async (id) => {
    const next = renameText.trim();
    if (!next) {
      setRenamingId(null);
      return;
    }
    try {
      const { data } = await api.patch(`/ai/conversations/${id}`, { title: next });
      setConversations((prev) => prev.map((c) => (c.id === id ? data : c)));
      setRenamingId(null);
      toast.success("Conversation renamed.");
    } catch (err) {
      toast.error(err?.message || "Could not rename conversation.");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    try {
      await api.del(`/ai/conversations/${id}`);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeId === id) {
        const nextId = remaining[0]?.id || null;
        setActiveId(nextId);
        if (nextId) await loadConversationMessages(nextId);
        else setMessages([]);
      }
      toast.success("Conversation deleted.");
    } catch (err) {
      toast.error(err?.message || "Could not delete conversation.");
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleClearConfirm = async () => {
    if (!activeId) return;
    try {
      const { data } = await api.del(`/ai/conversations/${activeId}/messages`);
      setMessages([]);
      setConversations((prev) => prev.map((c) => (c.id === activeId ? data : c)));
      setSendError(null);
      setLastFailedPrompt(null);
      toast.success("Conversation cleared.");
    } catch (err) {
      toast.error(err?.message || "Could not clear conversation.");
    } finally {
      setClearConfirmOpen(false);
    }
  };

  const copyMessage = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      toast.success("Response copied to clipboard.");
      window.setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const onComposerKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-line bg-deep/90">
      <div className="flex items-center justify-between gap-2 border-b border-line p-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-mist">Conversations</span>
        <Button size="sm" onClick={handleNewConversation} disabled={sending || !schemaReady} className="h-7 px-2.5 text-xs">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New
        </Button>
      </div>
      <div className="border-b border-line p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-mist" aria-hidden="true" />
          <input
            type="text"
            value={convSearch}
            onChange={(e) => setConvSearch(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search conversations"
            className="input-base h-8 py-1 pl-8 pr-2 text-xs"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-thin">
        {filteredConversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-mist">
            {conversations.length === 0 ? "No conversations yet. Start asking below!" : "No matching conversations."}
          </p>
        ) : (
          filteredConversations.map((c) => {
            const active = c.id === activeId;
            const isRenaming = renamingId === c.id;
            return (
              <div
                key={c.id}
                className={cn(
                  "group flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs transition-colors",
                  active ? "bg-electric/20 text-frost ring-1 ring-glow/30" : "text-mist hover:bg-electric/10 hover:text-frost"
                )}
              >
                {isRenaming ? (
                  <form
                    onSubmit={(e) => { e.preventDefault(); handleRenameSubmit(c.id); }}
                    className="flex flex-1 items-center gap-1"
                  >
                    <input
                      autoFocus
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={() => handleRenameSubmit(c.id)}
                      aria-label="Rename conversation"
                      className="input-base h-7 flex-1 px-2 py-0.5 text-xs"
                    />
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(c.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-glow" aria-hidden="true" />
                      <span className="truncate font-medium">{c.title}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => { setRenamingId(c.id); setRenameText(c.title); }}
                        aria-label={`Rename ${c.title}`}
                        className="rounded p-1 text-mist hover:bg-electric/20 hover:text-aqua cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        aria-label={`Delete ${c.title}`}
                        className="rounded p-1 text-mist hover:bg-danger/15 hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
      <div className="border-t border-line px-3 py-2 text-[11px] text-mist">
        <span className="block truncate">Signed in as {user?.name || roleBadgeLabel}</span>
        {modelName && <span className="block truncate text-[10px] text-mist/70">Engine: {modelName}</span>}
      </div>
    </div>
  );

  return (
    <>
      {/* Floating Launcher Pill / Icon */}
      <AnimatePresence>
        {(!open || minimized) && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.85, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 12 }}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={handleOpenChat}
            aria-label="Open ProjectVault AI Assistant"
            className="fixed bottom-5 right-5 z-[65] inline-flex items-center gap-2.5 rounded-full border border-glow/45 [background:var(--pv-btn-grad)] px-4 py-3 text-sm font-semibold text-[var(--pv-btn-text)] shadow-glow transition-shadow hover:brightness-110 cursor-pointer"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">
              {minimized ? "Resume AI Chat" : "ProjectVault AI"}
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Window (Floating Panel or Full-Screen Modal) */}
      <AnimatePresence>
        {open && !minimized && (
          <>
            {fullscreen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setFullscreen(false)}
                className="fixed inset-0 z-[68] bg-[#04141A]/75 backdrop-blur-sm"
                aria-hidden="true"
              />
            )}
            <motion.section
              role="dialog"
              aria-label="ProjectVault AI Assistant"
              aria-modal={fullscreen}
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "surface-strong fixed z-[70] flex flex-col overflow-hidden border border-line-strong shadow-glow",
                fullscreen
                  ? "inset-2 rounded-2xl sm:inset-5 sm:rounded-3xl"
                  : "bottom-5 right-3 h-[min(82vh,640px)] w-[min(95vw,440px)] rounded-2xl sm:right-5 sm:rounded-3xl"
              )}
            >
              {/* Top Header */}
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-deep/90 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setHistoryOpen((v) => !v)}
                    aria-label="Toggle conversation history"
                    title="Conversation history"
                    className={cn(
                      "rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer",
                      fullscreen && "md:hidden"
                    )}
                  >
                    <PanelLeft className="h-4 w-4" />
                  </button>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl [background:var(--pv-btn-grad)] text-[var(--pv-btn-text)] shadow-glow">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-semibold text-frost">
                      ProjectVault AI Assistant
                    </h2>
                    <div className="flex items-center gap-1.5 text-[11px] text-mist">
                      <span className="h-1.5 w-1.5 rounded-full bg-aqua" />
                      <span className="truncate">{roleBadgeLabel}</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={handleNewConversation}
                    disabled={sending || !schemaReady}
                    aria-label="New conversation"
                    title="New conversation"
                    className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  {activeId && messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setClearConfirmOpen(true)}
                      aria-label="Clear conversation"
                      title="Clear conversation messages"
                      className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-warn cursor-pointer"
                    >
                      <Eraser className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFullscreen((v) => !v)}
                    aria-label={fullscreen ? "Exit full screen" : "Expand to full screen"}
                    title={fullscreen ? "Exit full screen" : "Full screen"}
                    className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"
                  >
                    {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinimized(true)}
                    aria-label="Minimize chat"
                    title="Minimize"
                    className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-frost cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOpen(false); setFullscreen(false); setMinimized(false); }}
                    aria-label="Close chat"
                    title="Close"
                    className="rounded-lg p-1.5 text-mist hover:bg-danger/15 hover:text-danger cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </header>

              {/* Body: Optional Sidebar + Main Conversation Stream */}
              <div className="relative flex min-h-0 flex-1 overflow-hidden">
                {/* Persistent sidebar in full-screen desktop */}
                {fullscreen && (
                  <aside className="hidden w-64 shrink-0 md:block">
                    {sidebarContent}
                  </aside>
                )}

                {/* Slide-over history drawer for compact mode & mobile */}
                <AnimatePresence>
                  {historyOpen && (
                    <motion.aside
                      initial={{ x: -260 }}
                      animate={{ x: 0 }}
                      exit={{ x: -260 }}
                      transition={{ duration: 0.18 }}
                      className="absolute inset-y-0 left-0 z-20 w-64 shadow-xl"
                    >
                      {sidebarContent}
                    </motion.aside>
                  )}
                </AnimatePresence>

                <div className="flex min-w-0 flex-1 flex-col bg-board/80">
                  {/* Setup / Configuration notices */}
                  {!schemaReady && (
                    <div role="alert" className="mx-4 mt-3 flex items-start gap-2.5 rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs text-frost">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">Database table setup required</p>
                        <p className="mt-0.5 text-mist">
                          Run <code className="rounded bg-deep px-1 py-0.5 text-aqua">supabase/ADD_AI_CHATBOT.sql</code> once in Supabase SQL Editor, then click refresh.
                        </p>
                      </div>
                    </div>
                  )}
                  {schemaReady && !configured && (
                    <div role="alert" className="mx-4 mt-3 flex items-start gap-2.5 rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs text-frost">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">Gemini API key not configured</p>
                        <p className="mt-0.5 text-mist">
                          Add <code className="rounded bg-deep px-1 py-0.5 text-aqua">GEMINI_API_KEY</code> to <code className="rounded bg-deep px-1 py-0.5">.env.local</code> or Vercel Environment Variables and restart/redeploy.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Active conversation title bar (compact) */}
                  {activeConversation && (
                    <div className="flex items-center justify-between gap-2 border-b border-line/70 px-4 py-1.5 text-[11px] text-mist">
                      <span className="truncate font-medium text-frost/80">{activeConversation.title}</span>
                      <span>{messages.length} msg{messages.length === 1 ? "" : "s"}</span>
                    </div>
                  )}

                  {/* Messages Viewport */}
                  <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 scrollbar-thin">
                    {bootLoading || msgLoading ? (
                      <div className="space-y-3 py-4" aria-busy="true" aria-label="Loading conversation">
                        <div className="skeleton h-14 w-3/4 rounded-2xl" />
                        <div className="skeleton ml-auto h-10 w-1/2 rounded-2xl" />
                        <div className="skeleton h-20 w-4/5 rounded-2xl" />
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="mx-auto flex max-w-lg flex-col items-center py-6 text-center">
                        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-electric/15 text-aqua ring-1 ring-glow/35 shadow-glow">
                          <Sparkles className="h-6 w-6" aria-hidden="true" />
                        </span>
                        <h3 className="font-display text-base font-semibold text-frost">
                          Assalam-o-Alaikum, {user?.name?.split(" ")[0] || "there"}!
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-mist">
                          I am <strong className="text-frost">ProjectVault AI Assistant</strong>. Ask me anything about your FYP workflows, deadlines, Kanban workspace, submissions, or platform guides in English or Roman Urdu.
                        </p>
                        {suggestedQuestions.length > 0 && (
                          <div className="mt-5 w-full space-y-2 text-left">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-mist">Suggested questions</p>
                            <div className="grid gap-2">
                              {suggestedQuestions.map((q) => (
                                <button
                                  key={q}
                                  type="button"
                                  disabled={sending || !schemaReady}
                                  onClick={() => handleSend(q)}
                                  className="rounded-xl border border-line bg-panel/75 px-3 py-2.5 text-left text-xs text-frost/90 transition-all hover:border-glow/45 hover:bg-electric/12 disabled:opacity-50 cursor-pointer"
                                >
                                  {q}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      messages.map((m) => {
                        const isUser = m.role === "user";
                        return (
                          <div key={m.id} className={cn("flex items-start gap-2.5", isUser && "flex-row-reverse")}>
                            <span
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ring-1",
                                isUser
                                  ? "bg-aqua/15 text-aqua ring-aqua/35"
                                  : "bg-electric/20 text-aqua ring-glow/30"
                              )}
                            >
                              {isUser ? <User className="h-3.5 w-3.5" aria-hidden="true" /> : <Bot className="h-3.5 w-3.5" aria-hidden="true" />}
                            </span>
                            <div className={cn("group max-w-[85%] min-w-0", isUser && "text-right")}>
                              <div
                                className={cn(
                                  "rounded-2xl px-3.5 py-2.5 text-left",
                                  isUser
                                    ? "rounded-tr-sm [background:var(--pv-btn-grad)] text-[var(--pv-btn-text)] shadow-sm"
                                    : "rounded-tl-sm border border-line bg-panel/95 text-frost"
                                )}
                              >
                                {isUser ? (
                                  <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{m.content}</p>
                                ) : (
                                  <MarkdownMessage content={m.content} />
                                )}
                              </div>
                              <div className={cn("mt-1 flex items-center gap-2 text-[10px] text-mist", isUser && "justify-end")}>
                                <span>{formatTime(m.created_at)}</span>
                                {!isUser && (
                                  <button
                                    type="button"
                                    onClick={() => copyMessage(m)}
                                    aria-label="Copy response"
                                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"
                                  >
                                    {copiedMsgId === m.id ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
                                    <span>{copiedMsgId === m.id ? "Copied" : "Copy"}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {sending && <TypingIndicator />}

                    {sendError && (
                      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-xs text-frost">
                        <span className="min-w-0 flex-1">{sendError}</span>
                        {lastFailedPrompt && (
                          <Button size="sm" variant="secondary" onClick={() => handleSend(lastFailedPrompt)} className="h-7 px-2.5 text-xs">
                            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
                          </Button>
                        )}
                      </div>
                    )}
                    <div ref={scrollEndRef} />
                  </div>

                  {/* Input Composer */}
                  <form
                    onSubmit={(e) => { e.preventDefault(); handleSend(); }}
                    className="shrink-0 border-t border-line bg-deep/85 p-3"
                  >
                    <div className="flex items-end gap-2">
                      <textarea
                        ref={textareaRef}
                        rows={1}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={onComposerKeyDown}
                        maxLength={MAX_CHARS}
                        disabled={sending || !schemaReady}
                        placeholder="Ask ProjectVault AI… (Enter to send, Shift+Enter for new line)"
                        aria-label="Message ProjectVault AI Assistant"
                        className="input-base max-h-32 min-h-[40px] flex-1 resize-none py-2 text-sm leading-snug"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={sending || !input.trim() || !schemaReady}
                        aria-label="Send message"
                        className="h-10 w-10 shrink-0 px-0"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-mist/80">
                      <span>AI guidance is read-only &amp; scoped to your permissions.</span>
                      <span>{input.length}/{MAX_CHARS}</span>
                    </div>
                  </form>
                </div>
              </div>
            </motion.section>
          </>
        )}
      </AnimatePresence>

      {/* Confirmation Dialogs (no native confirm/alert!) */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete conversation?"
        description={`"${deleteTarget?.title || "This conversation"}" and all of its messages will be permanently deleted.`}
        confirmLabel="Delete"
        tone="danger"
      />
      <ConfirmationDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={handleClearConfirm}
        title="Clear all messages?"
        description="This will erase every message in the current conversation so you can start fresh."
        confirmLabel="Clear messages"
        tone="danger"
      />
    </>
  );
}
