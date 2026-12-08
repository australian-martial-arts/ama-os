// 8 Dec 2026 (Mark): the live "moving to AMA OS" bar at the top of AMA OS (Mark and Tate only). Update with every build,
// together with the Progress tracker in the Claude Doc "Hub to AMA OS: what's left to move".
export const MIGRATION = {
  at: "2026-12-08T16:20:00+11:00",
  actions: { total: 235, native: 38, viaHub: 152, hubOnly: 45 }, // hub actions: done by AMA OS itself / work from AMA OS but the hub does it / not in AMA OS yet
  lists: { native: 17, total: 18 }, // daily staff lists
  timers: { moved: 0, total: 26 },
  automations: { moved: 0, total: 21 },
  connections: ["EFC (read)", "GHL", "Deputy (read and write)", "Google"],
  friday: "Fri 11 Dec: every staff member works in AMA OS",
  next: ["Leave and cover screens from Deputy", "Extra time and the pay week from Deputy", "My work", "Texts and timers move from the hub (from 14 Dec)"],
  recent: [
    { at: "Tue 8 Dec, 4:20pm", what: "Deputy writes from AMA OS: approve or decline leave, add, change and remove shifts. Roster week read from Deputy (checked identical, 96 shifts)." },
    { at: "Tue 8 Dec, 4:05pm", what: "Extra shifts list native (offers plus Deputy open shifts). Hub v571 sends the offers tab." },
    { at: "Tue 8 Dec, 3:45pm", what: "Approvals runs fully in AMA OS (leave from Deputy, head leave, training). Opens in under a second." },
    { at: "Tue 8 Dec, 3:20pm", what: "Deputy connected to AMA OS." },
    { at: "Tue 8 Dec, 1pm", what: "Every screen opens instantly." },
    { at: "Tue 8 Dec, 12pm", what: "My Day native." },
  ],
};
