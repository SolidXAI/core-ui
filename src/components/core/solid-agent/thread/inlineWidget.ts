/**
 * A widget the agent sent as its text reply: `{"widgetName": "...", "data": {...} | "<json>"}`.
 * A reply may also carry several, in order: `{"widgets": [<envelope>, ...]}`.
 */
export type InlineChatWidget = { widget: string; data: Record<string, any> };
export type InlineChatWidgetState =
    | { state: "widget"; value: InlineChatWidget; widgets: InlineChatWidget[] }
    | { state: "pending" }
    | { state: "text" };

const ENVELOPE_KEYS = ["widgetName", "widgets"];

/**
 * True while a streamed reply can still become a widget envelope. The agent
 * protocol puts widgetName (or widgets) first, so this checks that key incrementally
 * instead of treating every partial JSON object as a widget.
 */
function isPendingWidgetEnvelope(content: string): boolean {
    let candidate = content.trimStart();
    if (!candidate) return false;

    if (candidate.startsWith("```")) {
        const newline = candidate.indexOf("\n");
        if (newline === -1) return "```json".startsWith(candidate.toLowerCase());
        const fence = candidate.slice(0, newline).trim().toLowerCase();
        if (fence !== "```" && fence !== "```json") return false;
        candidate = candidate.slice(newline + 1).trimStart();
    }

    if (!candidate.startsWith("{")) return false;
    const afterBrace = candidate.slice(1).trimStart();
    if (!afterBrace) return true;
    if (!afterBrace.startsWith('"')) return false;

    const closingQuote = afterBrace.indexOf('"', 1);
    if (closingQuote === -1) {
        const partialKey = afterBrace.slice(1);
        return ENVELOPE_KEYS.some((key) => key.startsWith(partialKey));
    }

    const firstKey = afterBrace.slice(1, closingQuote);
    if (!ENVELOPE_KEYS.includes(firstKey)) return false;

    const afterKey = afterBrace.slice(closingQuote + 1).trimStart();
    return afterKey === "" || afterKey.startsWith(":");
}

const EMBEDDED_ENVELOPE = '{"widgetName"';
const FENCED_BLOCK = /^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm;
const INLINE_CODE = /(`+)(?!`)[^\n]*?[^`\n]\1(?!`)/g;

/**
 * Ranges of `text` where an envelope is example code, not a widget: inline code spans, and fenced
 * blocks that hold more than a lone envelope. A fence holding only an envelope is still a widget.
 */
function exampleCodeRanges(text: string): Array<[number, number]> {
    const fences: Array<[number, number]> = [];
    const ranges: Array<[number, number]> = [];
    let match: RegExpExecArray | null;
    FENCED_BLOCK.lastIndex = 0;
    while ((match = FENCED_BLOCK.exec(text))) {
        const range: [number, number] = [match.index, match.index + match[0].length];
        fences.push(range);
        const body = match[2].trim();
        if (!(body.indexOf(EMBEDDED_ENVELOPE) === 0 && body.charAt(body.length - 1) === "}")) ranges.push(range);
    }
    INLINE_CODE.lastIndex = 0;
    while ((match = INLINE_CODE.exec(text))) {
        const start = match.index;
        if (!fences.some(([fs, fe]) => start >= fs && start < fe)) ranges.push([start, start + match[0].length]);
    }
    return ranges;
}

/** Parses the balanced JSON object starting at `start`, or null when it is not a widget envelope. */
function parseEnvelopeAt(text: string, start: number): { parsed: any; end: number } | null {
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (escape) {
            escape = false;
            continue;
        }
        if (ch === "\\" && inString) {
            escape = true;
            continue;
        }
        if (ch === '"') {
            inString = !inString;
            continue;
        }
        if (inString) continue;
        if (ch === "{") depth++;
        else if (ch === "}") {
            depth--;
            if (depth === 0) {
                try {
                    const parsed = JSON.parse(text.slice(start, i + 1));
                    return parsed && typeof parsed === "object" && typeof parsed.widgetName === "string"
                        ? { parsed, end: i + 1 }
                        : null;
                } catch {
                    return null;
                }
            }
        }
    }
    return null;
}

/** Normalizes one parsed `{"widgetName", "data"}` object, or returns null when it is not one. */
function toInlineWidget(parsed: any): InlineChatWidget | null {
    if (!parsed || typeof parsed !== "object" || typeof parsed.widgetName !== "string") {
        return null;
    }

    const widgetName = parsed.widgetName.trim().toLowerCase();
    let data = parsed.data;

    if (typeof data === "string") {
        try {
            data = JSON.parse(data);
        } catch {
            // Assistant envelopes carry text or raw strings for specific widgets
            if (widgetName === "markdown") data = { text: data };
            else if (widgetName === "code") data = { code: data };
            else if (widgetName === "json") data = { json: data };
            else data = { text: data, raw: data };
        }
    }

    // Support data being an array directly
    if (Array.isArray(data)) {
        if (widgetName === "table") data = { rows: data };
        else if (widgetName === "checklist" || widgetName === "progress") data = { items: data };
        else data = { items: data, data };
    }

    if (!data || typeof data !== "object") return null;
    return { widget: widgetName, data };
}

/** Returns the first widget in a reply, or null when the reply is not that JSON (it then renders as text). */
export function parseWidgetContent(content: unknown): InlineChatWidget | null {
    return parseWidgetListContent(content)?.[0] ?? null;
}

/** Returns every widget in a reply, in order, or null when the reply is not that JSON (it then renders as text). */
export function parseWidgetListContent(content: unknown): InlineChatWidget[] | null {
    if (typeof content !== "string") return null;
    const trimmed = content.trim();
    if (!trimmed) return null;

    let candidate = trimmed;
    // Strip markdown code fences if wrapped in ```json ... ``` or ``` ... ```
    if (candidate.startsWith("```")) {
        const lines = candidate.split("\n");
        if (lines.length >= 2 && lines[lines.length - 1].trim().startsWith("```")) {
            candidate = lines.slice(1, -1).join("\n").trim();
        }
    }

    let parsed: any = null;
    if (candidate.startsWith("{") && candidate.endsWith("}")) {
        try {
            parsed = JSON.parse(candidate);
        } catch {
            // ignore
        }
    }

    if (parsed && typeof parsed === "object" && Array.isArray(parsed.widgets)) {
        const widgets = parsed.widgets
            .map(toInlineWidget)
            .filter((widget: InlineChatWidget | null): widget is InlineChatWidget => widget !== null);
        return widgets.length > 0 ? widgets : null;
    }

    // If candidate wasn't a standalone JSON object, look for embedded {"widgetName" envelope
    if (!parsed || typeof parsed !== "object" || typeof parsed.widgetName !== "string") {
        const codeRanges = exampleCodeRanges(candidate);
        let idx = candidate.indexOf(EMBEDDED_ENVELOPE);
        const envelopes: any[] = [];
        while (idx !== -1) {
            if (!codeRanges.some(([start, end]) => idx >= start && idx < end)) {
                const res = parseEnvelopeAt(candidate, idx);
                if (res) {
                    envelopes.push(res.parsed);
                    idx = candidate.indexOf(EMBEDDED_ENVELOPE, res.end);
                    continue;
                }
            }
            idx = candidate.indexOf(EMBEDDED_ENVELOPE, idx + 1);
        }
        if (envelopes.length === 1) {
            parsed = envelopes[0];
        } else if (envelopes.length > 1) {
            const markdownTexts: string[] = [];
            for (const env of envelopes) {
                const w = (env.widgetName || "").trim().toLowerCase();
                if (w === "" || w === "markdown") {
                    let text = env.data;
                    if (typeof text === "string") {
                        try {
                            const inner = JSON.parse(text);
                            if (typeof inner === "object" && inner && typeof inner.text === "string") {
                                text = inner.text;
                            }
                        } catch {
                            // ignore
                        }
                    } else if (typeof text === "object" && text && typeof text.text === "string") {
                        text = text.text;
                    }
                    if (typeof text === "string" && text.trim()) {
                        markdownTexts.push(text.trim());
                    }
                }
            }
            if (markdownTexts.length > 0) {
                parsed = { widgetName: "markdown", data: markdownTexts.join("\n\n") };
            } else {
                parsed = envelopes[envelopes.length - 1];
            }
        }
    }

    const widget = toInlineWidget(parsed);
    return widget ? [widget] : null;
}

/** Classifies live assistant content without exposing an incomplete JSON envelope as text. */
export function classifyWidgetContent(content: unknown): InlineChatWidgetState {
    const widgets = parseWidgetListContent(content);
    if (widgets) return { state: "widget", value: widgets[0], widgets };
    if (typeof content === "string" && isPendingWidgetEnvelope(content)) return { state: "pending" };
    return { state: "text" };
}

/**
 * Compares two assistant text strings, accounting for JSON serialization / formatting differences
 * and widget markdown envelopes so duplicate turn completions do not append repeated cards.
 */
export function isSameAssistantContent(a: string | undefined, b: string | undefined): boolean {
    const trimA = a?.trim() ?? "";
    const trimB = b?.trim() ?? "";
    if (!trimA && !trimB) return true;
    if (!trimA || !trimB) return false;
    if (trimA === trimB) return true;

    const listA = parseWidgetListContent(trimA);
    const listB = parseWidgetListContent(trimB);
    if (listA && listB) {
        if (listA.length !== listB.length) return false;
        try {
            return listA.every((widget, i) =>
                widget.widget === listB[i].widget && JSON.stringify(widget.data) === JSON.stringify(listB[i].data));
        } catch {
            return false;
        }
    }
    const wa = listA?.length === 1 ? listA[0] : null;
    const wb = listB?.length === 1 ? listB[0] : null;
    if (wa?.widget === "markdown" && typeof wa.data?.text === "string" && wa.data.text.trim() === trimB) {
        return true;
    }
    if (wb?.widget === "markdown" && typeof wb.data?.text === "string" && wb.data.text.trim() === trimA) {
        return true;
    }
    return false;
}

/**
 * Resolves fallback widget name and payload when the primary widget is unregistered or unavailable.
 * Preserves the requested widget name so DefaultUnknownChatWidget reports `Unknown widget: <name>`
 * instead of mislabeling an inline widget reply as `Unhandled event: LlmComplete`.
 */
export function resolveChatWidgetFallback(params: {
    requestedWidget?: string | null;
    defaultWidgetName: string;
    inline: InlineChatWidget | null;
    rawEventData: Record<string, any>;
}): { widgetName: string; eventData: Record<string, any> } {
    const { requestedWidget, defaultWidgetName, inline, rawEventData } = params;
    const baseData = inline ? inline.data : rawEventData;
    if (requestedWidget) {
        const eventData = baseData?.widget === requestedWidget
            ? baseData
            : { ...baseData, widget: requestedWidget };
        return { widgetName: "DefaultUnknownChatWidget", eventData };
    }
    return { widgetName: defaultWidgetName, eventData: baseData };
}
