<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import {
    getThemePreference,
    setThemePreference,
    type ThemePreference,
  } from "$lib/storage/preferences";

  let dark = false;

  function applyTheme(preference: ThemePreference) {
    const shouldDarken =
      preference === "dark" ||
      (preference === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    dark = shouldDarken;
    document.documentElement.classList.toggle("dark", shouldDarken);
  }

  function toggleTheme() {
    const preference: ThemePreference = dark ? "light" : "dark";
    setThemePreference(preference);
    applyTheme(preference);
  }

  onMount(() => {
    const preference = getThemePreference();
    applyTheme(preference);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const followSystem = () => {
      if (getThemePreference() === "system") {
        applyTheme("system");
      }
    };
    media.addEventListener("change", followSystem);
    return () => media.removeEventListener("change", followSystem);
  });
</script>

<svelte:head>
  <title>freeIELTS — free, privacy-first IELTS practice</title>
</svelte:head>

<div class="flex min-h-screen flex-col">
  <header class="surface border-x-0 border-t-0">
    <div
      class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6"
    >
      <a
        href="/"
        class="text-xl font-bold tracking-tight no-underline"
        style="color: var(--foreground)"
      >
        free<span style="color: var(--accent)">IELTS</span>
      </a>
      <nav class="flex items-center gap-4" aria-label="Main navigation">
        <a
          href="/practice/reading"
          class="no-underline"
          style="color: var(--foreground)"
        >
          Reading practice
        </a>
        <button
          type="button"
          class="rounded-md border px-3 py-1.5"
          style="border-color: var(--border); color: var(--foreground)"
          onclick={toggleTheme}
        >
          {dark ? "Light" : "Dark"} theme
        </button>
      </nav>
    </div>
  </header>
  <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
    <slot />
  </main>
  <footer class="mx-auto w-full max-w-6xl px-4 pb-6 text-sm muted sm:px-6">
    <p>
      Free practice. Open technology. No paywall on education. AGPL-3.0
      licensed.
    </p>
    <p>No accounts, tracking, or server-side student records.</p>
  </footer>
</div>
