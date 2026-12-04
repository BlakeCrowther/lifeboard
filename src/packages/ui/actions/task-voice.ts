/* Voice on new tasks: a task saves at once with the words typed; then, when the board has a voice and the setting is on,
   the assistant rewords the title in that voice and an Undo puts the typed words back. Offline, plain voice, a refused
   or unusable reply, or a title edited meanwhile leave the typed words as they are. */
import {
  TASK_VOICE_SKIP,
  taskVoicePrompt,
  voicedTitle,
} from "../board-model.ts";
import { useSample } from "../shared/artifact-runtime.ts";
import { assistantSpeed, taskVoiceOn } from "../shared/prefs.ts";
import { store } from "../shared/state.ts";
import { boardVoice } from "../shared/voice.ts";
import { runWrite } from "../shared/writes.ts";

export async function voiceNewTask(
  id: string,
  typed: string,
  category: string,
): Promise<void> {
  const voice = boardVoice().tone;
  if (!voice || !taskVoiceOn() || TASK_VOICE_SKIP.includes(category)) return;
  let reply: unknown;
  try {
    const sample = await useSample();
    if (!sample) return;
    reply = await sample.json(taskVoicePrompt(typed, voice), {
      modelTier: assistantSpeed("quick"),
    });
  } catch {
    return;
  }
  const title = voicedTitle(
    typed,
    reply && typeof reply === "object"
      ? (reply as { title?: unknown }).title
      : null,
  );
  if (!title || store.get("tasks", id)?.title !== typed) return;
  void runWrite(
    (rec) => store.patch("tasks", id, { title, typed_title: typed }, rec),
    `Reworded: “${title}”`,
  );
}
