// 22 Dec 2026 (bill review): who the current request is for, so claudeFetch can hold each staff member to their AI limit.
// requireStaff fills it in; timers and family requests leave it empty. No imports, so anything can use it.
import { AsyncLocalStorage } from "node:async_hooks";
export const aiCtx = new AsyncLocalStorage<{ who: string }>();
export const aiWho = () => aiCtx.getStore()?.who ?? "";
export function setAiWho(who: string) { const s = aiCtx.getStore(); if (s) { if (!s.who) s.who = who; } else aiCtx.enterWith({ who }); } // each request has its own context
