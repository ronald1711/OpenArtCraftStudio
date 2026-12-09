import { useRef, type RefObject } from "react";

export type MentionSource = {
  id: string;
  kind: "image" | "video" | "audio" | "startframe" | "endframe";
  preview?: string;
  description: string;
};
export type ReferenceMention = MentionSource & { alias: string };

// Keep aliases attached to identities even when a reference is removed or reordered.
export function assignReferenceMentions(
  sources: MentionSource[],
  registry: Map<string, string>,
): ReferenceMention[] {
  return sources.map((source) => {
    let alias = registry.get(source.id);
    if (!alias) {
      let n = 1;
      alias =
        source.kind === "startframe" || source.kind === "endframe"
          ? source.kind
          : `${source.kind}${n}`;
      while ([...registry.values()].includes(alias))
        alias = `${source.kind}${++n}`;
      registry.set(source.id, alias);
    }
    return { ...source, alias };
  });
}
// Image prompt state survives page navigation, so its identities must survive too.
const sessionRegistries = new Map<string, Map<string, string>>();
export function useReferenceMentions(sources: MentionSource[], scope?: string) {
  if (scope && !sessionRegistries.has(scope))
    sessionRegistries.set(scope, new Map());
  const registry = useRef(
    scope ? sessionRegistries.get(scope)! : new Map<string, string>(),
  );
  return assignReferenceMentions(sources, registry.current);
}
export function resolveReferenceMentions(
  prompt: string,
  mentions: ReferenceMention[],
): string {
  return prompt.replace(
    /(?<![\w@])@(image\d+|video\d+|audio\d+|startframe\d*|endframe\d*)\b/gi,
    (_, alias: string) => {
      const mention = mentions.find((m) => m.alias === alias.toLowerCase());
      if (!mention)
        throw new Error(
          `Reference @${alias} is missing or inactive. Attach it again or remove the mention.`,
        );
      return mention.description;
    },
  );
}
export function ReferenceMentionPicker({
  mentions,
  prompt,
  onChange,
  editor,
}: {
  mentions: ReferenceMention[];
  prompt: string;
  onChange: (value: string) => void;
  editor: RefObject<HTMLTextAreaElement | null>;
}) {
  if (!mentions.length) return null;
  const caret = editor.current?.selectionStart ?? prompt.length;
  const match = prompt.slice(0, caret).match(/@([a-z0-9]*)$/i);
  const options = match
    ? mentions.filter((m) => m.alias.startsWith(match[1].toLowerCase()))
    : mentions;
  return (
    <div className="space-y-2" role="group" aria-label="Reference mentions">
      <p className="text-xs opacity-70">
        Type @ or click a reference to insert it. Mentions follow the attached
        file.
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((m) => (
          <button
            key={m.id}
            type="button"
            title={m.description}
            className="flex items-center gap-2 rounded-lg border border-ui-controls-border bg-ui-controls px-2 py-2 text-xs"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const start = editor.current?.selectionStart ?? prompt.length;
              const end = editor.current?.selectionEnd ?? start;
              const fragment = prompt.slice(0, start).match(/@[a-z0-9]*$/i);
              const from = fragment ? start - fragment[0].length : start;
              const text = `@${m.alias} `;
              onChange(prompt.slice(0, from) + text + prompt.slice(end));
              requestAnimationFrame(() => {
                editor.current?.focus();
                editor.current?.setSelectionRange(
                  from + text.length,
                  from + text.length,
                );
              });
            }}
          >
            {m.preview && (
              <img
                src={m.preview}
                alt=""
                className="h-7 w-7 rounded object-cover"
              />
            )}
            @{m.alias}
          </button>
        ))}
      </div>
      {match && !options.length && (
        <p role="status" className="text-xs">
          No attached reference matches this mention.
        </p>
      )}
    </div>
  );
}
