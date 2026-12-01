import { isSpanContextValid, trace } from "@opentelemetry/api";

class Logger {
  info(message: string, data?: Record<string, unknown>) {
    this.logg("info", message, data);
  }

  warn(message: string, data?: Record<string, unknown>) {
    this.logg("warn", message, data);
  }

  error(message: string, data?: Record<string, unknown>) {
    this.logg("error", message, data);
  }

  private logg(level: "info" | "warn" | "error", message: string, data?: Record<string, unknown>) {
    const span = trace.getActiveSpan()?.spanContext();
    let logglinje: string | Record<string, unknown> = {
      ...this.serialiserData(data),
      level,
      message,
      app: "watson-sak",
      ...(import.meta.env.SSR && {
        environment: process.env.ENVIRONMENT,
        version: process.env.APP_VERSION,
      }),
      ...(span && isSpanContextValid(span) && { trace_id: span.traceId, span_id: span.spanId }),
    };
    if (process.env.NODE_ENV !== "development") {
      logglinje = JSON.stringify(logglinje);
    }
    console[level](logglinje);
  }

  private serialiserData(data?: Record<string, unknown>) {
    if (!data) {
      return {};
    }
    const serialisert: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value instanceof Error) {
        // Feilmeldinger og stack kan inneholde persondata fra backend. Bare navn utenfor lokal utvikling.
        serialisert[key] =
          process.env.NODE_ENV === "development"
            ? { name: value.name, message: value.message, stack: value.stack }
            : { name: value.name };
      } else {
        serialisert[key] = value;
      }
    }
    return serialisert;
  }
}

export const logger = new Logger();
