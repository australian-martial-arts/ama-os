# Make-up classes (30 Dec 2026)
Code: `_shared/makeup.ts` (the rule is explained at the top), migration 0219, shown on the new family page (`site/fampage.js`, Mark and Tate first).
- A finished week (Monday to Sunday) adds the classes the family's memberships pay for, less the classes they went to. Going to more in a later week uses them, oldest first.
- The number is the family's, not one child's: many memberships sit on a brother, sister or parent.
- They run out after `makeup_weeks` weeks (4). Holds, unlimited, closed weeks and weeks a membership changed add nothing.
- EFC: "Add to EFC profile" on the family page adds a note on each student now. The weekly notes (Wednesday, only for families whose number changed) are off until switched on.
- Settings, Mark or Tate, amaos-dash act `makeup`: `{op: "set", efc: true}` turns the weekly notes on, `{op: "set", weeks: 6}` changes when they run out (1 to 8).
- What a week's notes would be, counts only: refresh `makeup:preview`, kept in `ama_os.cache` as `preview:makeup`.
- Families are sent nothing and can't see the number in the Member Hub.
