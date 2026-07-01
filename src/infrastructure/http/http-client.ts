import { setTimeout as delay } from "node:timers/promises";
import fs from "node:fs/promises";
import path from "node:path";

import axios, { AxiosError, type AxiosInstance } from "axios";

export interface RetryPolicy {
  retries: number;
  baseDelayMs: number;
}

export class HttpClient {
  private readonly client: AxiosInstance;

  public constructor(baseUrl: string) {
    this.client = axios.create({
      baseURL: baseUrl,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; OEFA-Scraper-Challenge/1.0)",
      },
      withCredentials: true,
      responseType: "text",
      validateStatus: () => true,
    });
  }

  public async getText(url: string): Promise<string> {
    const response = await this.client.get<string>(url);
    if (response.status >= 400) {
      throw new Error(`GET ${url} devolvió ${response.status}.`);
    }

    return response.data;
  }

  public async postForm(url: string, formData: URLSearchParams, extraHeaders: Record<string, string> = {}): Promise<string> {
    const response = await this.client.post<string>(url, formData.toString(), {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        ...extraHeaders,
      },
    });

    if (response.status >= 400) {
      throw new Error(`POST ${url} devolvió ${response.status}.`);
    }

    return response.data;
  }

  public async downloadBinary(url: string, destinationFile: string, retryPolicy: RetryPolicy): Promise<boolean> {
    await fs.mkdir(path.dirname(destinationFile), { recursive: true });

    for (let attempt = 1; attempt <= retryPolicy.retries; attempt += 1) {
      const response = await this.client.get<ArrayBuffer>(url, { responseType: "arraybuffer" });

      if (response.status === 429) {
        const backoffMs = retryPolicy.baseDelayMs * 2 ** (attempt - 1);
        await delay(backoffMs);
        continue;
      }

      if (response.status >= 400) {
        throw new Error(`Descarga de ${url} devolvió ${response.status}.`);
      }

      await fs.writeFile(destinationFile, Buffer.from(response.data));
      return true;
    }

    return false;
  }

  public async downloadBinaryByPost(url: string, formData: URLSearchParams, destinationFile: string, retryPolicy: RetryPolicy): Promise<boolean> {
    await fs.mkdir(path.dirname(destinationFile), { recursive: true });

    for (let attempt = 1; attempt <= retryPolicy.retries; attempt += 1) {
      const response = await this.client.post<ArrayBuffer>(url, formData.toString(), {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        responseType: "arraybuffer",
      });

      if (response.status === 429) {
        const backoffMs = retryPolicy.baseDelayMs * 2 ** (attempt - 1);
        await delay(backoffMs);
        continue;
      }

      if (response.status >= 400) {
        throw new Error(`Descarga POST ${url} devolvió ${response.status}.`);
      }

      await fs.writeFile(destinationFile, Buffer.from(response.data));
      return true;
    }

    return false;
  }

  public static isAxiosError(error: unknown): error is AxiosError {
    return axios.isAxiosError(error);
  }
}
