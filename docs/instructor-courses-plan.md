# Instructor courses in AMA OS (plan, 9 Dec 2026)

Mark asked (9 Dec, 3:18pm) to house AMA's GHL courses natively in the instructor hub: the Little Dragons, Dragons and
Ninjas courses, and the staff onboarding course (child safety). Nothing is built yet. This note is for Tate, who owns
the Member Hub and its belt curriculum.

## Proposal: one curriculum, two views
- Families (Member Hub) and instructors read the **same** programme / belt / move library: `ama_os.mh_curriculum`
  (migration 0034, Tate). No second copy of the moves or clips.
- The instructor layer adds what families never see, keyed on the same `(programme, belt)` and move `key`:
  teaching notes, lesson plans (warm-up, drills, games), common mistakes, how to grade it. A separate table,
  for example `ama_os.instr_lessons (programme, belt, move_key, kind, body, ord, published, updated_by, updated_at)`.
- Tate: please say if you'd rather the instructor notes live inside `mh_curriculum.moves` instead, or if the keys
  are going to change.

## Who sees what (Mark to confirm)
- Instructors see the programmes they are rostered on (Deputy, this week and the next 14 days) or signed off for
  (staff levels / staff settings). This week's classes come first, each with its lesson plan.
- Heads, seniors and management see everything.
- Watermark (their name) on videos, no download, every view logged, instead of a hard one-week window.

## Child safety course (staff onboarding)
- Rebuilt natively: short modules, scenario questions, light animation, narration, a quiz per module, an
  "ask about our policy" helper that answers only from AMA's child safe policy, and a signed, dated completion
  stored on the staff profile with a yearly refresher and the WWCC expiry alongside.
- Every scenario, answer and line of narration is approved by Mark before it goes live (compliance content).

## Getting the content out of GHL
- The GHL API has no way to read courses: checked 9 Dec with the AMA connection (`ghlprobe`); every courses /
  memberships path is 404, and products needs a scope the key doesn't have. So the lessons are read from the course
  pages themselves (Mark signed in), or exported by Mark.
