// 8 Dec 2026 (Mark): the live "moving to AMA OS" bar at the top of AMA OS (Mark and Tate only). Update with every build,
// together with the Progress tracker in the Claude Doc "Hub to AMA OS: what's left to move".
export const MIGRATION = {
  at: "2026-12-08T18:50:00+11:00",
  actions: { total: 235, native: 63, viaHub: 127, hubOnly: 45 }, // hub actions: done by AMA OS itself / work from AMA OS but the hub does it / not in AMA OS yet
  lists: { native: 18, total: 18 }, // daily staff lists
  timers: { moved: 0, total: 26 },
  automations: { moved: 0, total: 21 },
  connections: ["EFC (read)", "GHL", "Deputy (read and write)", "Google"],
  friday: "Fri 11 Dec: every staff member works in AMA OS",
  next: ["Staff settings, staff levels and parties owned by AMA OS (not the hub)", "The 24-hour confirm call and removing a trial", "Holds and cancellations actions", "Texts and timers move from the hub (from 14 Dec)"],
  recent: [
    { at: "Tue 8 Dec, 6:50pm", what: "Live attendance screen rebuilt: grouped by age group in belt order, check-in times with late marked, Add someone else search, the class on now opened, All schools, any past day, refreshes every minute." },
    { at: "Tue 8 Dec, 6:40pm", what: "Live attendance reads EFC directly in AMA OS (who's signed in, regulars not in yet, search). Adding a student stays in the hub for now." },
    { at: "Tue 8 Dec, 6:20pm", what: "Close the sale outcomes saved by AMA OS (no answer, spoke, joining, joined, not going ahead + GHL card moved, notes). Resend link and confirm payment stay in the hub." },
    { at: "Tue 8 Dec, 6:05pm", what: "Holds report native (37 holds identical); attendance now from AMA OS's own EFC copy, so families show back in class sooner." },
    { at: "Tue 8 Dec, 6:10pm", what: "Recording a hold that was already set up in EFC is saved by AMA OS itself (no message)." },
    { at: "Tue 8 Dec, 6:00pm", what: "Cancellations done list and the family lookup on the cancellation form read by AMA OS (checked identical)." },
    { at: "Tue 8 Dec, 5:50pm", what: "Hold and cancellation history and the membership changes list read by AMA OS (checked identical). Dates now say Jun, Jul and Sep like the hub." },
    { at: "Tue 8 Dec, 6:10pm", what: "Booking a trial done by AMA OS in GHL (contact, bookings, notes, double-booking check). GHL sends its usual confirmation, as before." },
    { at: "Tue 8 Dec, 5:55pm", what: "Family called back, and moving a trial (when no text is sent), done by AMA OS in GHL." },
    { at: "Tue 8 Dec, 5:45pm", what: "Confirm and fact find saved by AMA OS itself (GHL fields and note, booking notes, fact-finding done). Sends no message." },
    { at: "Tue 8 Dec, 5:35pm", what: "Booking form reads straight from GHL in AMA OS: classes, free times, trial details (checked identical). Hub v574 sends the trial bookings." },
    { at: "Tue 8 Dec, 5:15pm", what: "My work, cover suggestions, the Staff tab and the pay week built in AMA OS. Pay week report identical to the hub's. Hub v573 sends the lists they need." },
    { at: "Tue 8 Dec, 4:30pm", what: "Extra time on a shift writes to Deputy from AMA OS (roster and timesheet)." },
    { at: "Tue 8 Dec, 4:25pm", what: "Leave screen and closed dates native (checked identical). Assigning cover writes to Deputy. Hub v572 sends the closed dates." },
    { at: "Tue 8 Dec, 4:20pm", what: "Deputy writes from AMA OS: approve or decline leave, add, change and remove shifts. Roster week read from Deputy (checked identical, 96 shifts)." },
    { at: "Tue 8 Dec, 4:05pm", what: "Extra shifts list native (offers plus Deputy open shifts). Hub v571 sends the offers tab." },
    { at: "Tue 8 Dec, 3:45pm", what: "Approvals runs fully in AMA OS (leave from Deputy, head leave, training). Opens in under a second." },
    { at: "Tue 8 Dec, 3:20pm", what: "Deputy connected to AMA OS." },
    { at: "Tue 8 Dec, 1pm", what: "Every screen opens instantly." },
    { at: "Tue 8 Dec, 12pm", what: "My Day native." },
  ],
};
