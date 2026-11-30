type UpdateAvailablePayload = {
  version: string;
  releaseNotes: string | string[] | null;
};

type UpdateProgressPayload = {
  percent: number;
  transferred: number;
  total: number;
};

type UpdateDownloadedPayload = {
  version: string;
};

type UpdateErrorPayload = {
  message: string;
};

type UpdaterApi = {
  onAvailable: (cb: (payload: UpdateAvailablePayload) => void) => () => void;
  onProgress: (cb: (payload: UpdateProgressPayload) => void) => () => void;
  onDownloaded: (cb: (payload: UpdateDownloadedPayload) => void) => () => void;
  onError: (cb: (payload: UpdateErrorPayload) => void) => () => void;
  download: () => Promise<boolean>;
  install: () => Promise<boolean>;
  dismiss: () => Promise<boolean>;
};

declare global {
  interface Window {
    retroConsole?: {
      platform: string;
      phase: number;
      updater?: UpdaterApi;
    };
  }
}

export {};
