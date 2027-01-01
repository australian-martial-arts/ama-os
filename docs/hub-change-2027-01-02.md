# Hub change, 2 Jan 2027: designed camp and $195 offer emails (not deployed yet)

The hub still sends the holiday camp confirmation and the "finish your order" email. This gives both AMA's email look with the same words.
Nothing else in the hub changes. OK'd on 2 Jan ("on now for all", via Tate).

**Quick way:** the live hub was v594 on 29 Dec, and this repo's Code.gs is v594 plus this change and Tate's access to Staff management (29 Dec).
If the live version is still v594, replace the whole of Code.gs with this repo's file, save and deploy a new version. If it is later, use the steps below.

`apps-script/Code.gs` in this repo already has the change. In the live Apps Script editor, by hand (the live hub may have moved on since this copy):

1. Connections > Google > Copy the hub's code first, so there is a copy to go back to.
2. Paste the whole block from `// ==== famMail_ start` to `// ==== famMail_ end` just above `function campEmailText_`
   (or above the comment line that sits on it).
3. In `campEmail_`: add the `let nice = ...` line above `const r = ghlPost_(`, and in that `ghlPost_` change `html: html` to `html: nice || html`.
4. In `spkFinishEmail_`: add the `let nice = ...` line above `return {`, and change `html: p.map(` to `html: nice || p.map(`.
5. Check every Toolkit marker in CLAUDE.md is still there, save, deploy a new version, then press Copy code again.

If the design ever fails, both emails go out in the old plain look. To go back: deploy the previous version.
The design is made from `supabase/functions/_shared/cxmail.ts` by `scripts/hubmail.mjs`; change it there, not in the hub.
