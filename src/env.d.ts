/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    runtime?: {
      env?: Record<string, unknown>;
      cf?: Record<string, unknown>;
      ctx?: {
        waitUntil: (promise: Promise<unknown>) => void;
      };
    };
  }
}
