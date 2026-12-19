import { ImageOff } from "lucide-react";
import { useState } from "react";
import type { ChatMessage } from "../../lib/engine";

function Photo({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !/^https?:\/\//.test(url)) {
    return (
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-4 text-xs text-neutral-500">
        <ImageOff size={16} className="shrink-0" /> Картинка не загрузилась
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="max-h-64 w-full object-cover"
    />
  );
}

interface Props {
  message: ChatMessage;
  onPress: (blockId: string, buttonId: string) => void;
}

export function MessageBubble({ message, onPress }: Props) {
  if (message.from === "system") {
    return <p className="mx-auto w-fit max-w-[90%] rounded-full bg-white/10 px-3 py-1 text-center text-xs text-neutral-300">{message.text}</p>;
  }
  if (message.from === "user") {
    return (
      <p data-testid="user-message" className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-[4px] bg-paper px-3 py-2 text-sm break-words whitespace-pre-wrap text-ink">
        {message.text}
      </p>
    );
  }
  return (
    <div data-testid="bot-message" className="w-fit max-w-[85%] min-w-40 space-y-1">
      <div className="overflow-hidden rounded-2xl rounded-bl-[4px] border border-white/10 bg-card">
        {message.imageUrl && <Photo key={message.imageUrl} url={message.imageUrl} />}
        {message.text && <p className="px-3 py-2 text-sm break-words whitespace-pre-wrap">{message.text}</p>}
      </div>
      {message.buttons?.map((row) => (
        <div key={row[0]!.id} className="flex gap-1">
          {row.map((button) =>
            button.url !== undefined ? (
              <a
                key={button.id}
                href={/^https?:\/\//.test(button.url) ? button.url : undefined}
                target="_blank"
                rel="noreferrer noopener"
                className="min-w-0 flex-1 truncate rounded-lg bg-white/10 px-2 py-1.5 text-center text-sm font-medium transition-colors hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-paper"
              >
                ↗ {button.label || " "}
              </a>
            ) : (
            <button
              key={button.id}
              type="button"
              onClick={() => onPress(message.blockId, button.id)}
              className="min-w-0 flex-1 truncate rounded-lg bg-white/10 px-2 py-1.5 text-sm font-medium transition-colors hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-paper"
            >
              {button.label || " "}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
