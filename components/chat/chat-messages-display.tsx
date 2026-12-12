import { type UIMessage } from "ai";
import { AnimatedDots, ChatMessage } from "./chat-message";
import { useTranslations } from "next-intl";
import { type UIEvent, useCallback, useRef } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertCircle } from "lucide-react";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { MAX_MESSAGES_PER_DAY } from "@/lib/constants/app_validation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface ChatMessagesDisplayProps {
  messages: UIMessage[];
  error?: Error;
  isWaiting: boolean;
}

// How close to the bottom (px) still counts as "at the bottom".
const STICK_TO_BOTTOM_THRESHOLD = 32;

export function ChatMessagesDisplay({
  messages,
  error,
  isWaiting,
}: ChatMessagesDisplayProps) {
  // The assistant's reply row shows its own dots; avoid a second placeholder.
  const showWaiting = isWaiting && messages.at(-1)?.role !== "assistant";
  const lastUserIndex = messages.findLastIndex((m) => m.role === "user");
  // Follow new content unless the user scrolled up to read.
  const stickToBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);

  /** Detaches on any upward scroll; re-attaches on scrolling down to the bottom. */
  const onScrollCapture = (event: UIEvent<HTMLDivElement>) => {
    const viewport = event.target as HTMLElement;
    if (viewport.dataset.slot !== "scroll-area-viewport") return;
    const gap =
      viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    const movedUp = viewport.scrollTop < lastScrollTopRef.current;
    // Direction is the intent: a gap alone can just be content growing before
    // we catch up, and gap <= 1 while moving up is a clamp after content shrank.
    if (movedUp && gap > 1) stickToBottomRef.current = false;
    else if (!movedUp && gap < STICK_TO_BOTTOM_THRESHOLD)
      stickToBottomRef.current = true;
    lastScrollTopRef.current = viewport.scrollTop;
  };

  /** Keeps the view at the bottom while content grows, if attached. */
  const followContent = useCallback((content: HTMLDivElement | null) => {
    const viewport = content?.closest<HTMLElement>(
      '[data-slot="scroll-area-viewport"]'
    );
    if (!content || !viewport) return;
    const observer = new ResizeObserver(() => {
      if (!stickToBottomRef.current) return;
      viewport.scrollTop = viewport.scrollHeight;
      // Record our own jump, or it would hide a small upward scroll after it.
      lastScrollTopRef.current = viewport.scrollTop;
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
    };
  }, []);

  /** Sending a message re-attaches to the bottom. */
  const reattachOnSend = useCallback((node: HTMLDivElement | null) => {
    if (node) stickToBottomRef.current = true;
  }, []);

  return (
    <ScrollArea className="h-full" onScrollCapture={onScrollCapture}>
      {/* No browser scroll anchoring: it fights the follow/detach logic. */}
      <div
        ref={followContent}
        className="grow p-4 space-y-4 rounded-lg [overflow-anchor:none]"
      >
        {messages.map((message, index) => (
          <div
            key={message.id}
            ref={index === lastUserIndex ? reattachOnSend : undefined}
          >
            <ChatMessage message={message} />
          </div>
        ))}

        {showWaiting && (
          <div className="flex w-full mt-4">
            <div className="flex w-full items-center gap-3 max-w-[95%]">
              <Avatar className="h-8 w-8 shrink-0 self-center">
                <AvatarImage src="/logo.svg" alt="Vibe Cooking Logo" />
                <AvatarFallback className="bg-accent text-accent-foreground">
                  🍳
                </AvatarFallback>
              </Avatar>
              <div className="rounded-lg px-4 py-3 w-fit">
                <AnimatedDots />
              </div>
            </div>
          </div>
        )}

        {error && <ErrorMessage error={error} />}
      </div>
    </ScrollArea>
  );
}

function ErrorMessage({ error }: { error: Error }) {
  const t = useTranslations("chat");
  return (
    <Alert variant="destructive" className="my-4 animate-in fade-in">
      <AlertCircle className="h-5 w-5" />
      <AlertTitle>{t("errorTitle")}</AlertTitle>
      <AlertDescription>
        {error.message === "Rate Limit Exceeded"
          ? t("rateLimit", { max: MAX_MESSAGES_PER_DAY })
          : error.message || t("genericError")}
      </AlertDescription>
    </Alert>
  );
}
