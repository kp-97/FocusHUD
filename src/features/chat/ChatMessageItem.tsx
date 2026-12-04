import React, { useState, useEffect, useMemo } from "react";
import {
  Bot,
  User,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Clock,
  ChevronDown,
  ChevronRight,
  Loader2,
  Code2,
} from "lucide-react";
import type { ChatMessageItem as ChatMessageType, ToolCallItem } from "../../types/ai";
import { MarkdownPreview } from "../../components/ui/MarkdownPreview";
import { formatDurationMs } from "../../utils/formatters";
import { deriveAgentStepsFromToolCalls } from "./agentStepFormatter";

export interface ChatMessageItemProps {
  message: ChatMessageType;
  isGenerating?: boolean;
  refCallback?: (node: HTMLDivElement | null) => void;
}

export const ChatMessageItem: React.FC<ChatMessageItemProps> = ({
  message,
  isGenerating = false,
  refCallback,
}) => {
  const isUser = message.role === "user";
  const formattedTime = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  // Real-time elapsed duration ticker while generation is active
  const [liveElapsed, setLiveElapsed] = useState<string>("0.0");
  useEffect(() => {
    if (!isGenerating || isUser) return;
    const start = message.createdAt || Date.now();
    const update = () => {
      const elapsedSec = (Date.now() - start) / 1000;
      setLiveElapsed(elapsedSec.toFixed(1));
    };
    update();
    const timer = setInterval(update, 100);
    return () => clearInterval(timer);
  }, [isGenerating, isUser, message.createdAt]);

  // Plain-English agent steps (prefer explicit agentSteps; gracefully derive from legacy toolCalls)
  const displaySteps = useMemo(() => {
    if (message.agentSteps && message.agentSteps.length > 0) {
      return message.agentSteps;
    }
    return deriveAgentStepsFromToolCalls(message.toolCalls);
  }, [message.agentSteps, message.toolCalls]);

  const toolCallsById = useMemo(() => {
    const map = new Map<string, ToolCallItem>();
    if (message.toolCalls) {
      for (const tc of message.toolCalls) {
        if (tc.id) map.set(tc.id, tc);
      }
    }
    return map;
  }, [message.toolCalls]);

  // Expanded by default while generating; collapsible summary after completion
  const [stepsExpanded, setStepsExpanded] = useState<boolean>(isGenerating);
  const [userToggledSteps, setUserToggledSteps] = useState<boolean>(false);
  const [expandedTechIds, setExpandedTechIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!userToggledSteps) {
      setStepsExpanded(isGenerating);
    }
  }, [isGenerating, userToggledSteps]);

  const handleToggleSteps = () => {
    setUserToggledSteps(true);
    setStepsExpanded((prev) => !prev);
  };

  const toggleTechDetail = (stepId: string) => {
    setExpandedTechIds((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const stepSummary = useMemo(() => {
    const total = displaySteps.length;
    const errorCount = displaySteps.filter((s) => s.status === "error").length;
    const runningStep = displaySteps.find((s) => s.status === "running");

    if (isGenerating && runningStep) {
      return `${runningStep.description}…`;
    }
    const label = total === 1 ? "1 step" : `${total} steps`;
    const durationPart =
      message.durationMs !== undefined ? ` · ${formatDurationMs(message.durationMs)}` : "";
    if (errorCount > 0) {
      return `Completed ${label} (${errorCount} failed)${durationPart}`;
    }
    return `Completed ${label}${durationPart}`;
  }, [displaySteps, isGenerating, message.durationMs]);

  return (
    <div
      ref={refCallback}
      className={`flex flex-col ${isUser ? "items-end" : "items-start"} font-hud select-text w-full min-w-0`}
    >
      {/* Header Info */}
      <div className="flex items-center gap-1.5 text-[9px] text-cyan-500/60 mb-0.5 px-1 uppercase tracking-wider select-none w-full">
        {isUser ? (
          <>
            <span>OPERATOR</span>
            <User className="w-2.5 h-2.5 text-cyan-400" />
            <span>· {formattedTime}</span>
          </>
        ) : (
          <>
            <Bot className="w-2.5 h-2.5 text-amber-400" />
            <span className="text-amber-400/80 font-bold">TACTICAL AI</span>
            <span>· {formattedTime}</span>

            {/* Total Elapsed Prompt Time */}
            {(isGenerating || message.durationMs !== undefined) && (
              <span
                data-testid="message-elapsed-time"
                className="ml-auto inline-flex items-center gap-1 text-[9px] font-mono font-medium text-amber-400/70"
                title="Total response time"
              >
                <Clock
                  className={`w-2.5 h-2.5 ${
                    isGenerating ? "text-cyan-400 animate-spin" : "text-amber-400/60"
                  }`}
                />
                <span>{isGenerating ? `${liveElapsed}s` : formatDurationMs(message.durationMs)}</span>
              </span>
            )}
          </>
        )}
      </div>

      {/* Bubble Container */}
      <div
        className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed border break-words [overflow-wrap:anywhere] min-w-0 ${
          isUser
            ? "bg-cyan-950/40 border-cyan-500/40 text-cyan-100 shadow-[0_0_10px_rgba(0,229,255,0.15)]"
            : "bg-[#090b10] border-amber-500/30 text-amber-100/90 shadow-[0_0_12px_rgba(255,145,0,0.1)]"
        }`}
      >
        {/* Plain-English Agent Steps Timeline */}
        {!isUser && displaySteps.length > 0 && (
          <div
            data-testid="agent-steps-panel"
            className="mb-2 rounded border border-amber-500/30 bg-black/40 select-none overflow-hidden"
          >
            <button
              type="button"
              data-testid="agent-steps-toggle"
              onClick={handleToggleSteps}
              aria-expanded={stepsExpanded}
              className="w-full flex items-center gap-1.5 px-2 py-1 text-left text-[10px] text-amber-200/90 hover:bg-amber-500/10 transition-colors"
            >
              {stepsExpanded ? (
                <ChevronDown className="w-3 h-3 text-amber-400/80 shrink-0" />
              ) : (
                <ChevronRight className="w-3 h-3 text-amber-400/80 shrink-0" />
              )}
              {isGenerating ? (
                <Loader2 className="w-3 h-3 text-cyan-400 animate-spin shrink-0" />
              ) : displaySteps.some((s) => s.status === "error") ? (
                <AlertCircle className="w-3 h-3 text-red-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              )}
              <span data-testid="agent-steps-summary" className="font-sans font-medium truncate">
                {stepSummary}
              </span>
            </button>

            {stepsExpanded && (
              <ol
                data-testid="agent-steps-list"
                className="border-t border-amber-500/20 px-2 py-1.5 space-y-1.5"
              >
                {displaySteps.map((step, idx) => {
                  const linkedTool = step.toolCallId
                    ? toolCallsById.get(step.toolCallId)
                    : undefined;
                  const showTech = Boolean(expandedTechIds[step.id]);

                  return (
                    <li
                      key={step.id || idx}
                      data-testid={`agent-step-${idx}`}
                      className="text-[11px] font-sans"
                    >
                      <div className="flex items-start gap-1.5">
                        <span className="mt-0.5 shrink-0">
                          {step.status === "running" ? (
                            <Loader2
                              aria-label="Running"
                              className="w-3 h-3 text-cyan-400 animate-spin"
                            />
                          ) : step.status === "error" ? (
                            <AlertCircle aria-label="Failed" className="w-3 h-3 text-red-400" />
                          ) : (
                            <CheckCircle2
                              aria-label="Completed"
                              className="w-3 h-3 text-emerald-400"
                            />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`leading-snug ${
                                step.status === "error"
                                  ? "text-red-300"
                                  : step.status === "running"
                                    ? "text-cyan-200"
                                    : "text-amber-100/90"
                              }`}
                            >
                              {step.description}
                            </span>
                            <div className="ml-auto shrink-0 flex items-center gap-1.5">
                              <span
                                data-testid={`tool-step-${idx}`}
                                className="px-1 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[8px] font-mono text-amber-300 font-semibold"
                              >
                                STEP {step.iteration}
                              </span>
                              {step.durationMs !== undefined && (
                                <span
                                  data-testid={`tool-duration-${idx}`}
                                  className="inline-flex items-center gap-0.5 text-amber-400/80 text-[9px] font-mono"
                                >
                                  <Clock className="w-2 h-2 text-amber-400/40" />
                                  {formatDurationMs(step.durationMs)}
                                </span>
                              )}
                              {linkedTool && (
                                <button
                                  type="button"
                                  data-testid={`agent-step-tech-toggle-${idx}`}
                                  onClick={() => toggleTechDetail(step.id)}
                                  title="Toggle technical details"
                                  className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] font-mono text-amber-400/70 hover:text-amber-200 hover:bg-amber-500/15 transition-colors"
                                >
                                  <Code2 className="w-2.5 h-2.5" />
                                  <span>Details</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {step.detail && (
                            <p
                              data-testid={`agent-step-detail-${idx}`}
                              className={`text-[10px] mt-0.5 leading-snug ${
                                step.status === "error" ? "text-red-300/80" : "text-amber-200/60"
                              }`}
                            >
                              {step.detail}
                            </p>
                          )}

                          {linkedTool && showTech && (
                            <div
                              data-testid={`agent-step-tech-${idx}`}
                              className="mt-1 p-1.5 rounded bg-black/60 border border-amber-500/20 font-mono text-[9px] text-amber-300/80 space-y-0.5 select-text"
                            >
                              <div>
                                <span className="text-amber-500/70">Tool: </span>
                                <span>{linkedTool.name}</span>
                              </div>
                              {linkedTool.arguments && (
                                <div className="break-all">
                                  <span className="text-amber-500/70">Args: </span>
                                  <span>{linkedTool.arguments}</span>
                                </div>
                              )}
                              {linkedTool.result && (
                                <div className="break-all line-clamp-3">
                                  <span className="text-amber-500/70">Result: </span>
                                  <span>{linkedTool.result}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}

        {/* Message Content */}
        {message.content ? (
          <div className="font-sans leading-relaxed break-words [overflow-wrap:anywhere] min-w-0">
            <MarkdownPreview
              content={message.content}
              variant={isUser ? "cyan" : "amber"}
              hideEmptyPlaceholder
              className="text-xs break-words [overflow-wrap:anywhere] min-w-0"
            />
          </div>
        ) : isGenerating ? (
          <span className="inline-flex items-center gap-1 text-cyan-400/60 italic text-[11px]">
            <Sparkles className="w-3 h-3 animate-spin" /> Generating response...
          </span>
        ) : null}
      </div>
    </div>
  );
};
