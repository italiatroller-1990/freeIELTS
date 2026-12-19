<script lang="ts">
  import { onMount } from "svelte";

  interface TurnstileOptions {
    sitekey: string;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }

  interface TurnstileApi {
    render: (container: HTMLElement, options: TurnstileOptions) => string;
    remove: (widgetId: string) => void;
  }

  export let siteKey: string;
  export let onToken: (token: string) => void;
  export let onExpired: () => void;

  let container: HTMLDivElement;
  let widgetId: string | undefined;
  let loadPromise: Promise<TurnstileApi> | undefined;

  function getTurnstileApi(): TurnstileApi | undefined {
    return (window as Window & { turnstile?: TurnstileApi }).turnstile;
  }

  function loadTurnstile(): Promise<TurnstileApi> {
    const existing = getTurnstileApi();
    if (existing) {
      return Promise.resolve(existing);
    }
    if (!loadPromise) {
      loadPromise = new Promise<TurnstileApi>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
        script.async = true;
        script.defer = true;
        script.onload = () => {
          const api = getTurnstileApi();
          if (api) {
            resolve(api);
          } else {
            reject(new Error("Turnstile did not initialize"));
          }
        };
        script.onerror = () =>
          reject(new Error("Turnstile could not be loaded"));
        document.head.appendChild(script);
      });
    }
    return loadPromise;
  }

  onMount(() => {
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled) {
          return;
        }
        widgetId = api.render(container, {
          sitekey: siteKey,
          callback: onToken,
          "expired-callback": onExpired,
          "error-callback": onExpired,
        });
      })
      .catch(onExpired);
    return () => {
      cancelled = true;
      const api = getTurnstileApi();
      if (widgetId && api) {
        api.remove(widgetId);
      }
    };
  });
</script>

<div bind:this={container} data-testid="turnstile"></div>
