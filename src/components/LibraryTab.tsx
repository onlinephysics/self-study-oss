import { groupTopicsBySubject } from "../core/parsing/topicParser";
import type { AppSnapshot, TopicDifficulty } from "../core/types";
import { toBanglaDigits } from "../lib/date";
import { Icon } from "./Icon";

interface Props {
  snapshot: AppSnapshot;
  onOpenTopicsModal: () => void;
  onLoadSample: () => void;
  busy: boolean;
}

function difficultyLabel(difficulty: TopicDifficulty): string {
  if (difficulty === 1) return "সহজ";
  if (difficulty === 3) return "কঠিন";
  return "মাঝারি";
}

function difficultyDot(difficulty: TopicDifficulty): string {
  if (difficulty === 1) return "bg-status-mastered";
  if (difficulty === 3) return "bg-status-pending";
  return "bg-status-new";
}

export function LibraryTab({ snapshot, onOpenTopicsModal, onLoadSample, busy }: Props) {
  const groups = groupTopicsBySubject(snapshot.topics);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] font-medium tracking-wide text-ink-secondary uppercase">লাইব্রেরি</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">তোমার টপিক ও অধ্যায়</h1>
          <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-ink-secondary">
            রুটিন এই টপিকগুলো থেকেই তৈরি হয়। যা পড়তে হবে সব এখানে — পরে চাইলে এডিট করতে পারবে।
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onOpenTopicsModal}
            className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-3.5 py-2 text-[12.5px] font-medium text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985] disabled:opacity-60"
          >
            <Icon name="edit" size={14} />
            টপিক লিস্ট এডিট করো
          </button>
        </div>
      </div>

      {snapshot.topics.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-strong bg-canvas text-ink">
            <Icon name="menu_book" size={22} />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-tight text-ink">এখনো কোনো টপিক যোগ করা হয়নি</h2>
          <p className="mx-auto mt-2 max-w-[48ch] text-[13.5px] leading-relaxed text-ink-secondary">
            নিজের সিলেবাসের টপিক লিস্ট বসাও, অথবা নমুনা দিয়ে প্রথমে দেখে নাও রুটিন কেমন হয়।
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onOpenTopicsModal}
              className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-4 py-2 text-[13px] font-medium text-ink-primary-text hover:bg-ink-primary-hover active:scale-[0.985]"
            >
              <Icon name="plus" size={15} />
              টপিক যোগ করো
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-4 py-2 text-[13px] font-medium text-ink hover:border-strong hover:bg-surface-hover disabled:opacity-60"
            >
              <Icon name="auto_awesome" size={14} />
              নমুনা সিলেবাস দিয়ে শুরু করো
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="font-mono text-[11px] text-ink-secondary" aria-live="polite">
            {toBanglaDigits(snapshot.topics.length)}টা টপিক · {toBanglaDigits(groups.length)}টা বিষয়
          </p>
          <div className="space-y-4">
            {groups.map((group) => (
              <section key={group.subject} className="overflow-hidden rounded-xl border border-hairline bg-canvas">
                <header className="flex items-center justify-between gap-2 border-b border-hairline bg-surface px-4 py-2.5">
                  <h2 className="text-[14px] font-semibold tracking-tight text-ink">{group.subject}</h2>
                  <span className="font-mono text-[10.5px] text-ink-secondary">
                    {toBanglaDigits(group.topics.length)}টা টপিক
                  </span>
                </header>
                <ul>
                  {group.topics.map((topic, index) => (
                    <li
                      key={topic.id}
                      className={`flex flex-wrap items-start justify-between gap-2 px-4 py-3 ${
                        index > 0 ? "border-t border-hairline" : ""
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${difficultyDot(topic.difficulty)}`}
                          title={difficultyLabel(topic.difficulty)}
                          aria-label={difficultyLabel(topic.difficulty)}
                        />
                        <div className="min-w-0">
                          <p className="text-[13.5px] leading-snug font-medium text-ink">{topic.title}</p>
                          {topic.chapter && <p className="mt-0.5 text-[11.5px] text-ink-secondary">{topic.chapter}</p>}
                        </div>
                      </div>
                      <span className="rounded-full border border-hairline bg-surface px-2 py-0.5 text-[10.5px] text-ink-secondary">
                        {difficultyLabel(topic.difficulty)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
