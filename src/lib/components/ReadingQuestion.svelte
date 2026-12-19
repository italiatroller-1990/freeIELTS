<script lang="ts">
  import type { ReadingQuestion } from "$lib/schemas/types";

  export let question: ReadingQuestion;
  export let value: string | undefined;
  export let onChange: (questionId: string, answer: string) => void;

  function select(answer: string) {
    onChange(question.id, answer);
  }
</script>

<fieldset class="surface rounded-lg p-4 sm:p-5">
  <legend class="px-1 text-lg font-semibold">{question.prompt}</legend>
  <p class="muted mb-4 text-sm">
    Question type: {question.type.replaceAll("_", " ")}
  </p>
  <div class="space-y-3">
    {#each question.options as option (option.id)}
      <label
        class="flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors"
        style:border-color={value === option.id
          ? "var(--accent)"
          : "var(--border)"}
      >
        <input
          type="radio"
          name={question.id}
          value={option.id}
          checked={value === option.id}
          onchange={() => select(option.id)}
          class="mt-1 h-4 w-4 accent-[var(--accent)]"
        />
        <span>{option.label}</span>
      </label>
    {/each}
  </div>
</fieldset>
