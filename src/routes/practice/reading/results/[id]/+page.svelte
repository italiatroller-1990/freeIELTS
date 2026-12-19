<script lang="ts">
  import { onMount } from "svelte";
  import type { PageData } from "./$types";
  import { readingExamSchema } from "$lib/schemas/exam";
  import type { ReadingExam, ReadingQuestion } from "$lib/schemas/types";
  import { getAttempt, type StoredAttempt } from "$lib/storage/indexeddb";

  export let data: PageData;

  let attempt: StoredAttempt | undefined;
  let exam: ReadingExam | undefined;
  let loading = true;
  let errorMessage = "";

  function optionLabel(
    question: ReadingQuestion,
    answer: string | null,
  ): string {
    if (!answer) {
      return "Not answered";
    }
    return (
      question.options.find((option) => option.id === answer)?.label ?? answer
    );
  }

  onMount(async () => {
    try {
      const stored = await getAttempt(data.id);
      if (!stored) {
        errorMessage = "No local result was found for this attempt.";
        return;
      }
      const parsedExam = readingExamSchema.safeParse(stored.exam);
      if (!parsedExam.success) {
        errorMessage = "The saved exam data is invalid.";
        return;
      }
      attempt = stored;
      exam = parsedExam.data;
    } catch {
      errorMessage = "Local results are unavailable in this browser.";
    } finally {
      loading = false;
    }
  });
</script>

<svelte:head>
  <title>Reading result — freeIELTS</title>
</svelte:head>

<div class="max-w-4xl space-y-6">
  <a href="/practice/reading" style="color: var(--accent)">
    ← Back to Reading practice
  </a>

  {#if loading}
    <p class="muted">Loading local result…</p>
  {:else if errorMessage}
    <p role="alert" class="surface rounded-md p-4">{errorMessage}</p>
  {:else if attempt && exam && attempt.result}
    <section class="surface space-y-4 rounded-lg p-5 sm:p-6">
      <p class="muted mb-0 text-sm">
        Reading · {exam.training === "academic"
          ? "Academic"
          : "General Training"}
      </p>
      <h1 class="text-3xl font-bold">{exam.title}</h1>
      <div class="flex flex-wrap gap-6">
        <div>
          <span class="muted block text-sm">Objective score</span>
          <strong class="text-3xl">
            {attempt.result.correct} / {attempt.result.total}
          </strong>
        </div>
        <div>
          <span class="muted block text-sm">Percentage</span>
          <strong class="text-3xl">{attempt.result.percentage}%</strong>
        </div>
        <div>
          <span class="muted block text-sm">Estimated band</span>
          <strong class="text-3xl">{attempt.result.estimatedBand} / 9</strong>
          <span class="muted block text-sm">{attempt.result.bandLabel}</span>
        </div>
      </div>
      <p class="muted mb-0">
        This score was calculated deterministically in your browser. The band
        mapping is an unofficial estimate, not an official IELTS result.
      </p>
    </section>

    <section aria-labelledby="review-heading" class="space-y-4">
      <h2 id="review-heading" class="text-2xl font-bold">Question review</h2>
      <ol class="space-y-4">
        {#each attempt.result.reviews as review (review.questionId)}
          {@const question = exam.questions.find(
            (candidate) => candidate.id === review.questionId,
          )}
          {#if question}
            <li
              class="surface rounded-lg p-5"
              style:border-color={review.isCorrect ? "#15803d" : "#dc2626"}
            >
              <div class="mb-2 flex items-center justify-between gap-3">
                <h3 class="m-0 text-lg font-semibold">
                  Question {exam.questions.indexOf(question) + 1}
                </h3>
                <span
                  class="text-sm font-semibold"
                  style:color={review.isCorrect ? "#15803d" : "#dc2626"}
                >
                  {review.isCorrect ? "Correct" : "Incorrect"}
                </span>
              </div>
              <p class="font-medium">{question.prompt}</p>
              <p>
                <span class="muted">Your answer:</span>
                {optionLabel(question, review.givenAnswer)}
              </p>
              <p>
                <span class="muted">Correct answer:</span>
                {optionLabel(question, review.correctAnswer)}
              </p>
              <p class="muted mb-0">{question.explanation}</p>
            </li>
          {/if}
        {/each}
      </ol>
    </section>
  {:else if attempt && exam}
    <section class="surface rounded-lg p-5">
      <h1 class="text-2xl font-bold">This attempt is still in progress</h1>
      <p class="muted">Resume it to finish the timer and see your result.</p>
      <a
        href={`/practice/reading?attempt=${encodeURIComponent(attempt.id)}`}
        class="accent-button inline-block rounded-md px-4 py-2 no-underline"
      >
        Resume attempt
      </a>
    </section>
  {:else}
    <p class="muted">No result is available.</p>
  {/if}
</div>
