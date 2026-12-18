import { StatusCodes } from "http-status-codes";

import { AppError } from "../../common/utils/app-error";
import { fetchWithTimeout } from "../../common/utils/fetch-with-timeout";
import { env } from "../../config/env";
import { BkashPaymentAttemptModel } from "./customer.model";

function safeStringValue(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

// Low-level bKash tokenized-checkout gateway client.
// Extracted from customer.service.ts to keep the gateway transport concerns
// isolated from the customer order/business logic.

function getBkashConfig() {
  if (
    !env.BKASH_BASE_URL ||
    !env.BKASH_USERNAME ||
    !env.BKASH_PASSWORD ||
    !env.BKASH_APP_KEY ||
    !env.BKASH_APP_SECRET
  ) {
    throw new AppError(
      StatusCodes.INTERNAL_SERVER_ERROR,
      "BKASH_NOT_CONFIGURED",
      "bKash is not configured yet on the server",
    );
  }

  return {
    baseUrl: env.BKASH_BASE_URL.replace(/\/+$/, ""),
    username: env.BKASH_USERNAME,
    password: env.BKASH_PASSWORD,
    appKey: env.BKASH_APP_KEY,
    appSecret: env.BKASH_APP_SECRET,
  };
}

export function hasBkashGatewayConfig() {
  return Boolean(
    env.BKASH_BASE_URL &&
      env.BKASH_USERNAME &&
      env.BKASH_PASSWORD &&
      env.BKASH_APP_KEY &&
      env.BKASH_APP_SECRET,
  );
}

/** bKash's documented API timeout. A shorter client timeout can mark a payment "failed"
 *  while bKash is still completing it (customer charged, no order) — so we wait the full 30s
 *  and, when there is still no answer, verify with Query Payment instead of guessing. */
const BKASH_TIMEOUT_MS = 30_000;

/**
 * "No reliable answer" from bKash (timeout, network error, 5xx, non-JSON body). The payment
 * state is UNKNOWN — callers must check it with Query Payment, never treat it as failed.
 */
export const BKASH_UNCERTAIN_CODE = "BKASH_GATEWAY_UNCERTAIN";

export function isBkashUncertainError(error: unknown) {
  return error instanceof AppError && error.code === BKASH_UNCERTAIN_CODE;
}

async function postBkashJson<T>(params: {
  url: string;
  headers?: Record<string, string>;
  body: Record<string, unknown>;
}) {
  let response: Response;
  try {
    response = await fetchWithTimeout(params.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(params.headers ?? {}),
      },
      body: JSON.stringify(params.body),
      timeoutMs: BKASH_TIMEOUT_MS,
    });
  } catch {
    throw new AppError(StatusCodes.BAD_GATEWAY, BKASH_UNCERTAIN_CODE, "bKash did not respond in time");
  }

  const rawText = await response.text().catch(() => "");
  let payload: Record<string, unknown> = {};
  if (rawText) {
    try {
      payload = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      // An HTML/plain error page from a proxy — we can't tell what happened.
      throw new AppError(StatusCodes.BAD_GATEWAY, BKASH_UNCERTAIN_CODE, "bKash returned an unreadable response");
    }
  }

  if (response.status >= 500) {
    throw new AppError(StatusCodes.BAD_GATEWAY, BKASH_UNCERTAIN_CODE, "bKash is temporarily unavailable");
  }

  if (!response.ok) {
    throw new AppError(
      StatusCodes.BAD_GATEWAY,
      "BKASH_GATEWAY_ERROR",
      typeof payload.errorMessage === "string"
        ? payload.errorMessage
        : typeof payload.statusMessage === "string"
          ? payload.statusMessage
          : "bKash gateway request failed",
    );
  }

  if (
    (typeof payload.statusCode === "string" && payload.statusCode !== "0000") ||
    typeof payload.errorCode === "string"
  ) {
    throw new AppError(
      StatusCodes.BAD_GATEWAY,
      "BKASH_GATEWAY_ERROR",
      typeof payload.errorMessage === "string"
        ? payload.errorMessage
        : typeof payload.statusMessage === "string"
          ? payload.statusMessage
          : "bKash gateway request failed",
    );
  }

  return payload as T;
}

type BkashTokenResponse = { id_token: string; refresh_token?: string; expires_in?: number | string };

// bKash id_tokens live ~1 hour. Re-granting for every call is discouraged (and can be throttled),
// so the token is cached and refreshed shortly before it expires. One in-flight request at a time.
let tokenCache: { idToken: string; refreshToken: string; expiresAt: number; baseUrl: string } | null = null;
let tokenInFlight: Promise<{ id_token: string }> | null = null;
const TOKEN_SAFETY_MS = 5 * 60_000;

async function requestBkashToken(kind: "grant" | "refresh", refreshToken?: string) {
  const config = getBkashConfig();
  const response = await postBkashJson<BkashTokenResponse>({
    url: `${config.baseUrl}/tokenized/checkout/token/${kind}`,
    headers: {
      username: config.username,
      password: config.password,
    },
    body: {
      app_key: config.appKey,
      app_secret: config.appSecret,
      ...(kind === "refresh" ? { refresh_token: refreshToken } : {}),
    },
  });
  if (!response.id_token) {
    throw new AppError(StatusCodes.BAD_GATEWAY, "BKASH_GATEWAY_ERROR", "bKash did not return a token");
  }
  const lifetimeMs = Math.max(60, Number(response.expires_in) || 3600) * 1000;
  tokenCache = {
    idToken: response.id_token,
    refreshToken: response.refresh_token || refreshToken || "",
    expiresAt: Date.now() + lifetimeMs,
    baseUrl: config.baseUrl,
  };
  return { id_token: response.id_token };
}

async function grantBkashToken() {
  const config = getBkashConfig();
  if (tokenCache && tokenCache.baseUrl === config.baseUrl && tokenCache.expiresAt - TOKEN_SAFETY_MS > Date.now()) {
    return { id_token: tokenCache.idToken };
  }
  if (!tokenInFlight) {
    const cached = tokenCache && tokenCache.baseUrl === config.baseUrl ? tokenCache : null;
    tokenInFlight = (async () => {
      if (cached?.refreshToken) {
        try {
          return await requestBkashToken("refresh", cached.refreshToken);
        } catch {
          // refresh token expired / rejected → fall back to a fresh grant
        }
      }
      return requestBkashToken("grant");
    })().finally(() => {
      tokenInFlight = null;
    });
  }
  return tokenInFlight;
}

/** Drop the cached token (e.g. bKash said it's invalid) so the next call grants a new one. */
export function resetBkashTokenCache() {
  tokenCache = null;
}

export async function createBkashUrlPayment(params: {
  amount: number;
  payerReference: string;
  merchantInvoiceNumber: string;
  callbackURL: string;
}) {
  const config = getBkashConfig();
  const token = await grantBkashToken();

  return postBkashJson<{
    paymentID: string;
    bkashURL: string;
  }>({
    url: `${config.baseUrl}/tokenized/checkout/create`,
    headers: {
      Authorization: token.id_token,
      "X-APP-Key": config.appKey,
    },
    body: {
      mode: "0011",
      payerReference: params.payerReference,
      callbackURL: params.callbackURL,
      amount: params.amount.toFixed(2),
      currency: "BDT",
      intent: "sale",
      merchantInvoiceNumber: params.merchantInvoiceNumber,
    },
  });
}

export async function executeBkashPayment(paymentID: string) {
  const config = getBkashConfig();
  const token = await grantBkashToken();

  return postBkashJson<{
    paymentID: string;
    trxID?: string;
    transactionStatus?: string;
    amount?: string;
    currency?: string;
    merchantInvoiceNumber?: string;
    statusCode?: string;
    payerReference?: string;
    customerMsisdn?: string;
  }>({
    url: `${config.baseUrl}/tokenized/checkout/execute`,
    headers: {
      Authorization: token.id_token,
      "X-APP-Key": config.appKey,
    },
    body: {
      paymentID,
    },
  });
}

export async function queryBkashPaymentStatus(paymentID: string) {
  const config = getBkashConfig();
  const token = await grantBkashToken();

  return postBkashJson<{
    paymentID?: string;
    trxID?: string;
    transactionStatus?: string;
    amount?: string;
    currency?: string;
    statusCode?: string;
    statusMessage?: string;
    merchantInvoiceNumber?: string;
    payerReference?: string;
    customerMsisdn?: string;
  }>({
    url: `${config.baseUrl}/tokenized/checkout/payment/status`,
    headers: {
      Authorization: token.id_token,
      "X-APP-Key": config.appKey,
    },
    body: {
      paymentID,
    },
  });
}

export function maskBkashWalletNumber(value: string) {
  const normalized = value.trim();
  if (normalized.length < 7) return normalized ? "***" : "";
  return `${normalized.slice(0, 4)}****${normalized.slice(-3)}`;
}

export function safeBkashProviderResponse(value: unknown) {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  const allowedKeys = [
    "paymentID",
    "bkashURL",
    "callbackURL",
    "trxID",
    "transactionStatus",
    "statusCode",
    "statusMessage",
    "errorCode",
    "errorMessage",
    "amount",
    "currency",
    "intent",
    "merchantInvoiceNumber",
    "paymentExecuteTime",
    "payerReference",
    "customerMsisdn",
  ];
  return allowedKeys.reduce<Record<string, unknown>>((next, key) => {
    if (source[key] !== undefined) {
      next[key] = source[key];
    }
    return next;
  }, {});
}

export function getBkashProviderCode(value: unknown) {
  if (!value || typeof value !== "object") return "";
  const source = value as Record<string, unknown>;
  return safeStringValue(source.statusCode ?? source.errorCode);
}

export function getBkashProviderMessage(value: unknown) {
  if (!value || typeof value !== "object") return "";
  const source = value as Record<string, unknown>;
  return safeStringValue(source.statusMessage ?? source.errorMessage);
}

export function isBkashCompletedTransaction(
  status: string,
  response: Record<string, unknown>,
) {
  // Only bKash's own "Completed" status (with a trxID) counts as paid. A trxID by itself is
  // NOT proof — it can be present on non-completed states.
  return (
    status.trim().toLowerCase() === "completed" &&
    typeof response.trxID === "string" &&
    response.trxID.trim().length > 0
  );
}

/**
 * Full check of an Execute / Query Payment response before we treat money as received:
 * status Completed + trxID, same paymentID we created, same amount we charged, and (when bKash
 * echoes it) the same merchantInvoiceNumber. Returns the reason when it does not match.
 */
export function verifyBkashCompletedPayment(
  response: Record<string, unknown>,
  expected: { paymentID: string; amount: number; merchantInvoiceNumber?: string },
): { ok: true; trxID: string } | { ok: false; reason: string } {
  const status = safeStringValue(response.transactionStatus);
  if (!isBkashCompletedTransaction(status, response)) {
    return { ok: false, reason: `Transaction status is "${status || "unknown"}", not Completed` };
  }
  const statusCode = safeStringValue(response.statusCode);
  if (statusCode && statusCode !== "0000") {
    return { ok: false, reason: `bKash status code ${statusCode}` };
  }
  const paymentID = safeStringValue(response.paymentID);
  if (paymentID && paymentID !== expected.paymentID) {
    return { ok: false, reason: "bKash paymentID does not match this checkout" };
  }
  const amount = Number.parseFloat(safeStringValue(response.amount));
  if (!Number.isFinite(amount) || Math.abs(amount - expected.amount) > 0.01) {
    return { ok: false, reason: `Paid amount ${safeStringValue(response.amount) || "missing"} does not match order total ${expected.amount.toFixed(2)}` };
  }
  const invoice = safeStringValue(response.merchantInvoiceNumber);
  if (invoice && expected.merchantInvoiceNumber && invoice !== expected.merchantInvoiceNumber) {
    return { ok: false, reason: "merchantInvoiceNumber does not match this checkout" };
  }
  return { ok: true, trxID: safeStringValue(response.trxID) };
}

export function isBkashTerminalFailedTransaction(status: string) {
  const normalized = status.trim().toLowerCase();
  return [
    "cancelled",
    "canceled",
    "failed",
    "failure",
    "expired",
    "void",
  ].includes(normalized);
}

export async function updateBkashPaymentAttempt(
  attemptId: unknown,
  params: {
    event: string;
    status?: string;
    paymentStatus?: string;
    orderFinalizationStatus?: string;
    note?: string;
    reason?: string;
    paymentID?: string;
    transactionId?: string;
    walletNumber?: string;
    payerReference?: string;
    customerMsisdn?: string;
    orderId?: unknown;
    failureStage?: string;
    failureReason?: string;
    providerResponse?: unknown;
    metadata?: Record<string, unknown>;
    timestamps?: Record<string, Date | null>;
  },
) {
  if (!attemptId) return null;
  const providerResponse = safeBkashProviderResponse(params.providerResponse);
  const providerCode = getBkashProviderCode(providerResponse);
  const providerMessage = getBkashProviderMessage(providerResponse);
  const update: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (params.status) update.status = params.status;
  if (params.paymentStatus) update.paymentStatus = params.paymentStatus;
  if (params.orderFinalizationStatus) {
    update.orderFinalizationStatus = params.orderFinalizationStatus;
  }
  if (params.paymentID !== undefined) update.paymentID = params.paymentID;
  if (params.transactionId !== undefined) update.transactionId = params.transactionId;
  if (params.walletNumber !== undefined) update.walletNumber = params.walletNumber;
  if (params.payerReference !== undefined) update.payerReference = params.payerReference;
  if (params.customerMsisdn !== undefined) update.customerMsisdn = params.customerMsisdn;
  if (params.orderId) update.orderId = params.orderId;
  if (params.failureStage !== undefined) update.failureStage = params.failureStage;
  if (params.failureReason !== undefined) update.failureReason = params.failureReason;
  if (Object.keys(providerResponse).length) update.providerResponse = providerResponse;
  Object.entries(params.timestamps ?? {}).forEach(([key, value]) => {
    update[key] = value;
  });

  return BkashPaymentAttemptModel.findByIdAndUpdate(
    attemptId,
    {
      $set: update,
      $push: {
        events: {
          event: params.event,
          status: params.status ?? "",
          paymentStatus: params.paymentStatus ?? "",
          note: params.note ?? "",
          reason: params.reason ?? "",
          providerStatus: safeStringValue((providerResponse as any).transactionStatus),
          providerCode,
          providerMessage,
          metadata: params.metadata ?? {},
          occurredAt: new Date(),
        },
      },
    },
    { new: true },
  );
}
