<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { env } from "$env/dynamic/public";
  import ReadingQuestion from "$lib/components/ReadingQuestion.svelte";
  import Turnstile from "$lib/components/Turnstile.svelte";
  import {
    difficultyLevels,
    questionTypeIds,
    readingExamSchema,
    trainingTypes,
    type QuestionType,
  } from "$lib/schemas/exam";
  import type { ReadingExam } from "$lib/schemas/types";
  import type { GenerationRequest } from "$lib/schemas/generation";
  import {
    deleteAllData,
    exportAllData,
    getAttempt,
    listAttempts,
    listResults,
    saveAttempt,
    type StoredAttempt,
  } from "$lib/storage/indexeddb";
  import { scoreReadingExam, type ReadingAnswers } from "$lib/reading/scoring";
  import { formatDuration, remainingSeconds } from "$lib/reading/timer";

  const turnstileSiteKey = env.PUBLIC_TURNSTILE_SITE_KEY ?? "";

  const defaultConfig: GenerationRequest = {
    module: "reading",
    training: "academic",
    difficulty: "medium",
    durationMinutes: 40,
    questionTypes: ["mcq", "tfng"],
    passageCount: 1,
    questionCount: 8,
  };

  const questionTypeLabels: Record<QuestionType, string> = {
    mcq: "Multiple choice",
    tfng: "True / False / Not Given",
    yes_no_not_given: "Yes / No / Not Given",
    matching_headings: "Matching headings",
    matching_information: "Matching information",
    matching_sentence_endings: "Matching sentence endings",
    sentence_completion: "Sentence completion",
    summary_completion: "Summary completion",
  };

  let config: GenerationRequest = {
    ...defaultConfig,
    questionTypes: [...defaultConfig.questionTypes],
  };
  let view: "configure" | "practice" = "configure";
  let exam: ReadingExam | undefined;
  let attempt: StoredAttempt | undefined;
  let answers: ReadingAnswers = {};
  let currentQuestionIndex = 0;
  let remaining = 0;
  let generating = false;
  let submitting = false;
  let errorMessage = "";
  let turnstileToken = "";
  let turnstileReset = 0;
  let attempts: StoredAttempt[] = [];
  let results: StoredAttempt[] = [];
  let saveQueue: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setInterval> | undefined;

  $: selectedQuestion = exam?.questions[currentQuestionIndex];
  $: selectedGroup = selectedQuestion
    ? exam?.questionGroups.find(
        (group) => group.id === selectedQuestion.groupId,
      )
    : undefined;
  $: selectedPassage = selectedGroup
    ? exam?.passages.find((passage) => passage.id === selectedGroup.passageId)
    : undefined;
  $: answeredCount = exam
    ? exam.questions.filter((question) => Boolean(answers[question.id])).length
    : 0;
  $: configIsValid = config.questionCount >= config.questionTypes.length;
  $: canGenerate =
    !generating &&
    Boolean(turnstileToken) &&
    config.questionTypes.length > 0 &&
    configIsValid;

  function clearTimer() {
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  function updateTimer() {
    if (!attempt || view !== "practice") {
      return;
    }
    remaining = remainingSeconds(attempt.deadline);
    if (remaining === 0 && !submitting) {
      void submitAttempt();
    }
  }

  function startTimer() {
    clearTimer();
    updateTimer();
    if (attempt && remaining > 0) {
      timer = setInterval(updateTimer, 1000);
    }
  }

  async function refreshHistory() {
    attempts = await listAttempts();
    results = await listResults();
  }

  async function resumeAttempt(id: string) {
    const stored = await getAttempt(id);
    if (!stored) {
      errorMessage = "That saved attempt could not be found in this browser.";
      return;
    }
    const parsedExam = readingExamSchema.safeParse(stored.exam);
    if (!parsedExam.success) {
      errorMessage = "That saved attempt contains invalid exam data.";
      return;
    }
    if (stored.status === "submitted") {
      await goto(`/practice/reading/results/${encodeURIComponent(id)}`);
      return;
    }
    attempt = { ...stored, exam: parsedExam.data };
    exam = parsedExam.data;
    answers = { ...stored.answers };
    currentQuestionIndex = 0;
    view = "practice";
    errorMessage = "";
    startTimer();
  }

  function toggleQuestionType(type: QuestionType) {
    const selected = config.questionTypes.includes(type);
    config = {
      ...config,
      questionTypes: selected
        ? config.questionTypes.filter((candidate) => candidate !== type)
        : [...config.questionTypes, type],
    };
  }

  async function generateTest() {
    if (!turnstileToken) {
      errorMessage = "Complete the Turnstile check before generating a test.";
      return;
    }
    generating = true;
    errorMessage = "";
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config, turnstileToken }),
      });
      const payload = (await response.json()) as {
        exam?: unknown;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(
          payload.error?.message || "The test could not be generated.",
        );
      }
      const parsedExam = readingExamSchema.safeParse(payload.exam);
      if (!parsedExam.success) {
        throw new Error(
          "The server returned an invalid exam. Please try again.",
        );
      }
      const now = Date.now();
      const created: StoredAttempt = {
        id: parsedExam.data.id,
        exam: parsedExam.data,
        answers: {},
        status: "in_progress",
        startedAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        deadline: now + parsedExam.data.durationMinutes * 60 * 1000,
      };
      await saveAttempt(created);
      attempt = created;
      exam = parsedExam.data;
      answers = {};
      currentQuestionIndex = 0;
      view = "practice";
      turnstileToken = "";
      turnstileReset += 1;
      startTimer();
      await goto(`?attempt=${encodeURIComponent(exam.id)}`);
      await refreshHistory();
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : "The test could not be generated.";
    } finally {
      generating = false;
    }
  }

  function queueAutosave() {
    if (!attempt) {
      return;
    }
    const snapshot: StoredAttempt = {
      ...attempt,
      answers: { ...answers },
      updatedAt: new Date().toISOString(),
    };
    attempt = snapshot;
    saveQueue = saveQueue
      .then(() => saveAttempt(snapshot))
      .catch(() => {
        errorMessage =
          "Answers could not be autosaved. Keep this page open and try again.";
      });
  }

  function selectAnswer(questionId: string, answer: string) {
    answers = { ...answers, [questionId]: answer };
    queueAutosave();
  }

  function goToQuestion(index: number) {
    if (!exam) {
      return;
    }
    currentQuestionIndex = Math.max(
      0,
      Math.min(exam.questions.length - 1, index),
    );
  }

  async function submitAttempt() {
    if (!exam || !attempt || submitting) {
      return;
    }
    submitting = true;
    errorMessage = "";
    try {
      await saveQueue;
      const completed: StoredAttempt = {
        ...attempt,
        answers: { ...answers },
        status: "submitted",
        result: scoreReadingExam(exam, answers),
        updatedAt: new Date().toISOString(),
      };
      await saveAttempt(completed);
      attempt = completed;
      clearTimer();
      await goto(`/practice/reading/results/${encodeURIComponent(exam.id)}`);
    } catch {
      errorMessage =
        "Your result could not be saved. Your answers are still in this browser.";
    } finally {
      submitting = false;
    }
  }

  async function exportData() {
    try {
      const data = await exportAllData();
      const url = URL.createObjectURL(
        new Blob([data], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `freeielts-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      errorMessage = "Local data could not be exported.";
    }
  }

  async function deleteEverything() {
    if (
      !window.confirm(
        "Delete all freeIELTS attempts and results from this browser?",
      )
    ) {
      return;
    }
    try {
      await deleteAllData();
      clearTimer();
      attempt = undefined;
      exam = undefined;
      answers = {};
      view = "configure";
      attempts = [];
      results = [];
      await goto("/practice/reading");
    } catch {
      errorMessage = "Local data could not be deleted.";
    }
  }

  function formatDate(value: string): string {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  }

  onMount(() => {
    void refreshHistory().catch(() => {
      errorMessage = "Local history is unavailable in this browser.";
    });
    const id = new URLSearchParams(window.location.search).get("attempt");
    if (id) {
      void resumeAttempt(id).catch(() => {
        errorMessage = "The saved attempt could not be resumed.";
      });
    }
    return clearTimer;
  });
</script>

<svelte:head>
  <title>Reading practice — freeIELTS</title>
</svelte:head>

{#if errorMessage}
  <p
    role="alert"
    class="surface mb-4 rounded-md border-l-4 p-3"
    style="border-left-color: #dc2626"
  >
    {errorMessage}
  </p>
{/if}

{#if view === "configure"}
  <div class="space-y-8">
    <section class="max-w-3xl space-y-3">
      <p
        class="text-sm font-semibold uppercase tracking-widest"
        style="color: var(--accent)"
      >
        Reading module
      </p>
      <h1 class="text-3xl font-bold sm:text-4xl">
        Configure your practice test
      </h1>
      <p class="muted">
        Choose a configuration and complete the security check. Generated
        content is original and validated before use.
      </p>
    </section>

    <form
      class="surface max-w-3xl space-y-6 rounded-lg p-5 sm:p-6"
      onsubmit={(event) => {
        event.preventDefault();
        void generateTest();
      }}
    >
      <div class="grid gap-5 sm:grid-cols-2">
        <label class="space-y-2">
          <span class="block font-medium">Training</span>
          <select
            bind:value={config.training}
            class="surface w-full rounded-md p-2"
            style="color: var(--foreground)"
          >
            {#each trainingTypes as training}
              <option value={training}>
                {training === "academic" ? "Academic" : "General Training"}
              </option>
            {/each}
          </select>
        </label>
        <label class="space-y-2">
          <span class="block font-medium">Difficulty</span>
          <select
            bind:value={config.difficulty}
            class="surface w-full rounded-md p-2"
            style="color: var(--foreground)"
          >
            {#each difficultyLevels as difficulty}
              <option value={difficulty}>
                {difficulty[0]?.toUpperCase() + difficulty.slice(1)}
              </option>
            {/each}
          </select>
        </label>
        <label class="space-y-2">
          <span class="block font-medium">Duration</span>
          <select
            bind:value={config.durationMinutes}
            class="surface w-full rounded-md p-2"
            style="color: var(--foreground)"
          >
            <option value={20}>20 minutes</option>
            <option value={40}>40 minutes</option>
            <option value={60}>60 minutes</option>
          </select>
        </label>
        <label class="space-y-2">
          <span class="block font-medium">Passages</span>
          <select
            bind:value={config.passageCount}
            class="surface w-full rounded-md p-2"
            style="color: var(--foreground)"
          >
            <option value={1}>1 passage</option>
            <option value={2}>2 passages</option>
          </select>
        </label>
      </div>

      <fieldset class="space-y-3">
        <legend class="font-medium">Question types</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          {#each questionTypeIds as type}
            <label
              class="flex items-start gap-2 rounded-md border p-3"
              style="border-color: var(--border)"
            >
              <input
                type="checkbox"
                checked={config.questionTypes.includes(type)}
                onchange={() => toggleQuestionType(type)}
                class="mt-1 accent-[var(--accent)]"
              />
              <span>{questionTypeLabels[type]}</span>
            </label>
          {/each}
        </div>
      </fieldset>

      <label class="block max-w-xs space-y-2">
        <span class="block font-medium">Number of questions</span>
        <input
          type="number"
          min="4"
          max="20"
          bind:value={config.questionCount}
          class="surface w-full rounded-md p-2"
          style="color: var(--foreground)"
        />
      </label>
      {#if !configIsValid}
        <p role="alert" class="muted mb-0 text-sm">
          Choose a question count greater than or equal to the number of
          selected question types.
        </p>
      {/if}

      <div class="space-y-3">
        <h2 class="text-lg font-semibold">Security check</h2>
        {#if turnstileSiteKey}
          {#key turnstileReset}
            <Turnstile
              siteKey={turnstileSiteKey}
              onToken={(token) => (turnstileToken = token)}
              onExpired={() => (turnstileToken = "")}
            />
          {/key}
        {:else}
          <p
            class="muted rounded-md border p-3"
            style="border-color: var(--border)"
          >
            Turnstile is not configured. Set PUBLIC_TURNSTILE_SITE_KEY and the
            corresponding server secret before generating tests.
          </p>
        {/if}
      </div>

      <button
        type="submit"
        class="accent-button rounded-md px-5 py-3 font-semibold"
        disabled={!canGenerate}
      >
        {generating ? "Generating…" : "Generate Reading test"}
      </button>
    </form>

    <section class="max-w-3xl space-y-4" aria-labelledby="local-data-heading">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="local-data-heading" class="text-2xl font-bold">
            Your local data
          </h2>
          <p class="muted mb-0">
            Attempts and results are stored only in this browser.
          </p>
        </div>
        <div class="flex gap-2">
          <button
            type="button"
            class="rounded-md border px-3 py-2"
            style="border-color: var(--border); color: var(--foreground)"
            onclick={exportData}
          >
            Export JSON
          </button>
          <button
            type="button"
            class="rounded-md border px-3 py-2"
            style="border-color: var(--border); color: var(--foreground)"
            onclick={deleteEverything}
          >
            Delete all
          </button>
        </div>
      </div>

      {#if attempts.length === 0}
        <p class="muted">No saved attempts yet.</p>
      {:else}
        <ul class="space-y-2">
          {#each attempts as saved (saved.id)}
            <li
              class="surface flex flex-wrap items-center justify-between gap-3 rounded-md p-3"
            >
              <div>
                <p class="font-medium">{saved.exam.title}</p>
                <p class="muted mb-0 text-sm">
                  {saved.status === "submitted" ? "Submitted" : "In progress"} · {formatDate(
                    saved.updatedAt,
                  )}
                </p>
              </div>
              {#if saved.status === "submitted"}
                <a
                  href={`/practice/reading/results/${encodeURIComponent(saved.id)}`}
                  style="color: var(--accent)"
                >
                  View result
                </a>
              {:else}
                <a
                  href={`?attempt=${encodeURIComponent(saved.id)}`}
                  style="color: var(--accent)"
                >
                  Resume
                </a>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      {#if results.length > 0}
        <p class="muted text-sm">
          {results.length} submitted result{results.length === 1 ? "" : "s"} available
          offline.
        </p>
      {/if}
    </section>
  </div>
{:else if exam && attempt}
  <section class="space-y-5" aria-label="Reading test">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p class="muted mb-1 text-sm">
          Reading · {exam.training === "academic"
            ? "Academic"
            : "General Training"}
        </p>
        <h1 class="text-2xl font-bold sm:text-3xl">{exam.title}</h1>
      </div>
      <div
        class="surface rounded-md px-4 py-2 text-center"
        role="timer"
        aria-label="Time remaining"
      >
        <span class="muted block text-xs">Time remaining</span>
        <strong class="text-2xl tabular-nums">
          {formatDuration(remaining)}
        </strong>
      </div>
    </div>

    <div>
      <div class="mb-2 flex justify-between text-sm muted">
        <span>{answeredCount} of {exam.questions.length} answered</span>
        <span>Answers autosave locally</span>
      </div>
      <progress
        class="h-2 w-full accent-[var(--accent)]"
        max={exam.questions.length}
        value={answeredCount}
        aria-label="Answer progress"
      ></progress>
    </div>

    <nav class="flex flex-wrap gap-2" aria-label="Question navigation">
      {#each exam.questions as question, index (question.id)}
        <button
          type="button"
          class="h-10 w-10 rounded-md border text-sm font-semibold"
          style:border-color={index === currentQuestionIndex
            ? "var(--accent)"
            : "var(--border)"}
          style:background={index === currentQuestionIndex
            ? "var(--accent)"
            : answers[question.id]
              ? "var(--border)"
              : "var(--surface)"}
          style:color={index === currentQuestionIndex
            ? "var(--accent-contrast)"
            : "var(--foreground)"}
          aria-label={`Question ${index + 1}${answers[question.id] ? ", answered" : ", unanswered"}`}
          aria-current={index === currentQuestionIndex ? "step" : undefined}
          onclick={() => goToQuestion(index)}
        >
          {index + 1}
        </button>
      {/each}
    </nav>

    <div class="grid items-start gap-6 lg:grid-cols-2">
      <article class="surface rounded-lg p-5 sm:p-6">
        <h2 class="mt-0 text-xl font-semibold">
          {selectedPassage?.title || "Reading passage"}
        </h2>
        <p class="prose-reading muted mb-0">{selectedPassage?.content}</p>
      </article>
      <div class="space-y-4">
        {#if selectedGroup}
          <p class="font-medium">{selectedGroup.instruction}</p>
        {/if}
        {#if selectedQuestion}
          <ReadingQuestion
            question={selectedQuestion}
            value={answers[selectedQuestion.id]}
            onChange={selectAnswer}
          />
        {/if}
      </div>
    </div>

    <div
      class="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
      style="border-color: var(--border)"
    >
      <div class="flex gap-2">
        <button
          type="button"
          class="rounded-md border px-4 py-2"
          style="border-color: var(--border); color: var(--foreground)"
          disabled={currentQuestionIndex === 0}
          onclick={() => goToQuestion(currentQuestionIndex - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          class="rounded-md border px-4 py-2"
          style="border-color: var(--border); color: var(--foreground)"
          disabled={currentQuestionIndex === exam.questions.length - 1}
          onclick={() => goToQuestion(currentQuestionIndex + 1)}
        >
          Next
        </button>
      </div>
      <span class="muted text-sm">
        Question {currentQuestionIndex + 1} of {exam.questions.length}
      </span>
      <button
        type="button"
        class="accent-button rounded-md px-5 py-2 font-semibold"
        disabled={submitting}
        onclick={() => void submitAttempt()}
      >
        {submitting ? "Submitting…" : "Submit test"}
      </button>
    </div>
  </section>
{/if}
