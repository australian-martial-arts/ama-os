// 8 Dec 2026 (Mark): the live "moving to AMA OS" bar at the top of AMA OS (Mark and Tate only). Update with every build,
// together with the Progress tracker in the Claude Doc "Hub to AMA OS: what's left to move".
export const MIGRATION = {
  at: "2026-12-08T16:00:00+11:00",
  actions: { total: 235, native: 33, viaHub: 157, hubOnly: 45 }, // hub actions: done by AMA OS itself / work from AMA OS but the hub does it / not in AMA OS yet
  lists: { native: 17, total: 18 }, // daily staff lists
  timers: { moved: 0, total: 26 },
  automations: { moved: 0, total: 21 },
  connections: ["EFC (read)", "GHL", "Deputy (read)", "Google"],
  friday: "Fri 11 Dec: every staff member works in AMA OS",
  next: ["Extra shifts list read by AMA OS (built, checking against the hub)", "Roster from Deputy", "My work", "Texts and timers move from the hub (from 14 Dec)"],
  recent: [
    { at: "Tue 8 Dec, 3:45pm", what: "Approvals runs fully in AMA OS (leave from Deputy, head leave, training). Opens in under a second." },
    { at: "Tue 8 Dec, 3:20pm", what: "Deputy connected to AMA OS." },
    { at: "Tue 8 Dec, 1pm", what: "Every screen opens instantly." },
    { at: "Tue 8 Dec, 12pm", what: "My Day native." },
  ],
};
