import type { Logger } from "../../application/ports/output-ports.js";

export class ConsoleLogger implements Logger {
  public info(message: string, context: Record<string, unknown> = {}): void {
    console.info(this.format("INFO", message, context));
  }

  public warn(message: string, context: Record<string, unknown> = {}): void {
    console.warn(this.format("WARN", message, context));
  }

  public error(message: string, context: Record<string, unknown> = {}): void {
    console.error(this.format("ERROR", message, context));
  }

  private format(level: string, message: string, context: Record<string, unknown>): string {
    const suffix = Object.keys(context).length > 0 ? ` ${JSON.stringify(context)}` : "";
    return `[${new Date().toISOString()}] ${level} ${message}${suffix}`;
  }
}
