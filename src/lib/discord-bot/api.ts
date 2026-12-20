/** A small Discord REST client for the bot: rate limits, audit-log reasons and file uploads. */

export const API = "https://discord.com/api/v10";

export class DiscordError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | null,
    message: string,
  ) {
    super(message);
  }
}

/** Discord error codes worth a friendly sentence. */
const FRIENDLY: Record<number, string> = {
  10007: "That member isn't in the server.",
  10013: "Discord doesn't know that user.",
  10026: "That user isn't banned.",
  10008: "That message no longer exists.",
  10003: "That channel no longer exists.",
  50001: "The bot can't see that channel.",
  50007: "That member doesn't accept DMs from the bot.",
  50013:
    "The bot is missing a permission, or its role is below that member's. Move the Refract role higher in Server Settings → Roles.",
  50034: "Discord only bulk-deletes messages from the last 14 days.",
  30005: "The server has reached Discord's limit of 250 roles.",
  30013: "The server has reached Discord's limit of 500 channels.",
};

export const friendly = (error: unknown) =>
  error instanceof DiscordError
    ? (error.code !== null && FRIENDLY[error.code]) || error.message
    : "Something went wrong talking to Discord.";

/** The full reason for the bot's console: Discord's explanation, or the error's own message. */
export const detail = (error: unknown) =>
  error instanceof DiscordError
    ? friendly(error)
    : error instanceof Error
      ? error.message || error.name
      : String(error);

export type Upload = { name: string; data: string | Uint8Array; type?: string };

export type RequestOptions = {
  /** Shown in the server's audit log. */
  reason?: string;
  files?: Upload[];
  /** Webhook calls (interaction follow-ups) don't send the bot token. */
  noAuth?: boolean;
};

export type Discord = <T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  opts?: RequestOptions,
) => Promise<T>;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function discordClient(token: string, fetcher: typeof fetch = fetch): Discord {
  return async function request<T>(
    method: string,
    path: string,
    body?: unknown,
    opts: RequestOptions = {},
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const headers: Record<string, string> = {
        "user-agent": "DiscordBot (https://refract.owengjaltema2.workers.dev, 1.0)",
      };
      if (!opts.noAuth) headers.authorization = `Bot ${token}`;
      if (opts.reason)
        headers["x-audit-log-reason"] = encodeURIComponent(opts.reason.slice(0, 400));
      let payload: BodyInit | undefined;
      if (opts.files?.length) {
        const form = new FormData();
        form.append(
          "payload_json",
          JSON.stringify({
            ...(body as object),
            attachments: opts.files.map((f, id) => ({ id, filename: f.name })),
          }),
        );
        opts.files.forEach((f, id) =>
          form.append(
            `files[${id}]`,
            new Blob([typeof f.data === "string" ? f.data : f.data.slice().buffer], {
              type: f.type ?? "text/plain",
            }),
            f.name,
          ),
        );
        payload = form;
      } else if (body !== undefined) {
        headers["content-type"] = "application/json";
        payload = JSON.stringify(body);
      }
      const res = await fetcher(`${API}${path}`, { method, headers, body: payload });
      if (res.status === 429 && attempt < 3) {
        const info = (await res.json().catch(() => ({}))) as { retry_after?: number };
        await wait(Math.min(10, info.retry_after ?? 1) * 1000 + 100);
        continue;
      }
      if (res.status === 204) return undefined as T;
      const data = (await res.json().catch(() => null)) as
        (T & { code?: number; message?: string }) | null;
      if (!res.ok) {
        throw new DiscordError(
          res.status,
          typeof data?.code === "number" ? data.code : null,
          data?.message ?? `Discord answered ${res.status}`,
        );
      }
      return data as T;
    }
  };
}
