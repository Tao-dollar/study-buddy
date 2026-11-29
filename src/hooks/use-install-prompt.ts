import { useEffect, useSyncExternalStore } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type InstallPromptState = {
  promptEvent: InstallPromptEvent | null;
  installed: boolean;
};

const serverState: InstallPromptState = { promptEvent: null, installed: false };
let state = serverState;
let initialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((subscriber) => subscriber());
}

function updateState(nextState: InstallPromptState) {
  state = nextState;
  notifySubscribers();
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return serverState;
}

export function initializeInstallPrompt() {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  const installed =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  updateState({ ...state, installed });

  window.addEventListener("beforeinstallprompt", (event: Event) => {
    event.preventDefault();
    updateState({ ...state, promptEvent: event as InstallPromptEvent });
  });
  window.addEventListener("appinstalled", () => {
    updateState({ promptEvent: null, installed: true });
  });
}

export function useInstallPrompt() {
  useEffect(() => {
    initializeInstallPrompt();
  }, []);

  const { promptEvent, installed } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  async function install(): Promise<"installed" | "dismissed" | "unavailable"> {
    const deferredPrompt = state.promptEvent;
    if (!deferredPrompt) return "unavailable";
    updateState({ ...state, promptEvent: null });

    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") updateState({ ...state, installed: true });
    return choice.outcome === "accepted" ? "installed" : "dismissed";
  }

  return { canPrompt: promptEvent !== null, installed, install };
}
